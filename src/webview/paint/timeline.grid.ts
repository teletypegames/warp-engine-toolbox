/**
 * The grid of the Paint timeline, as in LibreSprite and Pixelorama: the frame numbers on top, the tags as colored
 * bars over their frames, then a row per layer (topmost first) with its visibility, lock, background switch and name
 * (double click renames), and a cell per frame — filled for a cel with pixels, a ring for a linked one. A click on a
 * cell picks the layer and the frame; ← and → step through the frames (inside the selected tag).
 *
 * @module
 */
import { SpriteStructure } from '../../domain/model/paint/sprite-structure.model'
import { Sprites } from '../../domain/model/paint/sprite.model'
import type { FrameRange } from '../../domain/model/paint/animation.model'
import type { Sprite, SpriteLayer, SpriteTag } from '../../domain/model/paint/sprite.model'
import type { SpriteEdit } from '../../domain/model/paint/sprite-edit.model'
import { AnimationSettingsRules } from './animation-settings'
import { element, iconButton } from './dom'
import type { EditorState } from './editor.state'
import { tip } from './tooltip'

/** Draws the timeline grid. */
export class TimelineGrid {
  /**
   * Creates the grid and listens to the arrow keys.
   *
   * @param state - The editor state.
   */
  public constructor(private readonly state: EditorState) {
    window.addEventListener('keydown', (event: KeyboardEvent) => { this.key(event) })
  }

  /**
   * The grid.
   *
   * @param sprite - The sprite.
   * @returns The grid element.
   */
  public draw(sprite: Sprite): HTMLElement {
    const grid: HTMLElement = element('div', { className: 'grid' }, [...this.header(sprite), ...this.tags(sprite), ...sprite.layers.map((layer: SpriteLayer, index: number) => this.row(sprite, layer, index)).reverse().flat()])
    grid.style.gridTemplateColumns = `minmax(180px, 220px) repeat(${String(sprite.frames.length)}, 24px)`
    return grid
  }

  private header(sprite: Sprite): HTMLElement[] {
    const loop: FrameRange | null = this.state.animation.loop
    return [element('div', { className: 'corner', text: this.state.text('Layers') }), ...sprite.frames.map((_frame: unknown, index: number) => element('button', {
      className: ['number', index === this.state.frame ? 'active' : '', loop !== null && index >= loop.from && index <= loop.to ? 'looped' : ''].join(' '),
      text: String(index + 1), title: tip(this.state, 'Frame'), onClick: () => { this.state.frame = index; this.state.changed() }
    }))]
  }

  private tags(sprite: Sprite): HTMLElement[] {
    const bars: HTMLElement[] = sprite.tags.map((tag: SpriteTag, index: number) => {
      const bar: HTMLElement = element('button', { className: index === this.state.animation.tag ? 'tag active' : 'tag', text: tag.name, title: `${tag.name} ${String(tag.from + 1)}–${String(tag.to + 1)}\n${this.state.text('hint:Tag')}`, onClick: () => { this.selectTag(index === this.state.animation.tag ? null : index, tag.from) } })
      bar.style.gridColumn = `${String(tag.from + 2)} / ${String(tag.to + 3)}`
      bar.style.gridRow = '2'
      bar.style.borderColor = `#${tag.color}`
      return bar
    })
    const corner: HTMLElement = element('div', { className: 'corner tags-corner', text: this.state.text('Tags') })
    corner.style.gridRow = '2'
    return [corner, ...bars]
  }

  private row(sprite: Sprite, layer: SpriteLayer, index: number): HTMLElement[] {
    const name: HTMLElement = element('span', { className: 'name', text: layer.name, title: tip(this.state, 'Layer name') })
    name.addEventListener('dblclick', () => { this.rename(sprite, index, name) })
    const head: HTMLElement = element('div', { className: index === this.state.layer ? 'head active' : 'head', onClick: () => { this.state.layer = index; this.state.changed() } }, [
      iconButton({ icon: layer.visible ? 'eye' : 'eye-off', title: tip(this.state, 'Visible'), active: layer.visible, onClick: (event: MouseEvent) => { event.stopPropagation(); this.layer(sprite, index, { visible: !layer.visible }) } }),
      iconButton({ icon: layer.editable ? 'unlock' : 'lock', title: tip(this.state, 'Locked'), active: !layer.editable, onClick: (event: MouseEvent) => { event.stopPropagation(); this.layer(sprite, index, { editable: !layer.editable }) } }),
      ...(index === 0 ? [iconButton({ icon: 'background', title: tip(this.state, 'Background'), active: layer.background, onClick: (event: MouseEvent) => { event.stopPropagation(); this.layer(sprite, index, { background: !layer.background }) } })] : []),
      name
    ])
    const cells: HTMLElement[] = [head, ...sprite.frames.map((_frame: unknown, frame: number) => this.cell(sprite, index, frame))]
    const row = String(3 + sprite.layers.length - 1 - index)
    for (const cell of cells) cell.style.gridRow = row
    return cells
  }

  private cell(sprite: Sprite, layer: number, frame: number): HTMLElement {
    const cel = Sprites.cel(sprite, layer, frame)
    const kind: string = cel === null ? 'empty' : cel.kind === 'linked' ? 'linked' : cel.image.pixels.some((index: number) => index !== 0) ? 'filled' : 'empty'
    const active: boolean = layer === this.state.layer && frame === this.state.frame
    return element('button', { className: `cel ${kind}${active ? ' active' : ''}${frame === this.state.frame ? ' column' : ''}`, title: tip(this.state, 'Cel'), onClick: () => { this.state.layer = layer; this.state.frame = frame; this.state.changed() } }, [element('span', { className: 'dot' })])
  }

  private rename(sprite: Sprite, index: number, name: HTMLElement): void {
    if (!this.state.editable) return
    const previous: string = sprite.layers[index]?.name ?? ''
    const input: HTMLInputElement = element('input', { title: this.state.text('Layer name'), attributes: { type: 'text', value: previous } })
    let finished = false
    const done = (): void => {
      if (finished) return
      finished = true
      this.layer(sprite, index, { name: input.value.trim() || previous })
    }
    input.addEventListener('keydown', (event: KeyboardEvent) => { if (event.key === 'Enter') done(); if (event.key === 'Escape') this.state.changed() })
    input.addEventListener('blur', done)
    name.replaceWith(input)
    input.focus()
  }

  private layer(sprite: Sprite, index: number, changes: Partial<SpriteLayer>): void {
    const edit: SpriteEdit | null = SpriteStructure.layerProperties(sprite, index, changes)
    if (edit === null || !this.state.editable) this.state.changed()
    else this.state.commit(edit, false)
  }

  private selectTag(index: number | null, frame: number): void {
    this.state.animation = { ...this.state.animation, tag: index, loop: null }
    if (index !== null) this.state.frame = frame
    this.state.changed()
  }

  private key(event: KeyboardEvent): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null || event.target instanceof HTMLInputElement || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
    const range: FrameRange = AnimationSettingsRules.stepRange(this.state.animation, sprite)
    const span: number = range.to - range.from + 1
    this.state.frame = range.from + ((((this.state.frame - range.from + (event.key === 'ArrowRight' ? 1 : -1)) % span) + span) % span)
    this.state.changed()
  }
}
