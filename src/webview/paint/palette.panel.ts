/**
 * The palette of the Paint webview: the primary and secondary colors, and a swatch per entry (left click: primary,
 * right click: secondary; entry 0 is the transparent one).
 *
 * @module
 */
import { Palettes } from '../../domain/model/paint/palette.model'
import type { PaletteColor } from '../../domain/model/paint/palette.model'
import type { Sprite } from '../../domain/model/paint/sprite.model'
import { cssColor, element } from './dom'
import type { EditorState } from './editor.state'

/** Draws the palette. */
export class PalettePanel {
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
    const current: HTMLElement = element('div', { className: 'current' }, [this.swatch(sprite, this.state.primary, 'primary'), this.swatch(sprite, this.state.secondary, 'secondary')])
    const swatches: HTMLElement[] = sprite.palette.colors.map((_color: PaletteColor, index: number) => this.entry(sprite, index))
    this.root.replaceChildren(element('h2', { text: this.state.text('Palette') }), current, element('div', { className: 'swatches' }, swatches))
  }

  private entry(sprite: Sprite, index: number): HTMLElement {
    const marks: string = [index === this.state.primary ? 'primary' : '', index === this.state.secondary ? 'secondary' : ''].join(' ')
    const swatch: HTMLElement = this.swatch(sprite, index, `entry ${marks}`)
    swatch.addEventListener('click', () => { this.choose(index, false) })
    swatch.addEventListener('contextmenu', (event: MouseEvent) => {
      event.preventDefault()
      this.choose(index, true)
    })
    return swatch
  }

  private swatch(sprite: Sprite, index: number, className: string): HTMLElement {
    const color: PaletteColor = Palettes.color(sprite.palette, index)
    const swatch: HTMLElement = element('span', { className: `swatch ${className}${index === 0 ? ' transparent' : ''}`, title: `${String(index)} #${Palettes.hex(color)}` })
    if (index !== 0) swatch.style.backgroundColor = cssColor(color)
    return swatch
  }

  private choose(index: number, secondary: boolean): void {
    if (secondary) this.state.secondary = index
    else this.state.primary = index
    this.state.changed()
  }
}
