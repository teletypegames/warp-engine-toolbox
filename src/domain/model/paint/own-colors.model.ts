/**
 * Editing a true-color sprite on its own colors: the colors it uses (and the palette the file keeps) become an indexed
 * palette, every pixel its exact entry, so nothing changes color; a save turns the indexes back into RGBA or grayscale.
 *
 * @module
 */
import { Palettes } from './palette.model'
import type { IndexedImage, RgbaImage } from './indexed-image.model'
import type { Palette, PaletteColor } from './palette.model'
import type { Sprite, SpriteCel, TrueColorSprite } from './sprite.model'

/** Indexes true-color sprites on their own colors and expands them back. */
export class OwnColors {
  /**
   * Indexes a sprite on its own colors: the transparent entry, the colors of the file's palette, then any other color
   * a pixel uses; a fully transparent pixel becomes index 0.
   *
   * @param source - The true-color sprite.
   * @returns The indexed sprite, or `null` when it uses more colors than a palette holds.
   */
  public static sprite(source: TrueColorSprite): Sprite | null {
    const used: Map<number, PaletteColor> = OwnColors.used(source)
    const kept: PaletteColor[] = source.palette.colors.filter((color: PaletteColor) => color.alpha > 0)
    const colors: PaletteColor[] = OwnColors.distinct(kept.length + used.size < Palettes.MAX_COLORS ? [...kept, ...used.values()] : [...used.values()])
    if (colors.length >= Palettes.MAX_COLORS) return null
    const palette: Palette = { colors: [Palettes.CLEAR, ...colors] }
    const index: Map<number, number> = new Map<number, number>(colors.map((color: PaletteColor, at: number) => [OwnColors.key(color), at + 1]))
    const cels: (SpriteCel<IndexedImage> | null)[][] = source.cels.map((row) => row.map((cel): SpriteCel<IndexedImage> | null => (cel?.kind === 'image' ? { kind: 'image', opacity: cel.opacity, image: OwnColors.indexed(cel.image, index) } : cel)))
    return { ...source, palette, cels, layers: source.layers.map((layer) => ({ ...layer })) }
  }

  /**
   * Turns indexes back into pixels of a true-color file: four bytes (RGBA) or two (gray, alpha) per pixel.
   *
   * @param image - The indexes.
   * @param palette - The sprite's palette; index 0 is transparent.
   * @param bytes - 4 for RGBA, 2 for grayscale.
   * @returns The pixels.
   */
  public static expand(image: IndexedImage, palette: Palette, bytes: 2 | 4): Uint8Array {
    const pixels: Uint8Array = new Uint8Array(image.width * image.height * bytes)
    image.pixels.forEach((value: number, pixel: number) => {
      const color: PaletteColor = value === 0 ? Palettes.CLEAR : Palettes.color(palette, value)
      pixels.set(bytes === 4 ? [color.red, color.green, color.blue, color.alpha] : [color.red, color.alpha], pixel * bytes)
    })
    return pixels
  }

  private static used(source: TrueColorSprite): Map<number, PaletteColor> {
    const used: Map<number, PaletteColor> = new Map<number, PaletteColor>()
    for (const row of source.cels) {
      for (const cel of row) {
        if (cel?.kind !== 'image') continue
        for (let pixel = 0; pixel < cel.image.pixels.byteLength; pixel += 4) {
          const color: PaletteColor = OwnColors.at(cel.image, pixel)
          if (color.alpha > 0) used.set(OwnColors.key(color), color)
        }
        if (used.size >= Palettes.MAX_COLORS) return used
      }
    }
    return used
  }

  private static distinct(colors: readonly PaletteColor[]): PaletteColor[] {
    return [...new Map<number, PaletteColor>(colors.map((color: PaletteColor) => [OwnColors.key(color), color])).values()]
  }

  private static indexed(image: RgbaImage, index: ReadonlyMap<number, number>): IndexedImage {
    const pixels: Uint8Array = new Uint8Array(image.width * image.height)
    for (let pixel = 0; pixel < pixels.byteLength; pixel++) {
      const color: PaletteColor = OwnColors.at(image, pixel * 4)
      pixels[pixel] = color.alpha === 0 ? 0 : index.get(OwnColors.key(color)) ?? 0
    }
    return { width: image.width, height: image.height, pixels }
  }

  private static at(image: RgbaImage, offset: number): PaletteColor {
    return { red: image.pixels[offset] ?? 0, green: image.pixels[offset + 1] ?? 0, blue: image.pixels[offset + 2] ?? 0, alpha: image.pixels[offset + 3] ?? 0 }
  }

  private static key(color: PaletteColor): number {
    return ((color.red << 24) | (color.green << 16) | (color.blue << 8) | color.alpha) >>> 0
  }
}
