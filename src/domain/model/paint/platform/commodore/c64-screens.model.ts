/**
 * The C64 screen set encoder of WarpEngine Paint: multicolor character screens, one a frame, that share their
 * character sets. The screens are cut into bands of character rows; every band has a character set of its own,
 * shared by every frame. Each character row has its own background, $D022 and $D023 (a game sets them with a raster
 * interrupt), and each character one color of its own — or each frame a color map of its own.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { C64Cells } from '@/domain/model/paint/platform/commodore/c64-cells.model'
import { ScreenCodes } from '@/domain/model/paint/platform/commodore/c64-screen-codes.model'
import { ScreenSets } from '@/domain/model/paint/platform/commodore/c64-screen-set.model'
import { C64ScreensDecoder } from '@/domain/model/paint/platform/commodore/c64-screens-decoder.model'
import { Composite } from '@/domain/model/paint/sprite/composite.model'
import type { BandCodes } from '@/domain/model/paint/platform/commodore/c64-screen-codes.model'
import type { RowColors, ScreenBand, ScreenChar, ScreenSetup } from '@/domain/model/paint/platform/commodore/c64-screen-set.model'
import type { ScreenSetData } from '@/domain/model/paint/platform/commodore/c64-screens-decoder.model'
import type { LabeledBytes } from '@/domain/model/paint/format/export-wrapper.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** A screen set being encoded: its settings, its cells by frame, the current export and the codes of the frames. */
interface ScreenJob {
  readonly setup: ScreenSetup
  readonly columns: number
  readonly cells: readonly (readonly ScreenChar[])[]
  readonly previous: ScreenSetData | null
  readonly codes: number[][]
}

const CELL_WIDTH = 4
const CELL_HEIGHT = 8
const MULTICOLOR = 8
const NO_COLOR = -1
const HIGHEST_OWN = 7
const CODES = 256

/** Encodes a C64 screen set (see the module comment). */
export class C64Screens {
  /**
   * Encodes every frame: the info block (`<label>_info`, see {@link domain/model/paint/platform/commodore/c64-screen-set.model!ScreenSets.info}),
   * for each band its character set (`<label>_chars<b>`, 8 bytes a code from the band's first; a free code is zeros)
   * and — unless the colors are a map a frame — the color RAM value of each character (`<label>_colors<b>`, its own
   * color plus 8), the row colors (`<label>_rows`, 3 bytes a row), and for each frame its character codes row by row
   * (`<label>_map<f>`) and, with a map a frame, the color RAM value of every cell (`<label>_colormap<f>`), packed by
   * runs as a packed picture's tables are unless the map is raw. A pixel of the row's background is %00, of $D022
   * %01, of $D023 %10, any other %11: the cell's own color (0–7, one a cell; a see-through pixel is the background).
   * Characters without a %11 pixel are one character whatever their color.
   *
   * @param sprite - The sprite: 4×8 cells at a 2:1 pixel ratio, one screen a frame.
   * @param setup - The settings.
   * @param label - The label the blocks are named after.
   * @returns The blocks, in file order.
   * @throws {@link domain/model/shared/message.model!DomainError} When the canvas is not multicolor whole cells, the bands or rows do not cover the character rows, a cell has two own colors or one above 7, a pinned character does not fit, or a band needs more codes than it may have.
   */
  public static encode(sprite: Sprite, setup: ScreenSetup, label: string): LabeledBytes[] {
    if (sprite.pixelRatio.width !== 2 || sprite.width % CELL_WIDTH !== 0 || sprite.height % CELL_HEIGHT !== 0) throw new DomainError(msg('A screen set is multicolor whole 4×8 cells.'))
    const columns: number = sprite.width / CELL_WIDTH
    const charRows: number = sprite.height / CELL_HEIGHT
    const bands: readonly ScreenBand[] = setup.bands ?? [{ rows: charRows, first: 0, limit: CODES }]
    if (bands.reduce((sum: number, band: ScreenBand) => sum + band.rows, 0) !== charRows) throw new DomainError(msg('The bands have other than the {0} character rows of the canvas.', charRows))
    if (setup.rows.length !== charRows) throw new DomainError(msg('rows has the colors of {0} character rows; the canvas has {1}.', setup.rows.length, charRows))
    const cells: ScreenChar[][] = sprite.frames.map((_frame: unknown, frame: number) => C64Screens.cells(sprite, frame, setup.rows))
    const job: ScreenJob = { setup, columns, cells, previous: C64Screens.previous(setup, columns), codes: cells.map(() => []) }
    const blocks: LabeledBytes[] = []
    const counts: number[] = []
    let top = 0
    bands.forEach((band: ScreenBand, at: number) => {
      const assigned: BandCodes = C64Screens.band(job, band, { at, top })
      blocks.push(...C64Screens.charBlocks(assigned, setup.cellColors, `${label}_`, at))
      counts.push(assigned.slots.length)
      top += band.rows
    })
    blocks.push({ label: `${label}_rows`, bytes: Uint8Array.from(setup.rows.flatMap((colors: RowColors) => [...colors])) })
    job.codes.forEach((codes: readonly number[], frame: number) => blocks.push(...C64Screens.frameBlocks(job, codes, `${label}_`, frame)))
    return [{ label: `${label}_info`, bytes: ScreenSets.info(setup, cells.length, bands.map((band: ScreenBand, at: number) => ({ ...band, count: counts[at] ?? 0 }))) }, ...blocks]
  }

  private static band(job: ScreenJob, band: ScreenBand, where: { readonly at: number, readonly top: number }): BandCodes {
    const { columns, setup } = job
    const banded: ScreenChar[][] = job.cells.map((frameCells: readonly ScreenChar[]) => frameCells.slice(where.top * columns, (where.top + band.rows) * columns))
    const sorted: ScreenChar[] = banded.flat().sort((a: ScreenChar, b: ScreenChar) => C64Screens.compare(a, b))
    const chars = new Map<string, ScreenChar>(sorted.map((char: ScreenChar) => [ScreenSets.key(char, setup.cellColors), char]))
    const pinned: [string, number][] = setup.fixed.filter((fixed) => fixed.row >= where.top && fixed.row < where.top + band.rows).map((fixed) => {
      const char: ScreenChar | undefined = banded[fixed.frame]?.[(fixed.row - where.top) * columns + fixed.column]
      if (char === undefined || fixed.column >= columns) throw new DomainError(msg('The pinned cell {0},{1} of frame {2} is not on the canvas.', fixed.column, fixed.row, fixed.frame))
      return [ScreenSets.key(char, setup.cellColors), fixed.code]
    })
    const assigned: BandCodes = ScreenCodes.assign({ band, at: where.at, chars, pinned, previous: C64Screens.previousCodes(job, band, where.at) })
    banded.forEach((frameCells: readonly ScreenChar[], frame: number) => job.codes[frame]?.push(...frameCells.map((char: ScreenChar) => assigned.codes.get(ScreenSets.key(char, setup.cellColors)) ?? 0)))
    return assigned
  }

  private static charBlocks(assigned: BandCodes, cellColors: boolean, prefix: string, at: number): LabeledBytes[] {
    const chars: LabeledBytes = { label: `${prefix}chars${String(at)}`, bytes: Uint8Array.from(assigned.slots.flatMap((char: ScreenChar | null) => (char === null ? Array<number>(8).fill(0) : [...char.bitmap]))) }
    if (cellColors) return [chars]
    return [chars, { label: `${prefix}colors${String(at)}`, bytes: Uint8Array.from(assigned.slots.map((char: ScreenChar | null) => Math.max(0, char?.color ?? 0) | MULTICOLOR)) }]
  }

  private static frameBlocks(job: ScreenJob, codes: readonly number[], prefix: string, frame: number): LabeledBytes[] {
    const pack = (values: readonly number[]): Uint8Array => Uint8Array.from(job.setup.rawMap ? values : C64Cells.rle(values))
    const map: LabeledBytes = { label: `${prefix}map${String(frame)}`, bytes: pack(codes) }
    if (!job.setup.cellColors) return [map]
    return [map, { label: `${prefix}colormap${String(frame)}`, bytes: pack((job.cells[frame] ?? []).map((char: ScreenChar) => Math.max(0, char.color) | MULTICOLOR)) }]
  }

  private static previous(setup: ScreenSetup, columns: number): ScreenSetData | null {
    if (!setup.stable || setup.previous === null) return null
    try {
      return C64ScreensDecoder.read(setup.previous, columns)
    } catch (error: unknown) {
      if (error instanceof DomainError) return null
      throw error
    }
  }

  private static previousCodes(job: ScreenJob, band: ScreenBand, at: number): Map<string, number> {
    const old = job.previous?.bands[at]
    if (old?.first !== band.first) return new Map<string, number>()
    return new Map<string, number>(old.chars.map((char: ScreenChar, index: number) => [ScreenSets.key(char, job.setup.cellColors), band.first + index]))
  }

  private static cells(sprite: Sprite, frame: number, rows: readonly RowColors[]): ScreenChar[] {
    const pixels: Uint32Array = Composite.values(sprite, frame)
    const columns: number = sprite.width / CELL_WIDTH
    return Array.from({ length: columns * (sprite.height / CELL_HEIGHT) }, (_u: unknown, cell: number) => {
      const row: number = Math.floor(cell / columns)
      return C64Screens.cell(pixels, sprite.width, { x: (cell % columns) * CELL_WIDTH, y: row * CELL_HEIGHT, frame }, rows[row] ?? [0, 0, 0])
    })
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

  private static compare(a: ScreenChar, b: ScreenChar): number {
    const at: number = a.bitmap.findIndex((value: number, index: number) => value !== b.bitmap[index])
    return at < 0 ? a.color - b.color : (a.bitmap[at] ?? 0) - (b.bitmap[at] ?? 0)
  }
}
