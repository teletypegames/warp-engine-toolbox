/**
 * The drawing algorithms of WarpEngine Paint on an indexed image: a Bresenham line, a brush stamp, a 4-way scanline
 * flood fill and the replacement of one index everywhere. Each changes the image in place and returns the rectangle it
 * touched, so the caller can turn the change into a {@link domain/model/paint/sprite/sprite-edit.model!PixelPatch}.
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'

/** A pixel position. */
export interface PixelPoint {
  /** The column. */
  readonly x: number
  /** The row. */
  readonly y: number
}

/** The shape of a brush. */
export type BrushShape = 'square' | 'circle'

/** A brush: its size in pixels (1–16) and shape. */
export interface Brush {
  /** The width and height in pixels. */
  readonly size: number
  /** Square or round. */
  readonly shape: BrushShape
}

/** The drawing algorithms. */
export class PixelTools {
  /** The largest brush. */
  public static readonly MAX_BRUSH: number = 16

  /**
   * The pixels of a straight line, both ends included (Bresenham).
   *
   * @param from - The start.
   * @param to - The end.
   * @returns The points in drawing order.
   */
  public static line(from: PixelPoint, to: PixelPoint): PixelPoint[] {
    const points: PixelPoint[] = []
    const dx: number = Math.abs(to.x - from.x)
    const dy: number = -Math.abs(to.y - from.y)
    const step: PixelPoint = { x: from.x < to.x ? 1 : -1, y: from.y < to.y ? 1 : -1 }
    let { x, y } = from
    let error: number = dx + dy
    for (;;) {
      points.push({ x, y })
      if (x === to.x && y === to.y) return points
      const twice: number = 2 * error
      if (twice >= dy) [error, x] = [error + dy, x + step.x]
      if (twice <= dx) [error, y] = [error + dx, y + step.y]
    }
  }

  /**
   * Stamps a brush centred on a point.
   *
   * @param image - The image, changed.
   * @param at - The brush's centre.
   * @param brush - The brush.
   * @param index - The palette index painted.
   * @returns The brush's rectangle, clipped to the image.
   */
  public static stamp(image: PixelImage, at: PixelPoint, brush: Brush, index: number): PixelRect {
    const size: number = Math.min(Math.max(1, Math.round(brush.size)), PixelTools.MAX_BRUSH)
    const start: PixelPoint = { x: at.x - Math.floor((size - 1) / 2), y: at.y - Math.floor((size - 1) / 2) }
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        if (brush.shape === 'square' || PixelTools.inCircle(column, row, size)) PixelImages.set(image, start.x + column, start.y + row, index)
      }
    }
    return PixelImages.clip(image, { x: start.x, y: start.y, width: size, height: size })
  }

  /**
   * Stamps a brush whose every pixel gets the index a function gives it (an ink).
   *
   * @param image - The image, changed.
   * @param at - The brush's centre.
   * @param brush - The brush.
   * @param pick - The index for a pixel, from its position and its current index.
   * @returns The brush's rectangle, clipped to the image.
   */
  public static stampWith(image: PixelImage, at: PixelPoint, brush: Brush, pick: (point: PixelPoint, current: number) => number): PixelRect {
    const size: number = Math.min(Math.max(1, Math.round(brush.size)), PixelTools.MAX_BRUSH)
    const start: PixelPoint = { x: at.x - Math.floor((size - 1) / 2), y: at.y - Math.floor((size - 1) / 2) }
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        const point: PixelPoint = { x: start.x + column, y: start.y + row }
        if (PixelImages.inside(image, point.x, point.y) && (brush.shape === 'square' || PixelTools.inCircle(column, row, size))) {
          PixelImages.set(image, point.x, point.y, pick(point, PixelImages.get(image, point.x, point.y)))
        }
      }
    }
    return PixelImages.clip(image, { x: start.x, y: start.y, width: size, height: size })
  }

  /**
   * Fills the 4-connected area of one index with another, starting from a pixel.
   *
   * @param image - The image, changed.
   * @param at - The pixel the fill starts from.
   * @param index - The palette index painted.
   * @returns The rectangle that changed, or `null` when nothing did.
   */
  public static floodFill(image: PixelImage, at: PixelPoint, index: number): PixelRect | null {
    const target: number = PixelImages.get(image, at.x, at.y)
    if (target === index || !PixelImages.inside(image, at.x, at.y)) return null
    let bounds: PixelRect | null = null
    const stack: PixelPoint[] = [at]
    for (let point: PixelPoint | undefined = stack.pop(); point !== undefined; point = stack.pop()) {
      if (!PixelImages.inside(image, point.x, point.y) || PixelImages.get(image, point.x, point.y) !== target) continue
      const span: PixelRect = PixelTools.fillSpan(image, point, { target, index })
      bounds = PixelTools.union(bounds, span)
      PixelTools.queueNeighbours(stack, span)
    }
    return bounds
  }

  /**
   * Replaces one index with another in the whole image.
   *
   * @param image - The image, changed.
   * @param from - The index replaced.
   * @param to - The index painted.
   * @returns The rectangle that changed, or `null` when nothing did.
   */
  public static replace(image: PixelImage, from: number, to: number): PixelRect | null {
    let bounds: PixelRect | null = null
    image.pixels.forEach((index: number, at: number) => {
      if (index !== from || from === to) return
      image.pixels[at] = to
      bounds = PixelTools.union(bounds, { x: at % image.width, y: Math.floor(at / image.width), width: 1, height: 1 })
    })
    return bounds
  }

  /**
   * The smallest rectangle around two.
   *
   * @param a - One rectangle, or `null`.
   * @param b - The other, or `null`.
   * @returns Their union; the other one when one is `null`.
   */
  public static union(a: PixelRect | null, b: PixelRect | null): PixelRect | null {
    if (a === null || a.width === 0 || a.height === 0) return b
    if (b === null || b.width === 0 || b.height === 0) return a
    const x: number = Math.min(a.x, b.x)
    const y: number = Math.min(a.y, b.y)
    return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y }
  }

  private static inCircle(column: number, row: number, size: number): boolean {
    const radius: number = size / 2
    return (column + 0.5 - radius) ** 2 + (row + 0.5 - radius) ** 2 <= radius ** 2
  }

  private static fillSpan(image: PixelImage, at: PixelPoint, colors: { readonly target: number, readonly index: number }): PixelRect {
    let left: number = at.x
    let right: number = at.x
    while (left > 0 && PixelImages.get(image, left - 1, at.y) === colors.target) left--
    while (right < image.width - 1 && PixelImages.get(image, right + 1, at.y) === colors.target) right++
    PixelImages.fillRect(image, { x: left, y: at.y, width: right - left + 1, height: 1 }, colors.index)
    return { x: left, y: at.y, width: right - left + 1, height: 1 }
  }

  private static queueNeighbours(stack: PixelPoint[], span: PixelRect): void {
    for (let x: number = span.x; x < span.x + span.width; x++) stack.push({ x, y: span.y - 1 }, { x, y: span.y + 1 })
  }
}
