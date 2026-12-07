/**
 * The pixel buffers of WarpEngine Paint: a pixel image (one value per pixel: a palette index in an indexed sprite, a
 * packed RGBA color in an RGB one; 0 is transparent in both) and a true-color image (RGBA bytes, as PNG files and
 * imports read), as plain data that crosses the webview boundary unchanged, and the operations on them.
 *
 * @module
 */
/** A rectangle of pixels. */
export interface PixelRect {
  /** The left column. */
  readonly x: number
  /** The top row. */
  readonly y: number
  /** The width in pixels. */
  readonly width: number
  /** The height in pixels. */
  readonly height: number
}

/**
 * An image of pixel values, row by row from the top: palette indexes in an indexed sprite, packed colors
 * (`0xRRGGBBAA`) in an RGB one; 0 is transparent.
 */
export interface PixelImage {
  /** The width in pixels. */
  readonly width: number
  /** The height in pixels. */
  readonly height: number
  /** The values, `width × height`. */
  readonly pixels: Uint32Array
}

/** A true-color image, row by row from the top, four bytes (red, green, blue, alpha) per pixel. */
export interface RgbaImage {
  /** The width in pixels. */
  readonly width: number
  /** The height in pixels. */
  readonly height: number
  /** The pixels, `width × height × 4` bytes. */
  readonly pixels: Uint8Array
}

/** The operations on an {@link PixelImage}; the ones that change pixels change the given image in place. */
export class PixelImages {
  /**
   * Creates an image filled with one index.
   *
   * @param width - The width in pixels.
   * @param height - The height in pixels.
   * @param index - The fill, the transparent index 0 by default.
   * @returns The image.
   */
  public static create(width: number, height: number, index: number = 0): PixelImage {
    return { width, height, pixels: new Uint32Array(width * height).fill(index) }
  }

  /**
   * Tells whether a pixel is inside the image.
   *
   * @param image - The image.
   * @param x - The column.
   * @param y - The row.
   * @returns `true` when it is.
   */
  public static inside(image: PixelImage, x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < image.width && y < image.height
  }

  /**
   * Reads a pixel.
   *
   * @param image - The image.
   * @param x - The column.
   * @param y - The row.
   * @returns The index, or 0 (transparent) outside the image.
   */
  public static get(image: PixelImage, x: number, y: number): number {
    return PixelImages.inside(image, x, y) ? image.pixels[y * image.width + x] ?? 0 : 0
  }

  /**
   * Writes a pixel; outside the image nothing happens.
   *
   * @param image - The image.
   * @param x - The column.
   * @param y - The row.
   * @param index - The palette index.
   */
  public static set(image: PixelImage, x: number, y: number, index: number): void {
    if (PixelImages.inside(image, x, y)) image.pixels[y * image.width + x] = index
  }

  /**
   * Fills a rectangle, clipped to the image.
   *
   * @param image - The image.
   * @param rect - The rectangle.
   * @param index - The palette index.
   */
  public static fillRect(image: PixelImage, rect: PixelRect, index: number): void {
    const clipped: PixelRect = PixelImages.clip(image, rect)
    for (let y: number = clipped.y; y < clipped.y + clipped.height; y++) {
      const start: number = y * image.width + clipped.x
      image.pixels.fill(index, start, start + clipped.width)
    }
  }

  /**
   * Copies a rectangle into a new image; the part outside the source is transparent.
   *
   * @param image - The source.
   * @param rect - The rectangle.
   * @returns The copy, of the rectangle's size.
   */
  public static copy(image: PixelImage, rect: PixelRect): PixelImage {
    const part: PixelImage = PixelImages.create(rect.width, rect.height)
    PixelImages.blit(part, image, { x: -rect.x, y: -rect.y, skipTransparent: false })
    return part
  }

  /**
   * Draws one image onto another, clipped to the target.
   *
   * @param target - The image drawn on.
   * @param source - The image drawn.
   * @param at - Where the source's top left lands, and whether its transparent pixels (index 0) are skipped.
   */
  public static blit(target: PixelImage, source: PixelImage, at: BlitPosition): void {
    for (let y = 0; y < source.height; y++) {
      for (let x = 0; x < source.width; x++) {
        const index: number = source.pixels[y * source.width + x] ?? 0
        if (index !== 0 || !at.skipTransparent) PixelImages.set(target, at.x + x, at.y + y, index)
      }
    }
  }

  /**
   * Copies an image.
   *
   * @param image - The image.
   * @returns An independent copy.
   */
  public static clone(image: PixelImage): PixelImage {
    return { width: image.width, height: image.height, pixels: image.pixels.slice() }
  }

  /**
   * Clips a rectangle to the image.
   *
   * @param image - The image.
   * @param rect - The rectangle.
   * @returns The part of the rectangle inside the image (zero-sized when none is).
   */
  public static clip(image: PixelImage, rect: PixelRect): PixelRect {
    const x: number = Math.max(0, rect.x)
    const y: number = Math.max(0, rect.y)
    const right: number = Math.min(image.width, rect.x + rect.width)
    const bottom: number = Math.min(image.height, rect.y + rect.height)
    return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) }
  }
}

/** Where {@link PixelImages.blit} draws, and how. */
export interface BlitPosition {
  /** The column of the source's left edge on the target. */
  readonly x: number
  /** The row of the source's top edge on the target. */
  readonly y: number
  /** `true` to leave the target alone where the source is transparent (index 0). */
  readonly skipTransparent: boolean
}
