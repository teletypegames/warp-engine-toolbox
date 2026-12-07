/**
 * The color limit of the cells of a cell-based mode (C64 bitmaps, multicolor character sets): the cells that use more
 * colors than the hardware allows, for the editor's red frames and the export's refusal.
 *
 * @module
 */
import type { PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'

/** A cell rule. */
export interface CellRule {
  /** The cell width. */
  readonly width: number
  /** The cell height. */
  readonly height: number
  /** The most colors in one cell, the shared ones included. */
  readonly max: number
  /** The palette indexes every cell may use besides its own (the shared background and the like). */
  readonly shared: readonly number[]
  /** The shared background's index (what the eraser paints on a background layer), or `null`. */
  readonly background: number | null
}

/** A palette entry every sprite or cell of the project shares, as the palette panel marks it. */
export interface SharedSlot {
  /** The palette index. */
  readonly index: number
  /** Its register, and in a multicolor sprite its bit pair (`$D025 · 01`). */
  readonly label: string
}

/** Checks cells. */
export class CellChecks {
  /**
   * The cells over the limit.
   *
   * @param indexes - The frame's palette indexes, `width × height`.
   * @param size - The canvas size.
   * @param rule - The cell rule; index 0 (transparent) counts as a shared color when there are shared ones, else as a color of the cell.
   * @returns The rectangles of the cells with too many colors.
   */
  public static over(indexes: Uint32Array, size: { readonly width: number, readonly height: number }, rule: CellRule): PixelRect[] {
    const own: number = rule.max - rule.shared.length
    const over: PixelRect[] = []
    for (let top = 0; top < size.height; top += rule.height) {
      for (let left = 0; left < size.width; left += rule.width) {
        const cell: PixelRect = { x: left, y: top, width: Math.min(rule.width, size.width - left), height: Math.min(rule.height, size.height - top) }
        if (CellChecks.colors(indexes, size.width, cell, rule.shared).size > own) over.push(cell)
      }
    }
    return over
  }

  /**
   * The colors a cell uses besides the shared ones (and besides the transparent index when there are shared ones).
   *
   * @param indexes - The frame's palette indexes.
   * @param width - The canvas width.
   * @param cell - The cell.
   * @param shared - The shared indexes.
   * @returns The cell's own indexes and how many pixels each has.
   */
  public static colors(indexes: Uint32Array, width: number, cell: PixelRect, shared: readonly number[]): Map<number, number> {
    const counts: Map<number, number> = new Map<number, number>()
    for (let y: number = cell.y; y < cell.y + cell.height; y++) {
      for (let x: number = cell.x; x < cell.x + cell.width; x++) {
        const index: number = indexes[y * width + x] ?? 0
        if ((index !== 0 || shared.length === 0) && !shared.includes(index)) counts.set(index, (counts.get(index) ?? 0) + 1)
      }
    }
    return counts
  }
}
