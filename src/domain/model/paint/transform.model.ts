/**
 * Moving and transforming selected pixels: lifting them off a cel (cut or copy), dropping them back, flipping,
 * rotating by 90°, and scaling up by nearest neighbour or Scale2x.
 *
 * @module
 */
import { IndexedImages } from './indexed-image.model'
import { Selections } from './selection.model'
import type { IndexedImage, PixelRect } from './indexed-image.model'
import type { PixelMask } from './selection.model'

/** Pixels lifted off a cel, floating at a position until they are dropped. */
export interface FloatingPixels {
  /** The pixels; 0 is transparent and leaves the cel below alone. */
  readonly image: IndexedImage
  /** The column of the left edge on the canvas. */
  readonly x: number
  /** The row of the top edge on the canvas. */
  readonly y: number
}

/** Lifts, drops and transforms pixels. */
export class Transforms {
  /**
   * Lifts the selected pixels of a cel.
   *
   * @param image - The cel; with `cut` the lifted pixels become transparent there.
   * @param mask - The selection.
   * @param cut - `true` to clear them on the cel.
   * @returns The floating pixels, or `null` when nothing is selected.
   */
  public static lift(image: IndexedImage, mask: PixelMask, cut: boolean): FloatingPixels | null {
    const bounds: PixelRect | null = Selections.bounds(mask)
    if (bounds === null) return null
    const floating: IndexedImage = IndexedImages.create(bounds.width, bounds.height)
    for (let y: number = bounds.y; y < bounds.y + bounds.height; y++) {
      for (let x: number = bounds.x; x < bounds.x + bounds.width; x++) {
        if (!Selections.has(mask, x, y)) continue
        IndexedImages.set(floating, x - bounds.x, y - bounds.y, IndexedImages.get(image, x, y))
        if (cut) IndexedImages.set(image, x, y, 0)
      }
    }
    return { image: floating, x: bounds.x, y: bounds.y }
  }

  /**
   * Drops floating pixels onto a cel; their transparent pixels leave the cel alone.
   *
   * @param image - The cel, changed.
   * @param floating - The pixels and where they are.
   * @returns The rectangle that changed, clipped to the cel.
   */
  public static drop(image: IndexedImage, floating: FloatingPixels): PixelRect {
    IndexedImages.blit(image, floating.image, { x: floating.x, y: floating.y, skipTransparent: true })
    return IndexedImages.clip(image, { x: floating.x, y: floating.y, width: floating.image.width, height: floating.image.height })
  }

  /**
   * Mirrors an image left to right.
   *
   * @param image - The image.
   * @returns The mirrored copy.
   */
  public static flipX(image: IndexedImage): IndexedImage {
    return Transforms.map(image.width, image.height, (x: number, y: number) => IndexedImages.get(image, image.width - 1 - x, y))
  }

  /**
   * Mirrors an image top to bottom.
   *
   * @param image - The image.
   * @returns The mirrored copy.
   */
  public static flipY(image: IndexedImage): IndexedImage {
    return Transforms.map(image.width, image.height, (x: number, y: number) => IndexedImages.get(image, x, image.height - 1 - y))
  }

  /**
   * Rotates an image 90° clockwise.
   *
   * @param image - The image.
   * @returns The rotated copy, its width and height swapped.
   */
  public static rotate(image: IndexedImage): IndexedImage {
    return Transforms.map(image.height, image.width, (x: number, y: number) => IndexedImages.get(image, y, image.height - 1 - x))
  }

  /**
   * Scales an image up by a whole factor, nearest neighbour.
   *
   * @param image - The image.
   * @param factor - 2, 3, 4…
   * @returns The bigger copy.
   */
  public static scale(image: IndexedImage, factor: number): IndexedImage {
    return Transforms.map(image.width * factor, image.height * factor, (x: number, y: number) => IndexedImages.get(image, Math.floor(x / factor), Math.floor(y / factor)))
  }

  /**
   * Doubles an image with Scale2x (EPX), which keeps pixel-art diagonals smooth.
   *
   * @param image - The image.
   * @returns The copy twice as wide and tall.
   */
  public static scale2x(image: IndexedImage): IndexedImage {
    return Transforms.map(image.width * 2, image.height * 2, (x: number, y: number) => {
      const at = (dx: number, dy: number): number => IndexedImages.get(image, Math.min(image.width - 1, Math.max(0, (x >> 1) + dx)), Math.min(image.height - 1, Math.max(0, (y >> 1) + dy)))
      const [side, other] = (x & 1) === 1 ? [at(1, 0), at(-1, 0)] : [at(-1, 0), at(1, 0)]
      const [edge, opposite] = (y & 1) === 1 ? [at(0, 1), at(0, -1)] : [at(0, -1), at(0, 1)]
      return side === edge && side !== opposite && edge !== other ? edge : at(0, 0)
    })
  }

  private static map(width: number, height: number, pick: (x: number, y: number) => number): IndexedImage {
    const image: IndexedImage = IndexedImages.create(width, height)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) image.pixels[y * width + x] = pick(x, y)
    }
    return image
  }
}
