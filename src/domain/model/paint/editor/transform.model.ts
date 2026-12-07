/**
 * Moving and transforming selected pixels: lifting them off a cel (cut or copy), dropping them back, flipping,
 * rotating by 90°, and scaling up by nearest neighbour or Scale2x.
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { Selections } from '@/domain/model/paint/editor/selection.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PixelMask } from '@/domain/model/paint/editor/selection.model'

/** Pixels lifted off a cel, floating at a position until they are dropped. */
export interface FloatingPixels {
  /** The pixels; 0 is transparent and leaves the cel below alone. */
  readonly image: PixelImage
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
  public static lift(image: PixelImage, mask: PixelMask, cut: boolean): FloatingPixels | null {
    const bounds: PixelRect | null = Selections.bounds(mask)
    if (bounds === null) return null
    const floating: PixelImage = PixelImages.create(bounds.width, bounds.height)
    for (let y: number = bounds.y; y < bounds.y + bounds.height; y++) {
      for (let x: number = bounds.x; x < bounds.x + bounds.width; x++) {
        if (!Selections.has(mask, x, y)) continue
        PixelImages.set(floating, x - bounds.x, y - bounds.y, PixelImages.get(image, x, y))
        if (cut) PixelImages.set(image, x, y, 0)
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
  public static drop(image: PixelImage, floating: FloatingPixels): PixelRect {
    PixelImages.blit(image, floating.image, { x: floating.x, y: floating.y, skipTransparent: true })
    return PixelImages.clip(image, { x: floating.x, y: floating.y, width: floating.image.width, height: floating.image.height })
  }

  /**
   * Mirrors an image left to right.
   *
   * @param image - The image.
   * @returns The mirrored copy.
   */
  public static flipX(image: PixelImage): PixelImage {
    return Transforms.map(image.width, image.height, (x: number, y: number) => PixelImages.get(image, image.width - 1 - x, y))
  }

  /**
   * Mirrors an image top to bottom.
   *
   * @param image - The image.
   * @returns The mirrored copy.
   */
  public static flipY(image: PixelImage): PixelImage {
    return Transforms.map(image.width, image.height, (x: number, y: number) => PixelImages.get(image, x, image.height - 1 - y))
  }

  /**
   * Rotates an image 90° clockwise.
   *
   * @param image - The image.
   * @returns The rotated copy, its width and height swapped.
   */
  public static rotate(image: PixelImage): PixelImage {
    return Transforms.map(image.height, image.width, (x: number, y: number) => PixelImages.get(image, y, image.height - 1 - x))
  }

  /**
   * Scales an image up by a whole factor, nearest neighbour.
   *
   * @param image - The image.
   * @param factor - 2, 3, 4…
   * @returns The bigger copy.
   */
  public static scale(image: PixelImage, factor: number): PixelImage {
    return Transforms.map(image.width * factor, image.height * factor, (x: number, y: number) => PixelImages.get(image, Math.floor(x / factor), Math.floor(y / factor)))
  }

  /**
   * Resizes an image to any size by the nearest pixel: each new pixel takes the old pixel under its middle, so pixel
   * art stays sharp (no new colors appear).
   *
   * @param image - The image.
   * @param width - The new width, at least 1.
   * @param height - The new height, at least 1.
   * @returns The resized copy.
   */
  public static resize(image: PixelImage, width: number, height: number): PixelImage {
    const [sx, sy] = [image.width / width, image.height / height]
    return Transforms.map(width, height, (x: number, y: number) => PixelImages.get(image, Math.min(image.width - 1, Math.floor((x + 0.5) * sx)), Math.min(image.height - 1, Math.floor((y + 0.5) * sy))))
  }

  /**
   * Doubles an image with Scale2x (EPX), which keeps pixel-art diagonals smooth.
   *
   * @param image - The image.
   * @returns The copy twice as wide and tall.
   */
  public static scale2x(image: PixelImage): PixelImage {
    return Transforms.map(image.width * 2, image.height * 2, (x: number, y: number) => {
      const at = (dx: number, dy: number): number => PixelImages.get(image, Math.min(image.width - 1, Math.max(0, (x >> 1) + dx)), Math.min(image.height - 1, Math.max(0, (y >> 1) + dy)))
      const [side, other] = (x & 1) === 1 ? [at(1, 0), at(-1, 0)] : [at(-1, 0), at(1, 0)]
      const [edge, opposite] = (y & 1) === 1 ? [at(0, 1), at(0, -1)] : [at(0, -1), at(0, 1)]
      return side === edge && side !== opposite && edge !== other ? edge : at(0, 0)
    })
  }

  private static map(width: number, height: number, pick: (x: number, y: number) => number): PixelImage {
    const image: PixelImage = PixelImages.create(width, height)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) image.pixels[y * width + x] = pick(x, y)
    }
    return image
  }
}
