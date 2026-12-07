/**
 * The C64 screen set encoder of WarpEngine Paint: multicolor character screens, one a frame, that share their
 * character sets. The screens are cut into bands of character rows; every band has a character set of its own,
 * shared by every frame. Each character row has its own background, $D022 and $D023 (a game sets them with a raster
 * interrupt), and each character one color of its own (the color RAM value a game writes for it).
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { C64Cells } from '@/domain/model/paint/c64-cells.model'
import { Composite } from '@/domain/model/paint/composite.model'
import type { LabeledBytes } from '@/domain/model/paint/export-wrapper.model'
import type { Sprite } from '@/domain/model/paint/sprite.model'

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

/** What a screen set is encoded with: the bands (`null` for one band of every row) and the colors of every row. */
export interface ScreenSetup {
  /** The bands, top to bottom. */
  readonly bands: readonly ScreenBand[] | null
  /** The colors of every character row, top to bottom. */
  readonly rows: readonly RowColors[]
}

/** One cell as a character: its bitmap and its own color (-1 when no pixel uses it). */
interface ScreenChar {
  readonly bitmap: readonly number[]
  readonly color: number
}

/** One band to encode: its characters in every frame, and the code lists of the frames to add to. */
interface BandJob {
  readonly band: ScreenBand
  readonly at: number
  readonly label: string
  readonly cells: readonly (readonly ScreenChar[])[]
  readonly codes: number[][]
}

const CELL_WIDTH = 4
const CELL_HEIGHT = 8
const MULTICOLOR = 8
const NO_COLOR = -1
const HIGHEST_OWN = 7
const CODES = 256

/** Encodes a C64 screen set (see the module comment) and reads its settings. */
export class C64Screens {
  /**
   * Reads the bands of `we.paint.json`: `rows:first:limit` for each, separated by spaces (`11:64:190 11:0:251`).
   *
   * @param text - The setting, or `null`.
   * @returns The bands, or `null` for one band of every row.
   * @throws {@link domain/model/shared/message.model!DomainError} When a band is not three whole numbers, or its codes do not fit 0–255.
   */
  public static bands(text: string | null): ScreenBand[] | null {
    if (text === null || text.trim() === '') return null
    return text.trim().split(/\s+/).map((part: string) => {
      const numbers: number[] = part.split(':').map(Number)
      const [rows, first, limit] = numbers
      if (numbers.length !== 3 || rows === undefined || first === undefined || limit === undefined || !numbers.every((value: number) => Number.isInteger(value) && value >= 0) || rows === 0 || first + limit > CODES) {
        throw new DomainError(msg('The band "{0}" is not rows:first:limit with the codes in 0–255.', part))
      }
      return { rows, first, limit }
    })
  }

  /**
   * Reads the row colors of `we.paint.json`: `background,d022,d023` for each character row, separated by spaces.
   *
   * @param text - The setting, or `null`.
   * @returns The colors of every row.
   * @throws {@link domain/model/shared/message.model!DomainError} When the setting is missing, or a row is not three colors 0–15.
   */
  public static rows(text: string | null): RowColors[] {
    if (text === null || text.trim() === '') throw new DomainError(msg('A screen set needs the colors of every character row: set rows (background,d022,d023 for each row) in we.paint.json.'))
    return text.trim().split(/\s+/).map((part: string) => {
      const colors: number[] = part.split(',').map(Number)
      const [background, d022, d023] = colors
      if (colors.length !== 3 || background === undefined || d022 === undefined || d023 === undefined || !colors.every((value: number) => Number.isInteger(value) && value >= 0 && value <= 15)) {
        throw new DomainError(msg('The row colors "{0}" are not background,d022,d023 with colors 0–15.', part))
      }
      return [background, d022, d023]
    })
  }

  /**
   * Encodes every frame: for each band its character set (`<label>_chars<b>`, the distinct characters in ascending
   * order, 8 bytes each) and the color RAM value of each character (`<label>_colors<b>`, its own color plus 8),
   * then the row colors (`<label>_rows`, 3 bytes a row) and for each frame its character codes row by row, packed by
   * runs as a packed picture's tables are (`<label>_map<f>`). A pixel of the row's background is %00, of $D022 %01,
   * of $D023 %10, any other %11: the cell's own color (0–7, one a cell; a see-through pixel is the background).
   * Characters without a %11 pixel are the same character whatever their color.
   *
   * @param sprite - The sprite: 4×8 cells at a 2:1 pixel ratio, one screen a frame.
   * @param setup - The bands and the row colors.
   * @param label - The label the blocks are named after.
   * @returns The blocks, in file order.
   * @throws {@link domain/model/shared/message.model!DomainError} When the canvas is not multicolor whole cells, the bands or rows do not cover the character rows, a cell has two own colors or one above 7, or a band has more characters than it may.
   */
  public static encode(sprite: Sprite, setup: ScreenSetup, label: string): LabeledBytes[] {
    if (sprite.pixelRatio.width !== 2 || sprite.width % CELL_WIDTH !== 0 || sprite.height % CELL_HEIGHT !== 0) throw new DomainError(msg('A screen set is multicolor whole 4×8 cells.'))
    const columns: number = sprite.width / CELL_WIDTH
    const charRows: number = sprite.height / CELL_HEIGHT
    const bands: readonly ScreenBand[] = setup.bands ?? [{ rows: charRows, first: 0, limit: CODES }]
    if (bands.reduce((sum: number, band: ScreenBand) => sum + band.rows, 0) !== charRows) throw new DomainError(msg('The bands have other than the {0} character rows of the canvas.', charRows))
    if (setup.rows.length !== charRows) throw new DomainError(msg('rows has the colors of {0} character rows; the canvas has {1}.', setup.rows.length, charRows))
    const cells: ScreenChar[][] = sprite.frames.map((_frame: unknown, frame: number) => C64Screens.cells(sprite, frame, setup.rows))
    const blocks: LabeledBytes[] = []
    const codes: number[][] = cells.map(() => [])
    let top = 0
    bands.forEach((band: ScreenBand, at: number) => {
      const banded: ScreenChar[][] = cells.map((frameCells: readonly ScreenChar[]) => frameCells.slice(top * columns, (top + band.rows) * columns))
      blocks.push(...C64Screens.band({ band, at, label, cells: banded, codes }))
      top += band.rows
    })
    blocks.push({ label: `${label}_rows`, bytes: Uint8Array.from(setup.rows.flatMap((colors: RowColors) => [...colors])) })
    codes.forEach((frameCodes: readonly number[], frame: number) => blocks.push({ label: `${label}_map${String(frame)}`, bytes: Uint8Array.from(C64Cells.rle(frameCodes)) }))
    return blocks
  }

  private static cells(sprite: Sprite, frame: number, rows: readonly RowColors[]): ScreenChar[] {
    const pixels: Uint32Array = Composite.values(sprite, frame)
    const columns: number = sprite.width / CELL_WIDTH
    return Array.from({ length: columns * (sprite.height / CELL_HEIGHT) }, (_u: unknown, cell: number) => {
      const row: number = Math.floor(cell / columns)
      return C64Screens.cell(pixels, sprite.width, { x: (cell % columns) * CELL_WIDTH, y: row * CELL_HEIGHT, frame }, rows[row] ?? [0, 0, 0])
    })
  }

  private static band(job: BandJob): LabeledBytes[] {
    const { band, at, label, cells, codes } = job
    const keys = new Map<string, ScreenChar>(cells.flat().map((char: ScreenChar) => [C64Screens.key(char), char]))
    const distinct: ScreenChar[] = [...keys.values()].sort((a: ScreenChar, b: ScreenChar) => C64Screens.compare(a, b))
    if (distinct.length > band.limit) throw new DomainError(msg('Band {0} has {1} distinct characters; it may have {2}.', at, distinct.length, band.limit))
    const index = new Map<string, number>(distinct.map((char: ScreenChar, code: number) => [C64Screens.key(char), band.first + code]))
    cells.forEach((frameCells: readonly ScreenChar[], frame: number) => codes[frame]?.push(...frameCells.map((char: ScreenChar) => index.get(C64Screens.key(char)) ?? 0)))
    return [
      { label: `${label}_chars${String(at)}`, bytes: Uint8Array.from(distinct.flatMap((char: ScreenChar) => [...char.bitmap])) },
      { label: `${label}_colors${String(at)}`, bytes: Uint8Array.from(distinct.map((char: ScreenChar) => Math.max(0, char.color) | MULTICOLOR)) }
    ]
  }

  private static cell(pixels: Uint32Array, width: number, at: { readonly x: number, readonly y: number, readonly frame: number }, colors: RowColors): ScreenChar {
    let own: number = NO_COLOR
    const bitmap: number[] = Array.from({ length: CELL_HEIGHT }, (_u: unknown, row: number) => {
      let byte = 0
      for (let x = 0; x < CELL_WIDTH; x++) {
        const index: number = pixels[(at.y + row) * width + at.x + x] ?? 0
        const color: number = index === 0 ? colors[0] : index - 1
        let code: number = colors.indexOf(color)
        if (code < 0) {
          if (color > HIGHEST_OWN || (own !== NO_COLOR && own !== color)) throw new DomainError(msg('The cell at {0},{1} of frame {2} needs a color of its own that is not one 0–7 for the whole cell.', at.x, at.y, at.frame))
          own = color
          code = 3
        }
        byte = (byte << 2) | code
      }
      return byte
    })
    return { bitmap, color: own }
  }

  private static key(char: ScreenChar): string {
    return `${char.bitmap.join(',')}:${String(char.color)}`
  }

  private static compare(a: ScreenChar, b: ScreenChar): number {
    const at: number = a.bitmap.findIndex((value: number, index: number) => value !== b.bitmap[index])
    return at < 0 ? a.color - b.color : (a.bitmap[at] ?? 0) - (b.bitmap[at] ?? 0)
  }
}
