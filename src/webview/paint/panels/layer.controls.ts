/**
 * The layer controls the timeline and the Layers panel share: the buttons (new, delete, up, down) and a layer's head
 * (visibility, lock, the background switch of the bottom layer, and its name, renamed by a double click); a head
 * dragged onto another one moves its layer there.
 *
 * @module
 */
import { SpriteStructure } from '@/domain/model/paint/editor/sprite-structure.model'
import type { Sprite, SpriteLayer } from '@/domain/model/paint/sprite/sprite.model'
import type { SpriteEdit } from '@/domain/model/paint/sprite/sprite-edit.model'
import { element, iconButton } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'
import { tip } from '@/webview/paint/tooltip'

/** Draws the layer controls and makes their edits. */
export class LayerControls {
  private dragged: number | null = null

  /**
   * Creates the controls.
   *
   * @param state - The editor state.
   */
  public constructor(private readonly state: EditorState) {}

  /**
   * The layer buttons: new layer above the current one, delete it, move it up or down.
   *
   * @param sprite - The sprite.
   * @returns The buttons' section.
   */
  public buttons(sprite: Sprite): HTMLElement {
    const at: number = this.state.layer
    return element('div', { className: 'section' }, [
      this.edit('add', 'New layer', () => SpriteStructure.addLayer(sprite, at + 1, `Layer ${String(sprite.layers.length + 1)}`), () => { this.state.layer = at + 1 }),
      this.edit('delete', 'Delete layer', () => SpriteStructure.removeLayer(sprite, at), () => { this.state.layer = at - 1 }),
      this.edit('up', 'Move up', () => SpriteStructure.moveLayer(sprite, at, at + 1), () => { this.state.layer = at + 1 }),
      this.edit('down', 'Move down', () => SpriteStructure.moveLayer(sprite, at, at - 1), () => { this.state.layer = at - 1 })
    ])
  }

  /**
   * A layer's head: its switches and its name; a click picks the layer, a double click on the name renames it, and
   * dragging the head onto another layer's head moves the layer to that place.
   *
   * @param sprite - The sprite.
   * @param layer - The layer.
   * @param index - Its index, the bottom layer 0.
   * @returns The head element.
   */
  public head(sprite: Sprite, layer: SpriteLayer, index: number): HTMLElement {
    const name: HTMLElement = element('span', { className: 'name', text: layer.name, title: tip(this.state, 'Layer name') })
    const flip = (changes: Partial<SpriteLayer>) => (event: MouseEvent): void => { event.stopPropagation(); this.layer(sprite, index, changes) }
    const head: HTMLElement = element('div', { className: index === this.state.layer ? 'head active' : 'head', onClick: (event: MouseEvent) => { this.pick(sprite, index, name, event) } }, [
      iconButton({ icon: layer.visible ? 'eye' : 'eye-off', title: tip(this.state, 'Visible'), active: layer.visible, onClick: flip({ visible: !layer.visible }) }),
      iconButton({ icon: layer.editable ? 'unlock' : 'lock', title: tip(this.state, 'Locked'), active: !layer.editable, onClick: flip({ editable: !layer.editable }) }),
      ...(index === 0 ? [iconButton({ icon: 'background', title: tip(this.state, 'Background'), active: layer.background, onClick: flip({ background: !layer.background }) })] : []),
      name
    ])
    if (this.state.editable) this.draggable(sprite, head, index)
    return head
  }

  /**
   * The current layer's opacity slider.
   *
   * @param sprite - The sprite.
   * @returns The slider in its label.
   */
  public opacity(sprite: Sprite): HTMLElement {
    const slider: HTMLInputElement = element('input', { title: tip(this.state, 'Opacity'), attributes: { type: 'range', min: '0', max: '255', value: String(sprite.layers[this.state.layer]?.opacity ?? 255) } })
    slider.disabled = !this.state.editable
    slider.addEventListener('change', () => { this.layer(sprite, this.state.layer, { opacity: Number(slider.value) }) })
    return slider
  }

  private pick(sprite: Sprite, index: number, name: HTMLElement, event: MouseEvent): void {
    if (event.detail >= 2 && event.target === name && index === this.state.layer) {
      this.rename(sprite, index, name)
      return
    }
    if (index === this.state.layer) return
    this.state.layer = index
    this.state.changed()
  }

  private rename(sprite: Sprite, index: number, name: HTMLElement): void {
    if (!this.state.editable) return
    const previous: string = sprite.layers[index]?.name ?? ''
    const input: HTMLInputElement = element('input', { title: this.state.text('Layer name'), attributes: { type: 'text', value: previous } })
    let finished = false
    const done = (keep: boolean): void => {
      if (finished) return
      finished = true
      const next: string = input.value.trim()
      if (keep && next !== '' && next !== previous) this.layer(sprite, index, { name: next })
      else this.state.changed()
    }
    input.addEventListener('keydown', (event: KeyboardEvent) => { if (event.key === 'Enter') done(true); if (event.key === 'Escape') done(false) })
    input.addEventListener('blur', () => { done(true) })
    for (const type of ['click', 'mousedown', 'dblclick', 'dragstart']) input.addEventListener(type, (event: Event) => { event.stopPropagation() })
    name.replaceWith(input)
    input.closest('.head')?.setAttribute('draggable', 'false')
    input.focus()
    input.select()
  }

  private draggable(sprite: Sprite, head: HTMLElement, index: number): void {
    head.draggable = true
    head.addEventListener('dragstart', (event: DragEvent) => {
      this.dragged = index
      event.dataTransfer?.setData('text/plain', String(index))
      if (event.dataTransfer !== null) event.dataTransfer.effectAllowed = 'move'
      head.classList.add('dragging')
    })
    head.addEventListener('dragend', () => {
      this.dragged = null
      head.classList.remove('dragging')
    })
    head.addEventListener('dragover', (event: DragEvent) => {
      if (this.dragged === null || this.dragged === index) return
      event.preventDefault()
      if (event.dataTransfer !== null) event.dataTransfer.dropEffect = 'move'
      head.classList.add(this.dragged < index ? 'drop-above' : 'drop-below')
    })
    head.addEventListener('dragleave', () => { head.classList.remove('drop-above', 'drop-below') })
    head.addEventListener('drop', (event: DragEvent) => {
      event.preventDefault()
      head.classList.remove('drop-above', 'drop-below')
      this.drop(sprite, index)
    })
  }

  private drop(sprite: Sprite, index: number): void {
    const from: number | null = this.dragged
    this.dragged = null
    const made: SpriteEdit | null = from === null ? null : SpriteStructure.moveLayer(sprite, from, index)
    if (made === null) return
    this.state.layer = index
    this.state.commit(made, false)
  }

  private layer(sprite: Sprite, index: number, changes: Partial<SpriteLayer>): void {
    const edit: SpriteEdit | null = SpriteStructure.layerProperties(sprite, index, changes)
    if (edit === null || !this.state.editable) this.state.changed()
    else this.state.commit(edit, false)
  }

  private edit(name: string, label: string, edit: () => SpriteEdit | null, select: () => void): HTMLButtonElement {
    return iconButton({ icon: name, title: tip(this.state, label), disabled: !this.state.editable, onClick: () => {
      const made: SpriteEdit | null = edit()
      if (made !== null) select()
      if (made === null) this.state.changed()
      else this.state.commit(made, false)
    } })
  }
}
