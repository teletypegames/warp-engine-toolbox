/**
 * The timeline of the Paint webview: the frames (← and → step, inside the selected tag), add, duplicate, delete,
 * duration; link the cel to the previous frame's or unlink it; reverse the frames of the tag (or all); the loop
 * section; the onion skin.
 *
 * @module
 */
import { Animation } from '../../domain/model/paint/animation.model'
import { SpriteStructure } from '../../domain/model/paint/sprite-structure.model'
import { Sprites } from '../../domain/model/paint/sprite.model'
import type { FrameRange } from '../../domain/model/paint/animation.model'
import type { Sprite } from '../../domain/model/paint/sprite.model'
import type { SpriteEdit } from '../../domain/model/paint/sprite-edit.model'
import { AnimationSettingsRules } from './animation-settings'
import type { AnimationSettings } from './animation-settings'
import { element } from './dom'
import type { EditorState } from './editor.state'

/** Draws the frame strip and its buttons. */
export class FramesPanel {
  /**
   * Creates the panel and listens to the arrow keys.
   *
   * @param state - The editor state.
   * @param root - The panel's element.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement) {
    window.addEventListener('keydown', (event: KeyboardEvent) => { this.key(event) })
  }

  /** Draws the panel again. */
  public draw(): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) {
      this.root.replaceChildren()
      return
    }
    const loop: FrameRange | null = this.state.animation.loop
    const frames: HTMLElement[] = sprite.frames.map((_frame: { duration: number }, index: number) => element('button', {
      className: ['frame', index === this.state.frame ? 'active' : '', loop !== null && index >= loop.from && index <= loop.to ? 'looped' : '', Sprites.cel(sprite, this.state.layer, index)?.kind === 'linked' ? 'linked' : ''].join(' '),
      text: String(index + 1), onClick: () => { this.state.frame = index; this.state.changed() }
    }))
    this.root.replaceChildren(element('span', { className: 'title', text: this.state.text('Frames') }), ...frames, ...this.buttons(sprite), this.duration(sprite), ...this.onion())
  }

  private buttons(sprite: Sprite): HTMLElement[] {
    const at: number = this.state.frame
    const cel = { layer: this.state.layer, frame: at }
    const range: FrameRange = AnimationSettingsRules.stepRange(this.state.animation, sprite)
    const button = (label: string, edit: () => SpriteEdit | null, select: number = at): HTMLElement => element('button', {
      text: this.state.text(label), onClick: () => { this.state.frame = select; this.commit(edit()) }
    })
    return [
      button('New frame', () => SpriteStructure.addFrame(sprite, at + 1, null), at + 1),
      button('Duplicate frame', () => SpriteStructure.addFrame(sprite, at + 1, at), at + 1),
      button('Delete frame', () => SpriteStructure.removeFrame(sprite, at), at - 1),
      button('Link to previous frame', () => Animation.link(sprite, cel, at - 1)),
      button('Unlink', () => Animation.unlink(sprite, cel)),
      button('Reverse frames', () => Animation.reverse(sprite, range)),
      element('button', { text: this.state.text('Loop from here'), onClick: () => { this.loop({ from: at, to: Math.max(at, this.state.animation.loop?.to ?? at) }) } }),
      element('button', { text: this.state.text('Loop to here'), onClick: () => { this.loop({ from: Math.min(at, this.state.animation.loop?.from ?? at), to: at }) } }),
      element('button', { text: this.state.text('No loop'), onClick: () => { this.loop(null) } })
    ]
  }

  private duration(sprite: Sprite): HTMLElement {
    const input: HTMLInputElement = element('input', { attributes: { type: 'number', min: '1', value: String(sprite.frames[this.state.frame]?.duration ?? 100) } })
    input.disabled = !this.state.editable
    input.addEventListener('change', () => { this.commit(SpriteStructure.frameDuration(sprite, this.state.frame, Number(input.value))) })
    return element('label', { text: `${this.state.text('Duration (ms)')} ` }, [input])
  }

  private onion(): HTMLElement[] {
    const count = (label: string, key: 'onionBefore' | 'onionAfter'): HTMLElement => {
      const select: HTMLSelectElement = element('select', {}, [0, 1, 2, 3].map((value: number) => element('option', { text: String(value), attributes: { value: String(value) } })))
      select.value = String(this.state.animation[key])
      select.addEventListener('change', () => { this.settings({ [key]: Number(select.value) }) })
      return element('label', { text: `${this.state.text(label)} ` }, [select])
    }
    const range: HTMLInputElement = element('input', { attributes: { type: 'range', min: '5', max: '100', value: String(Math.round(this.state.animation.onionOpacity * 100)) } })
    range.addEventListener('change', () => { this.settings({ onionOpacity: Number(range.value) / 100 }) })
    return [count('Onion before', 'onionBefore'), count('Onion after', 'onionAfter'), element('label', { text: `${this.state.text('Onion opacity')} ` }, [range])]
  }

  private loop(range: FrameRange | null): void {
    this.settings({ loop: range })
  }

  private settings(changes: Partial<AnimationSettings>): void {
    this.state.animation = { ...this.state.animation, ...changes }
    this.state.changed()
  }

  private key(event: KeyboardEvent): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null || event.target instanceof HTMLInputElement || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
    const range: FrameRange = AnimationSettingsRules.stepRange(this.state.animation, sprite)
    const span: number = range.to - range.from + 1
    const step: number = event.key === 'ArrowRight' ? 1 : -1
    this.state.frame = range.from + ((((this.state.frame - range.from + step) % span) + span) % span)
    this.state.changed()
  }

  private commit(edit: SpriteEdit | null): void {
    if (edit === null) this.state.changed()
    else this.state.commit(edit, false)
  }
}
