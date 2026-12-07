/**
 * The color panel of the Paint webview: the primary and the secondary color as two large overlapping swatches (as in
 * LibreSprite and Pixelorama), their values (an index, or a color in an RGB sprite) and hex colors, and the swap (X).
 *
 * @module
 */
import { Palettes } from '@/domain/model/paint/sprite/palette.model'
import { PixelValues } from '@/domain/model/paint/sprite/pixel-value.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import { cssColor, element, iconButton } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'
import { tip } from '@/webview/paint/tooltip'

/** Draws the color panel. */
export class ColorsPanel {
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
    const swap: HTMLElement = iconButton({ icon: 'swap', title: tip(this.state, 'Swap colors', 'X'), onClick: () => { this.swap() } })
    const pair: HTMLElement = element('div', { className: 'pair' }, [this.swatch(sprite, this.state.secondary, 'secondary'), this.swatch(sprite, this.state.primary, 'primary')])
    this.root.replaceChildren(pair, element('div', { className: 'values' }, [this.value(sprite, this.state.primary, 'Primary'), this.value(sprite, this.state.secondary, 'Secondary')]), swap)
  }

  private swatch(sprite: Sprite, index: number, role: string): HTMLElement {
    const color: PaletteColor = PixelValues.color(sprite, index)
    const swatch: HTMLElement = element('span', { className: `big ${role}${index === 0 ? ' transparent' : ''}`, title: this.state.text(role === 'primary' ? 'Primary' : 'Secondary') })
    if (index !== 0) swatch.style.backgroundColor = cssColor(color)
    return swatch
  }

  private value(sprite: Sprite, index: number, label: string): HTMLElement {
    if (index === 0) return element('div', { className: 'value', text: `${this.state.text(label)}: ${this.state.text('transparent')}` })
    const hex = `#${Palettes.hex({ ...PixelValues.color(sprite, index), alpha: 255 })}`
    return element('div', { className: 'value', text: `${this.state.text(label)}: ${sprite.colorMode === 'rgb' ? PixelValues.label(sprite, index) : `${String(index)} · ${hex}`}` })
  }

  private swap(): void {
    ;[this.state.primary, this.state.secondary] = [this.state.secondary, this.state.primary]
    this.state.changed()
  }
}
