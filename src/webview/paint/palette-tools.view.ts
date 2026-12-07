/**
 * The palette tools of the Paint webview: on an editable palette the switch to a palette of the profile or a preset,
 * the primary entry's color (in an RGB sprite the primary color itself), a new entry, the last one removed and a
 * hue-shifted ramp from the primary to the secondary entry; on a fixed palette, which cannot be replaced, the nearest
 * entries of such a ramp; palette import and export; the reference image; the conversion of an RGB sprite into a new
 * indexed file.
 *
 * @module
 */
import { PaletteEdits } from '@/domain/model/paint/editor/palette-edits.model'
import { PalettePresets } from '@/domain/model/paint/editor/palette-preset.model'
import { Palettes } from '@/domain/model/paint/sprite/palette.model'
import { PixelValues } from '@/domain/model/paint/sprite/pixel-value.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { ProfilePalette } from '@/domain/model/paint/editor/sprite-message.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { SpriteEdit } from '@/domain/model/paint/sprite/sprite-edit.model'
import { cssColor, element, iconButton } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'
import { tip } from '@/webview/paint/tooltip'

const REFERENCE = 'warpengine.reference'
const PALETTE_KEY = 'warpengine.palette'

/** Draws the palette tools. */
export class PaletteToolsView {
  /**
   * Creates the view.
   *
   * @param state - The editor state.
   */
  public constructor(private readonly state: EditorState) {}

  /**
   * The tools under the swatches.
   *
   * @param sprite - The sprite.
   * @returns The elements.
   */
  public tools(sprite: Sprite): HTMLElement[] {
    const files: HTMLElement = element('div', { className: 'buttons' }, [
      this.button(['import', 'Import palette…'], () => { this.state.send({ kind: 'importPalette' }) }, this.state.paletteFixed),
      this.button(['export', 'Export palette…'], () => { this.state.send({ kind: 'exportPalette', colors: sprite.palette.colors.slice(1) }) }, false),
      this.button(['reference', 'Reference image…'], () => { this.state.send({ kind: 'pickReference' }) }, false),
      this.button(['deselect', 'Clear reference'], () => { this.reference(sprite, null) }, this.state.reference === null),
      ...(this.state.convertible ? [this.button(['convert', 'Convert to indexed…'], () => { this.state.send({ kind: 'convert' }) }, false)] : [])
    ])
    return [...(this.state.paletteFixed ? this.fixed(sprite) : this.editable(sprite)), files]
  }

  /**
   * Makes the palette from an imported file's colors (an editable palette only).
   *
   * @param sprite - The sprite.
   * @param colors - The colors.
   */
  public imported(sprite: Sprite, colors: readonly PaletteColor[]): void {
    if (!this.state.paletteFixed) this.commit(PaletteEdits.replace(sprite, colors))
  }

  /**
   * Remembers a reference image the user picked in the sprite's properties.
   *
   * @param sprite - The sprite.
   * @param path - The path relative to the sprite file, or `null` to forget it.
   */
  public reference(sprite: Sprite, path: string | null): void {
    const after: Record<string, string | number | boolean> = Object.fromEntries(Object.entries(sprite.properties).filter(([key]) => key !== REFERENCE))
    if (path !== null) after[REFERENCE] = path
    if (path === null) this.state.reference = null
    this.commit({ kind: 'properties', before: { ...sprite.properties }, after })
  }

  private editable(sprite: Sprite): HTMLElement[] {
    const color: HTMLInputElement = element('input', { title: tip(this.state, 'Color'), attributes: { type: 'color', value: `#${Palettes.hex({ ...PixelValues.color(sprite, this.state.primary), alpha: 255 })}` } })
    color.disabled = this.state.primary === 0 && sprite.colorMode !== 'rgb'
    color.addEventListener('change', () => { this.recolor(sprite, { ...Palettes.parseHex(color.value), alpha: 255 }) })
    const last: number = sprite.palette.colors.length - 1
    const [from, to] = [PixelValues.entryOf(sprite, this.state.primary), PixelValues.entryOf(sprite, this.state.secondary)]
    return [...this.presets(sprite), element('div', { className: 'buttons' }, [
      color,
      this.button(['add', 'Add color'], () => { this.commit(PaletteEdits.set(sprite, last + 1, PixelValues.color(sprite, this.state.primary))) }, last + 1 >= Palettes.MAX_COLORS || this.state.primary === 0),
      this.button(['remove', 'Remove last color'], () => { this.commit({ kind: 'palette', before: sprite.palette, after: { colors: sprite.palette.colors.slice(0, -1) } }) }, last < 2),
      this.button(['ramp', 'Ramp'], () => { this.ramp(sprite, from, to) }, from < 1 || to < 1 || Math.abs(from - to) < 2)
    ])]
  }

  private recolor(sprite: Sprite, chosen: PaletteColor): void {
    if (sprite.colorMode !== 'rgb') {
      this.commit(PaletteEdits.set(sprite, this.state.primary, chosen))
      return
    }
    this.state.primary = PixelValues.pack(chosen)
    this.state.changed()
  }

  private presets(sprite: Sprite): HTMLElement[] {
    if (this.state.profilePalettes.length === 0) return []
    const custom: HTMLOptionElement = element('option', { text: this.state.text('Custom palette'), attributes: { value: '' } })
    custom.disabled = true
    const options: HTMLElement[] = this.state.profilePalettes.map((palette: ProfilePalette) => element('option', { text: palette.label, attributes: { value: palette.key } }))
    const select: HTMLSelectElement = element('select', { title: tip(this.state, 'Palette') }, [custom, ...options])
    select.value = PalettePresets.current(this.state.profilePalettes, sprite.properties[PALETTE_KEY], sprite.palette.colors) ?? ''
    select.disabled = !this.state.editable
    select.addEventListener('change', () => { this.switchTo(sprite, select.value) })
    return [element('label', { text: `${this.state.text('Palette')} ` }, [select])]
  }

  private fixed(sprite: Sprite): HTMLElement[] {
    const [from, to] = [PixelValues.color(sprite, this.state.primary), PixelValues.color(sprite, this.state.secondary)]
    const nearest: HTMLElement[] = PaletteEdits.nearest(sprite.palette.colors, PaletteEdits.ramp(from, to, 6)).map((index: number) => {
      const swatch: HTMLElement = element('span', { className: 'swatch', title: String(index), onClick: () => { this.state.primary = PixelValues.ofEntry(sprite, index); this.state.changed() } })
      swatch.style.backgroundColor = cssColor(Palettes.color(sprite.palette, index))
      return swatch
    })
    return [element('div', { className: 'swatches nearest', title: tip(this.state, 'Nearest colors of a ramp') }, nearest)]
  }

  private ramp(sprite: Sprite, from: number, to: number): void {
    const [low, high] = [Math.min(from, to), Math.max(from, to)]
    const colors: PaletteColor[] = PaletteEdits.ramp(Palettes.color(sprite.palette, low), Palettes.color(sprite.palette, high), high - low + 1)
    const after: PaletteColor[] = sprite.palette.colors.map((color: PaletteColor, index: number) => (index >= low && index <= high ? colors[index - low] ?? color : color))
    this.commit({ kind: 'palette', before: sprite.palette, after: { colors: after } })
  }

  private switchTo(sprite: Sprite, key: string): void {
    const palette: ProfilePalette | undefined = this.state.profilePalettes.find((item: ProfilePalette) => item.key === key)
    if (palette === undefined) return
    this.commit({ kind: 'batch', edits: [
      { kind: 'palette', before: sprite.palette, after: { colors: [...palette.colors] } },
      { kind: 'properties', before: { ...sprite.properties }, after: { ...sprite.properties, [PALETTE_KEY]: key } }
    ] })
  }

  private button([name, label]: readonly [string, string], run: () => void, disabled: boolean): HTMLButtonElement {
    return iconButton({ icon: name, title: tip(this.state, label), disabled: disabled || !this.state.editable, onClick: run })
  }

  private commit(edit: SpriteEdit | null): void {
    if (edit === null) this.state.changed()
    else this.state.commit(edit, false)
  }
}
