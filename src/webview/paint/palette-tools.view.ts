/**
 * The palette tools of the Paint webview: on an editable palette the primary entry's color, a new entry, the last one
 * removed and a hue-shifted ramp from the primary to the secondary entry; on a fixed palette the switch to another
 * palette of the profile and the nearest entries of such a ramp; palette import and export; the reference image.
 *
 * @module
 */
import { PaletteEdits } from '../../domain/model/paint/palette-edits.model'
import { Palettes } from '../../domain/model/paint/palette.model'
import type { PaletteColor } from '../../domain/model/paint/palette.model'
import type { ProfilePalette } from '../../domain/model/paint/sprite-message.model'
import type { Sprite } from '../../domain/model/paint/sprite.model'
import type { SpriteEdit } from '../../domain/model/paint/sprite-edit.model'
import { cssColor, element, iconButton } from './dom'
import type { EditorState } from './editor.state'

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
      this.button(['deselect', 'Clear reference'], () => { this.reference(sprite, null) }, this.state.reference === null)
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
    const color: HTMLInputElement = element('input', { title: this.state.text('Color'), attributes: { type: 'color', value: `#${Palettes.hex({ ...Palettes.color(sprite.palette, this.state.primary), alpha: 255 })}` } })
    color.disabled = this.state.primary === 0
    color.addEventListener('change', () => { this.commit(PaletteEdits.set(sprite, this.state.primary, { ...Palettes.parseHex(color.value), alpha: 255 })) })
    const last: number = sprite.palette.colors.length - 1
    return [element('div', { className: 'buttons' }, [
      color,
      this.button(['add', 'Add color'], () => { this.commit(PaletteEdits.set(sprite, last + 1, Palettes.color(sprite.palette, this.state.primary))) }, last + 1 >= Palettes.MAX_COLORS),
      this.button(['remove', 'Remove last color'], () => { this.commit({ kind: 'palette', before: sprite.palette, after: { colors: sprite.palette.colors.slice(0, -1) } }) }, last < 2),
      this.button(['ramp', 'Ramp'], () => { this.ramp(sprite) }, Math.abs(this.state.primary - this.state.secondary) < 2 || this.state.secondary === 0)
    ])]
  }

  private fixed(sprite: Sprite): HTMLElement[] {
    const select: HTMLSelectElement = element('select', {}, this.state.profilePalettes.map((palette: ProfilePalette) => element('option', { text: palette.label, attributes: { value: palette.key } })))
    select.value = String(sprite.properties[PALETTE_KEY] ?? '')
    select.disabled = !this.state.editable
    select.addEventListener('change', () => { this.switchTo(sprite, select.value) })
    const [from, to] = [Palettes.color(sprite.palette, this.state.primary), Palettes.color(sprite.palette, this.state.secondary)]
    const nearest: HTMLElement[] = PaletteEdits.nearest(sprite.palette.colors, PaletteEdits.ramp(from, to, 6)).map((index: number) => {
      const swatch: HTMLElement = element('span', { className: 'swatch', title: String(index), onClick: () => { this.state.primary = index; this.state.changed() } })
      swatch.style.backgroundColor = cssColor(Palettes.color(sprite.palette, index))
      return swatch
    })
    return [element('label', { text: `${this.state.text('Palette')} ` }, [select]), element('div', { className: 'swatches nearest', title: this.state.text('Nearest colors of a ramp') }, nearest)]
  }

  private ramp(sprite: Sprite): void {
    const [low, high] = [Math.min(this.state.primary, this.state.secondary), Math.max(this.state.primary, this.state.secondary)]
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
    return iconButton({ icon: name, title: this.state.text(label), disabled: disabled || !this.state.editable, onClick: run })
  }

  private commit(edit: SpriteEdit | null): void {
    if (edit === null) this.state.changed()
    else this.state.commit(edit, false)
  }
}
