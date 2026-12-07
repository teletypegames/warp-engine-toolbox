/**
 * The settings and the data layout of a C64 screen set (multicolor character screens, one a frame, sharing a
 * character set per band of rows): reading the export entry's settings of `we.paint.json`, the characters as keys,
 * and the info block that opens every export so that the data can be read back without its labels.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'

/** A band of character rows with its own character set. */
export interface ScreenBand {
  /** How many character rows. */
  readonly rows: number
  /** The character code of its first character. */
  readonly first: number
  /** The most characters it may have. */
  readonly limit: number
}

/** The colors of a character row: the background, $D022 and $D023. */
export type RowColors = readonly [number, number, number]

/** A character pinned to a code: the character of a cell of a frame. */
export interface FixedChar {
  /** The code it gets. */
  readonly code: number
  /** The frame of the cell. */
  readonly frame: number
  /** The cell's column. */
  readonly column: number
  /** The cell's character row. */
  readonly row: number
}

/** The settings of a screen set as the export entry keeps them (text values, `null` when not set). */
export interface ScreenOptions {
  /** `rows:first:limit …`. */
  readonly bands: string | null
  /** `background,d022,d023 …`. */
  readonly rows: string | null
  /** `sorted` (the default) or `stable`. */
  readonly codes: string | null
  /** `code@frame:column,row …`. */
  readonly fixed: string | null
  /** `char` (the default) or `cell`. */
  readonly colors: string | null
  /** `rle` (the default) or `raw`. */
  readonly map: string | null
  /** The bytes of the export as it is now (the blocks one after the other), for `stable` codes; `null` when there is none. */
  readonly previous: Uint8Array | null
}

/** A screen set's settings, read. */
export interface ScreenSetup {
  /** The bands, top to bottom, or `null` for one band of every row. */
  readonly bands: readonly ScreenBand[] | null
  /** The colors of every character row, top to bottom. */
  readonly rows: readonly RowColors[]
  /** `true`: a character keeps the code the current export gives it. */
  readonly stable: boolean
  /** The pinned characters. */
  readonly fixed: readonly FixedChar[]
  /** `true`: a color map a frame instead of one color a character. */
  readonly cellColors: boolean
  /** `true`: the character codes unpacked. */
  readonly rawMap: boolean
  /** The current export's bytes, or `null`. */
  readonly previous: Uint8Array | null
}

/** One cell as a character: its bitmap and its own color (-1 when no pixel uses it). */
export interface ScreenChar {
  /** The 8 bitmap bytes. */
  readonly bitmap: readonly number[]
  /** The own color 0–7, or -1. */
  readonly color: number
}

const CODES = 256
const FLAG_CELL_COLORS = 1
const FLAG_RAW_MAP = 2

/** Reads a screen set's settings and keeps its layout rules. */
export class ScreenSets {
  /**
   * Reads the settings of an export entry.
   *
   * @param options - The settings as text.
   * @returns The settings.
   * @throws {@link domain/model/shared/message.model!DomainError} When a setting is not in its form.
   */
  public static setup(options: ScreenOptions): ScreenSetup {
    const choice = (value: string | null, allowed: readonly string[]): string => {
      const picked: string = value ?? allowed[0] ?? ''
      if (!allowed.includes(picked)) throw new DomainError(msg('"{0}" is not one of {1}.', picked, allowed.join(', ')))
      return picked
    }
    return {
      bands: ScreenSets.bands(options.bands), rows: ScreenSets.rows(options.rows), stable: choice(options.codes, ['sorted', 'stable']) === 'stable',
      fixed: ScreenSets.fixed(options.fixed), cellColors: choice(options.colors, ['char', 'cell']) === 'cell', rawMap: choice(options.map, ['rle', 'raw']) === 'raw', previous: options.previous
    }
  }

  /**
   * Reads the bands: `rows:first:limit` for each, separated by spaces (`11:64:190 11:0:251`).
   *
   * @param text - The setting, or `null`.
   * @returns The bands, or `null` for one band of every row.
   * @throws {@link domain/model/shared/message.model!DomainError} When a band is not three whole numbers, or its codes do not fit 0–255.
   */
  public static bands(text: string | null): ScreenBand[] | null {
    if (text === null || text.trim() === '') return null
    return ScreenSets.parts(text).map((part: string) => {
      const [rows, first, limit] = ScreenSets.numbers(part, ':', 3)
      if (rows === undefined || first === undefined || limit === undefined || rows === 0 || first + limit > CODES) throw new DomainError(msg('The band "{0}" is not rows:first:limit with the codes in 0–255.', part))
      return { rows, first, limit }
    })
  }

  /**
   * Reads the row colors: `background,d022,d023` for each character row, separated by spaces.
   *
   * @param text - The setting, or `null`.
   * @returns The colors of every row.
   * @throws {@link domain/model/shared/message.model!DomainError} When the setting is missing, or a row is not three colors 0–15.
   */
  public static rows(text: string | null): RowColors[] {
    if (text === null || text.trim() === '') throw new DomainError(msg('A screen set needs the colors of every character row: set rows (background,d022,d023 for each row) in we.paint.json.'))
    return ScreenSets.parts(text).map((part: string) => {
      const [background, d022, d023] = ScreenSets.numbers(part, ',', 3)
      if (background === undefined || d022 === undefined || d023 === undefined || Math.max(background, d022, d023) > 15) throw new DomainError(msg('The row colors "{0}" are not background,d022,d023 with colors 0–15.', part))
      return [background, d022, d023]
    })
  }

  /**
   * Reads the pinned characters: `code@frame:column,row` for each, separated by spaces.
   *
   * @param text - The setting, or `null`.
   * @returns The pinned characters.
   * @throws {@link domain/model/shared/message.model!DomainError} When one is not in that form or its code is above 255.
   */
  public static fixed(text: string | null): FixedChar[] {
    if (text === null || text.trim() === '') return []
    return ScreenSets.parts(text).map((part: string) => {
      const [code, frame, column, row] = (/^(\d+)@(\d+):(\d+),(\d+)$/.exec(part) ?? []).slice(1).map(Number)
      if (code === undefined || frame === undefined || column === undefined || row === undefined || code >= CODES) throw new DomainError(msg('The pinned character "{0}" is not code@frame:column,row with a code 0–255.', part))
      return { code, frame, column, row }
    })
  }

  /**
   * The key two cells share when they are the same character: the bitmap, and the own color when the characters
   * carry one (a cell with no own-color pixel matches whatever the color).
   *
   * @param char - The character.
   * @param cellColors - `true` when the colors are a map of their own.
   * @returns The key.
   */
  public static key(char: ScreenChar, cellColors: boolean): string {
    return `${char.bitmap.join(',')}:${String(cellColors ? -1 : char.color)}`
  }

  /**
   * The info block: the bands, the frames, the flags (1: a color map a frame, 2: unpacked character codes), then
   * per band its rows, its first code and how many characters it has (0 for 256).
   *
   * @param setup - The settings.
   * @param frames - How many frames.
   * @param bands - The bands with the number of characters each has.
   * @returns The bytes.
   */
  public static info(setup: ScreenSetup, frames: number, bands: readonly (ScreenBand & { readonly count: number })[]): Uint8Array {
    const flags: number = (setup.cellColors ? FLAG_CELL_COLORS : 0) | (setup.rawMap ? FLAG_RAW_MAP : 0)
    return Uint8Array.from([bands.length, frames, flags, ...bands.flatMap((band) => [band.rows, band.first, band.count & 0xff])])
  }

  /**
   * Tells whether a bitmap has a pixel of the own color (%11).
   *
   * @param bitmap - The 8 bitmap bytes.
   * @returns `true` when one has.
   */
  public static usesOwn(bitmap: readonly number[]): boolean {
    return bitmap.some((byte: number) => [0, 2, 4, 6].some((shift: number) => ((byte >> shift) & 3) === 3))
  }

  /** No settings: what an export entry without them reads as. */
  public static readonly NONE: ScreenOptions = { bands: null, rows: null, codes: null, fixed: null, colors: null, map: null, previous: null }

  /** The flag of a color map a frame in the info block. */
  public static readonly FLAG_CELL_COLORS: number = FLAG_CELL_COLORS

  /** The flag of unpacked character codes in the info block. */
  public static readonly FLAG_RAW_MAP: number = FLAG_RAW_MAP

  private static parts(text: string): string[] {
    return text.trim().split(/\s+/)
  }

  private static numbers(part: string, separator: string, count: number): (number | undefined)[] {
    const numbers: number[] = part.split(separator).map((item: string) => (/^\d+$/.test(item) ? Number(item) : NaN))
    return numbers.length === count && numbers.every((value: number) => Number.isInteger(value)) ? numbers : []
  }
}
