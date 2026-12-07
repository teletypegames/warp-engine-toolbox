/**
 * The selection of WarpEngine Paint: a mask of the canvas made by the rectangle, the lasso, the magic wand or Mask by
 * Color, added to or taken from the one there is.
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { ShapeTools } from '@/domain/model/paint/editor/shape-tools.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PixelPoint } from '@/domain/model/paint/editor/pixel-tools.model'

/** Which pixels are selected: one byte per pixel, 1 for selected. */
export interface PixelMask {
  /** The canvas width. */
  readonly width: number
  /** The canvas height. */
  readonly height: number
  /** The bits, row by row. */
  readonly bits: Uint8Array
}

/** How a new selection meets the one there is. */
export type SelectionMode = 'replace' | 'add' | 'subtract'

/** Makes and combines selections. */
export class Selections {
  /**
   * A mask of a rectangle between two corners.
   *
   * @param size - The canvas size.
   * @param a - One corner.
   * @param b - The opposite corner.
   * @returns The mask.
   */
  public static rectangle(size: PixelRect, a: PixelPoint, b: PixelPoint): PixelMask {
    return Selections.from(size, ShapeTools.rectangle(a, b, true))
  }

  /**
   * A mask of a freehand outline (the lasso, the polygonal lasso).
   *
   * @param size - The canvas size.
   * @param corners - The outline.
   * @returns The mask: the outline and its inside.
   */
  public static polygon(size: PixelRect, corners: readonly PixelPoint[]): PixelMask {
    return Selections.from(size, ShapeTools.polygon(corners, true))
  }

  /**
   * A mask of the pixels of one index: the 4-connected area around a pixel (the magic wand), or all of them.
   *
   * @param image - The cel.
   * @param at - The pixel picked.
   * @param global - `true` for every pixel of that index (Mask by Color).
   * @returns The mask.
   */
  public static wand(image: PixelImage, at: PixelPoint, global: boolean): PixelMask {
    const target: number = PixelImages.get(image, at.x, at.y)
    if (global) return { width: image.width, height: image.height, bits: Uint8Array.from(image.pixels, (index: number) => (index === target ? 1 : 0)) }
    const bits: Uint8Array = new Uint8Array(image.width * image.height)
    const stack: PixelPoint[] = [at]
    for (let point: PixelPoint | undefined = stack.pop(); point !== undefined; point = stack.pop()) {
      const offset: number = point.y * image.width + point.x
      if (!PixelImages.inside(image, point.x, point.y) || bits[offset] === 1 || PixelImages.get(image, point.x, point.y) !== target) continue
      bits[offset] = 1
      stack.push({ x: point.x + 1, y: point.y }, { x: point.x - 1, y: point.y }, { x: point.x, y: point.y + 1 }, { x: point.x, y: point.y - 1 })
    }
    return { width: image.width, height: image.height, bits }
  }

  /**
   * Combines a new selection with the one there is.
   *
   * @param current - The selection there is, or `null`.
   * @param next - The new one.
   * @param mode - Replace it, add to it or take from it.
   * @returns The combined selection, or `null` when nothing is selected.
   */
  public static combine(current: PixelMask | null, next: PixelMask, mode: SelectionMode): PixelMask | null {
    const bits: Uint8Array = mode === 'replace' || current === null
      ? (mode === 'subtract' ? new Uint8Array(next.bits.length) : next.bits.slice())
      : current.bits.map((bit: number, at: number) => (mode === 'add' ? bit | (next.bits[at] ?? 0) : bit & ((next.bits[at] ?? 0) ^ 1)))
    const mask: PixelMask = { width: next.width, height: next.height, bits }
    return Selections.bounds(mask) === null ? null : mask
  }

  /**
   * Tells whether a pixel is selected; with no selection every pixel is.
   *
   * @param mask - The selection, or `null`.
   * @param x - The column.
   * @param y - The row.
   * @returns `true` when it is.
   */
  public static has(mask: PixelMask | null, x: number, y: number): boolean {
    return mask === null || mask.bits[y * mask.width + x] === 1
  }

  /**
   * The smallest rectangle around the selected pixels.
   *
   * @param mask - The selection.
   * @returns The rectangle, or `null` when nothing is selected.
   */
  public static bounds(mask: PixelMask): PixelRect | null {
    let [left, top, right, bottom] = [mask.width, mask.height, -1, -1]
    mask.bits.forEach((bit: number, at: number) => {
      if (bit === 0) return
      const [x, y] = [at % mask.width, Math.floor(at / mask.width)]
      ;[left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)]
    })
    return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
  }

  private static from(size: PixelRect, points: readonly PixelPoint[]): PixelMask {
    const bits: Uint8Array = new Uint8Array(size.width * size.height)
    for (const point of points) {
      if (point.x >= 0 && point.y >= 0 && point.x < size.width && point.y < size.height) bits[point.y * size.width + point.x] = 1
    }
    return { width: size.width, height: size.height, bits }
  }
}
