/**
 * The questions an export of WarpEngine Paint asks once and the sprite or the project remembers: the TIC-80 place
 * and cart, the output form, and the colors every sprite or cell shares (C64, Plus/4).
 *
 * @packageDocumentation
 */
import type { GraphicsPresetDescription } from '../../../domain/model/host/graphics-description.model'
import { C64Encoder } from '../../../domain/model/paint/c64-encoder.model'
import type { C64Colors } from '../../../domain/model/paint/c64-encoder.model'
import type { ColorFamily } from '../../../domain/model/paint/paint-settings.model'
import type { Tic80Place } from '../../../domain/model/paint/tic80-cart.model'
import type { MapPlace } from '../../../domain/model/paint/tic80-map.model'
import { FilePath } from '../../../domain/model/shared/path.model'
import { Dialogs } from '../shared/dialogs'
import { t } from '../shared/l10n'

const C64_COLORS: readonly string[] = ['black', 'white', 'red', 'cyan', 'purple', 'green', 'blue', 'yellow', 'orange', 'brown', 'light red', 'dark grey', 'grey', 'light green', 'light blue', 'light grey']
const TED_COLORS: readonly string[] = ['black', 'white', 'red', 'cyan', 'purple', 'green', 'blue', 'yellow', 'orange', 'brown', 'yellow-green', 'pink', 'blue-green', 'light blue', 'dark blue', 'light green']

/** What a C64 export needs of the shared colors. */
export type C64ColorKey = keyof C64Colors

/** The shared colors to ask. */
export interface ColorsQuestion {
  /** The colors needed. */
  readonly keys: readonly C64ColorKey[]
  /** The set's name, for the title. */
  readonly set: string
  /** The profile's name: its registers and the names of its colors. */
  readonly family: ColorFamily
  /** The highest color number. */
  readonly limit: number
}

const COLOR_NAMES: Readonly<Record<string, (value: number) => string>> = {
  c64: (value: number): string => C64_COLORS[value] ?? '',
  plus4: (value: number): string => `${TED_COLORS[value & 0x0f] ?? ''} · ${t('luminance {0}', value >> 4)}`
}

/** The questions of an export. */
export class ExportDialogs {
  /**
   * Asks which canvas of the profile the sprite is.
   *
   * @param presets - The profile's presets that fit the sprite's size.
   * @returns The preset, or `undefined` when cancelled.
   */
  public static async preset(presets: readonly GraphicsPresetDescription[]): Promise<GraphicsPresetDescription | undefined> {
    return Dialogs.pick(presets.map((preset: GraphicsPresetDescription) => ({ label: preset.label, description: `${String(preset.width)}×${String(preset.height)}`, value: preset })), { title: t('Export Sprite'), placeHolder: t('What the sprite is') })
  }

  /**
   * Asks where in the TIC-80 bank the sprite goes.
   *
   * @returns The place, or `undefined` when cancelled.
   */
  public static async place(): Promise<Tic80Place | undefined> {
    const section: 'TILES' | 'SPRITES' | undefined = await Dialogs.pick([
      { label: t('Sprites (ids 256–511)'), value: 'SPRITES' as const }, { label: t('Tiles (ids 0–255)'), value: 'TILES' as const }
    ], { title: t('Export Sprite'), placeHolder: t('Which part of the bank') })
    if (section === undefined) return undefined
    const tile: string | undefined = await Dialogs.input({ title: t('Export Sprite'), prompt: t('The first tile of the first frame (0–255); the frames follow it to the right'), value: '0', validateInput: (value: string) => (/^\d{1,3}$/.test(value) && Number(value) <= 255 ? null : t('A number from 0 to 255')) })
    return tile === undefined ? undefined : { section, bank: 0, tile: Number(tile) }
  }

  /**
   * Asks where on the TIC-80 map a background goes.
   *
   * @returns The top-left cell, or `undefined` when cancelled.
   */
  public static async mapPlace(): Promise<MapPlace | undefined> {
    const text: string | undefined = await Dialogs.input({ title: t('Export Sprite'), prompt: t('The map cell of the background\'s top-left corner (x,y); 0,0 is the first screen'), value: '0,0', validateInput: (value: string) => (/^\d{1,3},\d{1,3}$/.test(value) ? null : t('Two numbers: x,y')) })
    const [x, y] = (text ?? '').split(',').map(Number)
    return text === undefined || x === undefined || y === undefined ? undefined : { x, y }
  }

  /**
   * Asks which text cart the tiles go into.
   *
   * @param folder - The project folder.
   * @param carts - The project's carts.
   * @returns The cart's absolute path, or `undefined` when cancelled.
   */
  public static async cart(folder: string, carts: readonly string[]): Promise<string | undefined> {
    return Dialogs.pick(carts.map((cart: string) => ({ label: FilePath.relative(folder, cart), value: cart })), { title: t('Export Sprite'), placeHolder: t('The cart the tiles go into') })
  }

  /**
   * Asks the form of a C64 export.
   *
   * @param wrappers - The forms the profile offers.
   * @returns `acme`, `c` or `bin`, or `undefined` when cancelled.
   */
  public static async wrapper(wrappers: readonly string[]): Promise<string | undefined> {
    const labels: Readonly<Record<string, string>> = { acme: t('ACME source (!byte)'), c: t('C source (const unsigned char)'), bin: t('Binary') }
    return Dialogs.pick(wrappers.map((wrapper: string) => ({ label: labels[wrapper] ?? wrapper, value: wrapper })), { title: t('Export Sprite'), placeHolder: t('The form of the generated file') })
  }

  /**
   * Asks the shared colors an export needs: a color number from 0 to the profile's limit for each (the C64's 16
   * hardware colors, the Plus/4's 128 TED attributes), named when the profile's colors have names here.
   *
   * @param question - The colors needed, the set, the profile's name and the highest color number.
   * @returns The colors (the others 0), or `undefined` when cancelled.
   */
  public static async colors(question: ColorsQuestion): Promise<C64Colors | undefined> {
    const { keys, set, family, limit } = question
    const names: Readonly<Record<C64ColorKey, string>> = { background: t('Background'), d022: t('Multicolor 1'), d023: t('Multicolor 2'), d025: t('Sprite multicolor 1'), d026: t('Sprite multicolor 2') }
    const name: (value: number) => string = COLOR_NAMES[family] ?? ((): string => '')
    const choices: { label: string, value: number }[] = Array.from({ length: limit + 1 }, (_unused: unknown, value: number) => ({ label: `${String(value)} ${name(value)}`.trim(), value }))
    const colors: Record<C64ColorKey, number> = { background: 0, d022: 0, d023: 0, d025: 0, d026: 0 }
    for (const key of keys) {
      const value: number | undefined = await Dialogs.pick(choices, { title: t('Shared colors: {0}', set), placeHolder: `${names[key]} (${C64Encoder.register(key, family)})` })
      if (value === undefined) return undefined
      colors[key] = value
    }
    return colors
  }
}
