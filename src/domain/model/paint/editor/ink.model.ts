/**
 * What a stroke puts down where a brush lands — the ink — and where else it lands: plain paint, a 4×4 Bayer dither
 * between two indexes, shading along a palette ramp; mirrored by the symmetry axes and repeated by the tiled mode; and
 * the L-corner rule of the pixel-perfect pencil.
 *
 * @module
 */
import type { PixelPoint } from '@/domain/model/paint/editor/pixel-tools.model'

/** The inks of the pencil and the shapes. */
export type InkKind = 'paint' | 'dither' | 'shading'

/** An ink and its colors. */
export interface Ink {
  /** Which ink. */
  readonly kind: InkKind
  /** The index painted (paint), the first of the two (dither). */
  readonly index: number
  /** The second index of the dither. */
  readonly other: number
  /** The dither's share of `index`, 0–16 sixteenths (8: a checkerboard). */
  readonly level: number
  /** The palette indexes of the shading ramp, in order. */
  readonly ramp: readonly number[]
  /** `true` steps the shading backwards along the ramp. */
  readonly back: boolean
}

/** Mirror axes and wrapping of a stroke. */
export interface StrokeRepeat {
  /** The canvas width. */
  readonly width: number
  /** The canvas height. */
  readonly height: number
  /** Mirror across the vertical axis (left ↔ right). */
  readonly mirrorX: boolean
  /** Mirror across the horizontal axis (top ↔ bottom). */
  readonly mirrorY: boolean
  /** Wrap around the left and right edges. */
  readonly tileX: boolean
  /** Wrap around the top and bottom edges. */
  readonly tileY: boolean
}

const BAYER: readonly number[] = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/** Applies inks and stroke repeats. */
export class Inks {
  /**
   * The index an ink puts on a pixel.
   *
   * @param ink - The ink.
   * @param at - The pixel.
   * @param current - The index there now.
   * @returns The new index (the current one when the ink leaves it).
   */
  public static index(ink: Ink, at: PixelPoint, current: number): number {
    if (ink.kind === 'dither') return (BAYER[(at.y & 3) * 4 + (at.x & 3)] ?? 0) < ink.level ? ink.index : ink.other
    if (ink.kind === 'paint') return ink.index
    const position: number = ink.ramp.indexOf(current)
    if (position < 0) return current
    return ink.ramp[Math.min(ink.ramp.length - 1, Math.max(0, position + (ink.back ? -1 : 1)))] ?? current
  }

  /**
   * Where a brush lands besides the point: its mirror images and, in tiled mode, the copies across the edges.
   *
   * @param point - The pixel under the pointer.
   * @param repeat - The axes and the wrapping.
   * @returns The points to stamp, the given one first.
   */
  public static points(point: PixelPoint, repeat: StrokeRepeat): PixelPoint[] {
    const wrapped: PixelPoint = { x: repeat.tileX ? Inks.wrap(point.x, repeat.width) : point.x, y: repeat.tileY ? Inks.wrap(point.y, repeat.height) : point.y }
    const mirrored: PixelPoint[] = [wrapped]
    if (repeat.mirrorX) mirrored.push(...mirrored.map((p: PixelPoint) => ({ x: repeat.width - 1 - p.x, y: p.y })))
    if (repeat.mirrorY) mirrored.push(...mirrored.map((p: PixelPoint) => ({ x: p.x, y: repeat.height - 1 - p.y })))
    const shiftsX: number[] = repeat.tileX ? [0, -repeat.width, repeat.width] : [0]
    const shiftsY: number[] = repeat.tileY ? [0, -repeat.height, repeat.height] : [0]
    return mirrored.flatMap((p: PixelPoint) => shiftsX.flatMap((dx: number) => shiftsY.map((dy: number) => ({ x: p.x + dx, y: p.y + dy }))))
  }

  /**
   * Tells whether the middle of three stroke pixels is an L corner the pixel-perfect pencil takes back: it touches
   * both others side by side, and they touch each other only diagonally.
   *
   * @param before - The pixel before it.
   * @param middle - The pixel.
   * @param after - The pixel after it.
   * @returns `true` for an L corner.
   */
  public static isCorner(before: PixelPoint, middle: PixelPoint, after: PixelPoint): boolean {
    const side = (a: PixelPoint, b: PixelPoint): boolean => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1
    return side(before, middle) && side(middle, after) && Math.abs(before.x - after.x) === 1 && Math.abs(before.y - after.y) === 1
  }

  private static wrap(value: number, size: number): number {
    return ((value % size) + size) % size
  }
}
