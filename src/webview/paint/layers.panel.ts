/**
 * The layers of the Paint webview, topmost first: choose one, show or hide it, lock it, rename it (double click),
 * set its preview opacity; add, delete and move layers.
 *
 * @module
 */
import { SpriteStructure } from '../../domain/model/paint/sprite-structure.model'
import type { Sprite, SpriteLayer } from '../../domain/model/paint/sprite.model'
import type { SpriteEdit } from '../../domain/model/paint/sprite-edit.model'
import { element } from './dom'
import type { EditorState } from './editor.state'

/** Draws the layer list and its buttons. */
export class LayersPanel {
  /**
   * Creates the panel.
   *
   * @param state - The editor state.
   * @param root - The panel's element.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement) {}

  /** Draws the panel again. */
  public draw(): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) {
      this.root.replaceChildren()
      return
    }
    const rows: HTMLElement[] = sprite.layers.map((layer: SpriteLayer, index: number) => this.row(sprite, layer, index)).reverse()
    this.root.replaceChildren(element('h2', { text: this.state.text('Layers') }), element('div', { className: 'list' }, rows), this.opacity(sprite), this.buttons(sprite))
  }

  private row(sprite: Sprite, layer: SpriteLayer, index: number): HTMLElement {
    const name: HTMLElement = element('span', { className: 'name', text: layer.name })
    name.addEventListener('dblclick', () => { this.rename(sprite, index, name) })
    return element('div', { className: index === this.state.layer ? 'layer active' : 'layer', onClick: () => { this.state.layer = index; this.state.changed() } }, [
      this.toggle(sprite, index, { label: 'Visible', value: layer.visible, change: (value: boolean) => ({ visible: value }) }),
      this.toggle(sprite, index, { label: 'Locked', value: !layer.editable, change: (value: boolean) => ({ editable: !value }) }),
      ...(index === 0 ? [this.toggle(sprite, index, { label: 'Background', value: layer.background, change: (value: boolean) => ({ background: value }) })] : []),
      name
    ])
  }

  private toggle(sprite: Sprite, index: number, input: Toggle): HTMLElement {
    const box: HTMLInputElement = element('input', { title: this.state.text(input.label), attributes: { type: 'checkbox' } })
    box.checked = input.value
    box.disabled = !this.state.editable
    box.addEventListener('click', (event: MouseEvent) => { event.stopPropagation() })
    box.addEventListener('change', () => { this.commit(SpriteStructure.layerProperties(sprite, index, input.change(box.checked))) })
    return box
  }

  private rename(sprite: Sprite, index: number, name: HTMLElement): void {
    if (!this.state.editable) return
    const previous: string = sprite.layers[index]?.name ?? ''
    const input: HTMLInputElement = element('input', { title: this.state.text('Layer name'), attributes: { type: 'text', value: previous } })
    let finished = false
    const done = (): void => {
      if (finished) return
      finished = true
      this.commit(SpriteStructure.layerProperties(sprite, index, { name: input.value.trim() || previous }))
    }
    input.addEventListener('keydown', (event: KeyboardEvent) => { if (event.key === 'Enter') done(); if (event.key === 'Escape') this.state.changed() })
    input.addEventListener('blur', done)
    name.replaceWith(input)
    input.focus()
  }

  private opacity(sprite: Sprite): HTMLElement {
    const layer: SpriteLayer | undefined = sprite.layers[this.state.layer]
    const range: HTMLInputElement = element('input', { attributes: { type: 'range', min: '0', max: '255', value: String(layer?.opacity ?? 255) } })
    range.disabled = !this.state.editable
    range.addEventListener('change', () => { this.commit(SpriteStructure.layerProperties(sprite, this.state.layer, { opacity: Number(range.value) })) })
    return element('label', { className: 'opacity', text: `${this.state.text('Opacity')} ` }, [range])
  }

  private buttons(sprite: Sprite): HTMLElement {
    const at: number = this.state.layer
    const button = (label: string, edit: () => SpriteEdit | null, select: number): HTMLElement => element('button', {
      text: this.state.text(label), onClick: () => { this.state.layer = select; this.commit(edit()) }
    })
    return element('div', { className: 'buttons' }, [
      button('New layer', () => SpriteStructure.addLayer(sprite, at + 1, `Layer ${String(sprite.layers.length + 1)}`), at + 1),
      button('Delete layer', () => SpriteStructure.removeLayer(sprite, at), at - 1),
      button('Move up', () => SpriteStructure.moveLayer(sprite, at, at + 1), at + 1),
      button('Move down', () => SpriteStructure.moveLayer(sprite, at, at - 1), at - 1)
    ])
  }

  private commit(edit: SpriteEdit | null): void {
    if (edit === null) this.state.changed()
    else this.state.commit(edit, false)
  }
}

/** One checkbox of a layer row. */
interface Toggle {
  /** The English tooltip. */
  readonly label: string
  /** Whether it is checked. */
  readonly value: boolean
  /** The layer properties a new value sets. */
  readonly change: (value: boolean) => Partial<SpriteLayer>
}
