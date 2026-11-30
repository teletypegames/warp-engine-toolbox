/**
 * Converting true-color pixels to a palette: every pixel to the nearest palette entry by color difference (ΔE in the
 * Lab space), a mostly transparent pixel to the transparent index 0.
 *
 * @module
 */
import type { IndexedImage, RgbaImage } from './indexed-image.model'
import type { Palette, PaletteColor } from './palette.model'
import type { Sprite, SpriteCel, TrueColorSprite } from './sprite.model'

/** A sprite converted to a palette. */
export interface ConvertedSprite {
  /** The indexed sprite. */
  readonly sprite: Sprite
  /** How many opaque pixels had no exact match in the palette and changed color. */
  readonly changedPixels: number
}

/** An image converted to a palette. */
export interface ConvertedImage {
  /** The indexes. */
  readonly image: IndexedImage
  /** How many opaque pixels changed color. */
  readonly changedPixels: number
}

type Lab = readonly [number, number, number]

/** Converts true-color sprites and images to a palette. */
export class ColorConversion {
  /** Pixels with an alpha below this become transparent (index 0). */
  public static readonly ALPHA_THRESHOLD: number = 128

  /**
   * Converts a sprite; layers, frames, links, tags and properties stay as they are.
   *
   * @param source - The true-color sprite.
   * @param palette - The palette to convert to; its entry 0 is the transparent one.
   * @returns The indexed sprite and how many pixels changed color.
   */
  public static sprite(source: TrueColorSprite, palette: Palette): ConvertedSprite {
    const lookup: Map<number, number> = new Map<number, number>()
    let changedPixels = 0
    const cels: (SpriteCel<IndexedImage> | null)[][] = source.cels.map((row) => row.map((cel): SpriteCel<IndexedImage> | null => {
      if (cel?.kind !== 'image') return cel
      const converted: ConvertedImage = ColorConversion.image(cel.image, palette, lookup)
      changedPixels += converted.changedPixels
      return { kind: 'image', opacity: cel.opacity, image: converted.image }
    }))
    return { sprite: { ...source, palette, cels, layers: source.layers.map((layer) => ({ ...layer })) }, changedPixels }
  }

  /**
   * Converts an image.
   *
   * @param source - The RGBA pixels.
   * @param palette - The palette to convert to.
   * @param lookup - A cache of colors already matched (`0xRRGGBB` → index), shared across the images of one sprite.
   * @returns The indexes and how many pixels changed color.
   */
  public static image(source: RgbaImage, palette: Palette, lookup: Map<number, number> = new Map<number, number>()): ConvertedImage {
    const labs: (Lab | null)[] = palette.colors.map((color: PaletteColor, index: number) => (index === 0 || color.alpha < ColorConversion.ALPHA_THRESHOLD ? null : ColorConversion.lab(color)))
    const pixels: Uint8Array = new Uint8Array(source.width * source.height)
    let changedPixels = 0
    for (let pixel = 0; pixel < pixels.byteLength; pixel++) {
      const key: number | null = ColorConversion.key(source.pixels.subarray(pixel * 4, pixel * 4 + 4))
      if (key === null) continue
      const index: number = lookup.get(key) ?? ColorConversion.match(key, labs, lookup)
      pixels[pixel] = index
      if (!ColorConversion.exact(key, palette.colors[index])) changedPixels++
    }
    return { image: { width: source.width, height: source.height, pixels }, changedPixels }
  }

  private static key(rgba: Uint8Array): number | null {
    const [red = 0, green = 0, blue = 0, alpha = 0] = rgba
    return alpha < ColorConversion.ALPHA_THRESHOLD ? null : (red << 16) | (green << 8) | blue
  }

  private static match(key: number, labs: readonly (Lab | null)[], lookup: Map<number, number>): number {
    const target: Lab = ColorConversion.lab({ red: key >> 16, green: (key >> 8) & 0xff, blue: key & 0xff, alpha: 255 })
    let best = 0
    let bestDistance: number = Number.POSITIVE_INFINITY
    labs.forEach((lab: Lab | null, index: number) => {
      if (lab === null) return
      const distance: number = (lab[0] - target[0]) ** 2 + (lab[1] - target[1]) ** 2 + (lab[2] - target[2]) ** 2
      if (distance < bestDistance) [best, bestDistance] = [index, distance]
    })
    lookup.set(key, best)
    return best
  }

  private static exact(key: number, color: PaletteColor | undefined): boolean {
    return color !== undefined && ((color.red << 16) | (color.green << 8) | color.blue) === key
  }

  private static lab(color: PaletteColor): Lab {
    const [r, g, b] = [color.red, color.green, color.blue].map((value: number) => ColorConversion.linear(value / 255)) as [number, number, number]
    const x: number = ColorConversion.pivot((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047)
    const y: number = ColorConversion.pivot(r * 0.2126 + g * 0.7152 + b * 0.0722)
    const z: number = ColorConversion.pivot((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883)
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
  }

  private static linear(value: number): number {
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }

  private static pivot(value: number): number {
    return value > 216 / 24389 ? Math.cbrt(value) : (24389 / 27 * value + 16) / 116
  }
}
