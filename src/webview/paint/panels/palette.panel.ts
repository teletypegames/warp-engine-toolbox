/**
 * The palette of the Paint webview: the primary and secondary colors, and a swatch per entry (left click: primary,
 * right click: secondary; entry 0 is the transparent one). In an RGB sprite the swatches pick colors, the pixels do not
 * depend on them. The entries the project's sprites or cells share (C64 $D021, $D022/$D023, $D025/$D026) are marked
 * and listed with their registers, with what a multicolor sprite's bit pairs mean.
 *
 * @module
 */
import { PaletteEdits } from '@/domain/model/paint/editor/palette-edits.model'
import { Palettes } from '@/domain/model/paint/sprite/palette.model'
import { PixelValues } from '@/domain/model/paint/sprite/pixel-value.model'
import type { SharedSlot } from '@/domain/model/paint/sprite/cell-check.model'
import type { SpriteEdit } from '@/domain/model/paint/sprite/sprite-edit.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import { cssColor, element } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'
import { PaletteToolsView } from '@/webview/paint/panels/palette-tools.view'

/** Draws the palette. */
export class PalettePanel {
  private readonly tools: PaletteToolsView

  /**
   * Creates the panel.
   *
   * @param state - The editor state.
   * @param root - The panel's element.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement) {
    this.tools = new PaletteToolsView(state)
  }

  /**
   * The palette tools, for the host's messages (an imported palette, a reference image).
   *
   * @returns The tools.
   */
  public get paletteTools(): PaletteToolsView {
    return this.tools
  }

  /** Draws the panel again. */
  public draw(): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) {
      this.root.replaceChildren()
      return
    }
    const swatches: HTMLElement[] = sprite.palette.colors.map((_color: PaletteColor, index: number) => this.entry(sprite, index))
    this.root.replaceChildren(element('h2', { text: this.state.text('Palette') }), element('div', { className: 'swatches' }, swatches), ...this.sharedList(sprite), ...this.tools.tools(sprite))
  }

  private sharedList(sprite: Sprite): HTMLElement[] {
    const { slots, hint } = this.state.shared
    const rows: HTMLElement[] = slots.map((slot: SharedSlot) => element('div', { className: 'slot' }, [this.swatch(sprite, slot.index, 'mini'), element('span', { text: `${slot.label} · ${this.state.text('shared')}` })]))
    return [...(rows.length === 0 ? [] : [element('div', { className: 'slots' }, rows)]), ...(hint === null ? [] : [element('p', { className: 'hint', text: hint })])]
  }

  private entry(sprite: Sprite, index: number): HTMLElement {
    const value: number = PixelValues.ofEntry(sprite, index)
    const marks: string = [value === this.state.primary ? 'primary' : '', value === this.state.secondary ? 'secondary' : ''].join(' ')
    const slot: SharedSlot | undefined = this.state.shared.slots.find((item: SharedSlot) => item.index === index)
    const swatch: HTMLElement = this.swatch(sprite, index, `entry ${marks}${slot === undefined ? '' : ' shared'}`, `${slot === undefined ? '' : ` · ${slot.label}`}\n${this.state.text('hint:Palette color')}`)
    swatch.addEventListener('click', () => { this.choose(value, false) })
    if (index > 0 && this.state.editable && !this.state.paletteFixed) this.draggable(sprite, swatch, index)
    swatch.addEventListener('contextmenu', (event: MouseEvent) => {
      event.preventDefault()
      this.choose(value, true)
    })
    return swatch
  }

  private draggable(sprite: Sprite, swatch: HTMLElement, index: number): void {
    swatch.draggable = true
    swatch.addEventListener('dragstart', (event: DragEvent) => { event.dataTransfer?.setData('text/plain', String(index)) })
    swatch.addEventListener('dragover', (event: DragEvent) => { event.preventDefault() })
    swatch.addEventListener('drop', (event: DragEvent) => {
      event.preventDefault()
      const edit: SpriteEdit | null = PaletteEdits.move(sprite, Number(event.dataTransfer?.getData('text/plain')), index)
      if (edit !== null) this.state.commit(edit, false)
    })
  }

  private swatch(sprite: Sprite, index: number, className: string, more: string = ''): HTMLElement {
    const color: PaletteColor = Palettes.color(sprite.palette, index)
    const swatch: HTMLElement = element('span', { className: `swatch ${className}${index === 0 ? ' transparent' : ''}`, title: `${String(index)} #${Palettes.hex(color)}${more}` })
    if (index !== 0) swatch.style.backgroundColor = cssColor(color)
    return swatch
  }

  private choose(value: number, secondary: boolean): void {
    if (secondary) this.state.secondary = value
    else this.state.primary = value
    this.state.changed()
  }
}
