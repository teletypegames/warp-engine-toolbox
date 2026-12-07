/**
 * The packed C64 cell encoders of WarpEngine Paint, for pictures and figures a game draws cell by cell: a picture as a
 * dictionary of its distinct cells with run-length packed tables, and a figure as cells with their own colors and
 * see-through pixels. Hires cells are 8×8 (two colors), multicolor cells 4×8 (a 2:1 pixel ratio). In a cell the
 * colors take their slots by how many pixels use them (ties: the first one met), the color of slot 1 in the high
 * nibble.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { CellChecks } from '@/domain/model/paint/sprite/cell-check.model'
import { Composite } from '@/domain/model/paint/sprite/composite.model'
import type { C64Colors } from '@/domain/model/paint/format/shared-colors.model'
import type { PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** The pixels of a frame as palette indexes, with the cell size of the sprite's mode. */
interface CellGrid {
  readonly pixels: Uint32Array
  readonly width: number
  readonly cellWidth: number
  readonly columns: number
  readonly rows: number
  readonly multicolor: boolean
}

/** What one cell is encoded from: where it is, its colors by slot, the bit code of a palette index, the color of an empty slot. */
interface CellJob {
  readonly grid: CellGrid
  readonly rect: PixelRect
  readonly slots: readonly number[]
  readonly code: (index: number) => number
  readonly fallback: number
}

/** One encoded cell: the bitmap bytes, the color nibbles (slot 1 high, slot 2 low) and the third color. */
interface EncodedCell {
  readonly bitmap: number[]
  readonly pair: number
  readonly third: number
}

/** Encodes C64 pictures and figures cell by cell (see the module comment for the byte layouts). */
export class C64Cells {
  /**
   * Encodes the first frame as a packed picture: the number of distinct cells (0 for 256), their 8 bitmap bytes each
   * in ascending order, then one run-length packed stream ({@link C64Cells.rle}) of every cell's dictionary index,
   * its color pair and — multicolor — its color RAM value, cell by cell, row by row. A see-through pixel is the
   * background; multicolor bit pairs: %00 background, %01 high nibble, %10 low nibble, %11 color RAM; hires: a set
   * bit is the high nibble.
   *
   * @param sprite - The sprite (any multiple of the cell size).
   * @param colors - The shared colors (the background).
   * @returns The bytes.
   * @throws {@link domain/model/shared/message.model!DomainError} When a cell has too many colors, or there are more than 256 distinct cells.
   */
  public static packed(sprite: Sprite, colors: C64Colors): Uint8Array {
    const background: number = colors.background + 1
    const grid: CellGrid = C64Cells.grid(sprite, (index: number) => (index === 0 ? background : index))
    const cells: EncodedCell[] = C64Cells.rects(grid).map((rect: PixelRect) => C64Cells.opaque(grid, rect, background))
    const keys: string[] = cells.map((cell: EncodedCell) => cell.bitmap.join(','))
    const distinct: string[] = [...new Set(keys)].sort((a: string, b: string) => C64Cells.compare(a, b))
    if (distinct.length > 256) throw new DomainError(msg('The picture has {0} distinct cells; a packed picture holds 256.', distinct.length))
    const tables: number[] = [...keys.map((key: string) => distinct.indexOf(key)), ...cells.map((cell: EncodedCell) => cell.pair), ...(grid.multicolor ? cells.map((cell: EncodedCell) => cell.third) : [])]
    return Uint8Array.from([distinct.length & 0xff, ...distinct.flatMap((key: string) => key.split(',').map(Number)), ...C64Cells.rle(tables)])
  }

  /**
   * Encodes the first frame as a figure: its width and height in cells, then cell by cell, row by row, `0` for an
   * empty cell, else multicolor `1`, 8 bitmap bytes (%00 see-through), the color pair and the color RAM value; hires
   * `1`, 8 bitmap bytes and the color pair for a cell without see-through pixels, or `2`, 8 mask bytes (a set bit is
   * drawn), 8 bitmap bytes and the color pair.
   *
   * @param sprite - The sprite (any multiple of the cell size); palette index 0 is see-through.
   * @returns The bytes.
   * @throws {@link domain/model/shared/message.model!DomainError} When a cell has more colors than the mode allows.
   */
  public static figure(sprite: Sprite): Uint8Array {
    const grid: CellGrid = C64Cells.grid(sprite, (index: number) => index)
    const out: number[] = [grid.columns, grid.rows]
    for (const rect of C64Cells.rects(grid)) out.push(...C64Cells.figureCell(grid, rect))
    return Uint8Array.from(out)
  }

  /**
   * Packs bytes by runs: a byte below `$80` is followed by that many plus one literal bytes, a byte `b` of `$80` or
   * more by one byte repeated `b - $7D` times (3–130).
   *
   * @param data - The bytes.
   * @returns The packed bytes.
   */
  public static rle(data: readonly number[]): number[] {
    const out: number[] = []
    const literal: number[] = []
    const flush = (): void => {
      while (literal.length > 0) {
        const chunk: number[] = literal.splice(0, 128)
        out.push(chunk.length - 1, ...chunk)
      }
    }
    for (let at = 0; at < data.length;) {
      let end: number = at
      while (end < data.length && data[end] === data[at] && end - at < 130) end++
      if (end - at >= 3) {
        flush()
        out.push(0x7d + end - at, data[at] ?? 0)
        at = end
      } else literal.push(data[at++] ?? 0)
    }
    flush()
    return out
  }

  private static grid(sprite: Sprite, map: (index: number) => number): CellGrid {
    const multicolor: boolean = sprite.pixelRatio.width === 2
    const cellWidth: number = multicolor ? 4 : 8
    if (sprite.width % cellWidth !== 0 || sprite.height % 8 !== 0) throw new DomainError(msg('The canvas is not a whole number of {0}×8 cells.', cellWidth))
    const pixels: Uint32Array = Composite.values(sprite, 0).map(map)
    return { pixels, width: sprite.width, cellWidth, columns: sprite.width / cellWidth, rows: sprite.height / 8, multicolor }
  }

  private static rects(grid: CellGrid): PixelRect[] {
    return Array.from({ length: grid.columns * grid.rows }, (_unused: unknown, cell: number) => ({ x: (cell % grid.columns) * grid.cellWidth, y: Math.floor(cell / grid.columns) * 8, width: grid.cellWidth, height: 8 }))
  }

  private static slots(grid: CellGrid, rect: PixelRect, shared: readonly number[]): number[] {
    const counts: [number, number][] = [...CellChecks.colors(grid.pixels, grid.width, rect, shared).entries()]
    const slots: number[] = counts.sort((a: [number, number], b: [number, number]) => b[1] - a[1]).map(([index]: [number, number]) => index)
    if (slots.length > (grid.multicolor ? 3 : 2)) throw new DomainError(msg('The cell at {0},{1} has more colors than the mode allows.', rect.x, rect.y))
    return slots
  }

  private static opaque(grid: CellGrid, rect: PixelRect, background: number): EncodedCell {
    const slots: number[] = C64Cells.slots(grid, rect, grid.multicolor ? [background] : [])
    const code = (index: number): number => (grid.multicolor ? slots.indexOf(index) + 1 : slots.indexOf(index) === 0 ? 1 : 0)
    const fallback: number = grid.multicolor ? background : slots[0] ?? background
    return C64Cells.encode({ grid, rect, slots, code, fallback })
  }

  private static figureCell(grid: CellGrid, rect: PixelRect): number[] {
    const slots: number[] = C64Cells.slots(grid, rect, [0])
    if (slots.length === 0) return [0]
    if (grid.multicolor) {
      const cell: EncodedCell = C64Cells.encode({ grid, rect, slots, code: (index: number) => slots.indexOf(index) + 1, fallback: 1 })
      return [1, ...cell.bitmap, cell.pair, cell.third]
    }
    const cell: EncodedCell = C64Cells.encode({ grid, rect, slots, code: (index: number) => (slots.indexOf(index) === 0 ? 1 : 0), fallback: slots[0] ?? 1 })
    const mask: number[] = C64Cells.encode({ grid, rect, slots, code: (index: number) => (index === 0 ? 0 : 1), fallback: 1 }).bitmap
    return mask.every((row: number) => row === 0xff) ? [1, ...cell.bitmap, cell.pair] : [2, ...mask, ...cell.bitmap, cell.pair]
  }

  private static encode(job: CellJob): EncodedCell {
    const { grid, rect, slots, code, fallback } = job
    const bits: number = grid.multicolor ? 2 : 1
    const bitmap: number[] = Array.from({ length: 8 }, (_unused: unknown, row: number) => {
      let byte = 0
      for (let x = 0; x < rect.width; x++) byte = (byte << bits) | Math.max(0, code(grid.pixels[(rect.y + row) * grid.width + rect.x + x] ?? 0))
      return byte
    })
    const hardware = (index: number | undefined): number => Math.max(0, (index ?? fallback) - 1)
    return { bitmap, pair: (hardware(slots[0]) << 4) | hardware(slots[1]), third: grid.multicolor ? hardware(slots[2]) : 0 }
  }

  private static compare(a: string, b: string): number {
    const [left, right] = [a.split(',').map(Number), b.split(',').map(Number)]
    const at: number = left.findIndex((value: number, index: number) => value !== right[index])
    return at < 0 ? 0 : (left[at] ?? 0) - (right[at] ?? 0)
  }
}
