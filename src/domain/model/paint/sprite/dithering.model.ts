/**
 * Converting true-color pixels to a palette with a dither — ordered (4×4 Bayer) or error diffusion (Floyd–Steinberg)
 * — and reducing the colors of each cell to what a cell-based mode allows (the most used ones stay, the others go to
 * the nearest of those).
 *
 * @module
 */
import { CellChecks } from '@/domain/model/paint/sprite/cell-check.model'
import { ColorConversion } from '@/domain/model/paint/sprite/color-conversion.model'
import { Palettes } from '@/domain/model/paint/sprite/palette.model'
import type { CellRule } from '@/domain/model/paint/sprite/cell-check.model'
import type { PixelImage, RgbaImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Palette, PaletteColor } from '@/domain/model/paint/sprite/palette.model'

/** How true color becomes palette indexes. */
export type DitherMode = 'none' | 'ordered' | 'diffusion'

const BAYER: readonly number[] = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const SPREAD = 48

/** Dithers and reduces. */
export class Dithering {
  /**
   * Converts an image to a palette with a dither.
   *
   * @param source - The RGBA pixels.
   * @param palette - The palette (entry 0 transparent).
   * @param mode - None (nearest color), ordered or error diffusion.
   * @returns The indexes; a mostly transparent pixel becomes 0.
   */
  public static image(source: RgbaImage, palette: Palette, mode: DitherMode): PixelImage {
    if (mode === 'none') return ColorConversion.image(source, palette).image
    const work: Float32Array = Float32Array.from(source.pixels)
    const pixels: Uint32Array = new Uint32Array(source.width * source.height)
    const lookup: Map<number, number> = new Map<number, number>()
    for (let at = 0; at < pixels.length; at++) {
      if ((source.pixels[at * 4 + 3] ?? 0) < ColorConversion.ALPHA_THRESHOLD) continue
      const offset: number = mode === 'ordered' ? ((BAYER[((Math.floor(at / source.width) & 3) << 2) | ((at % source.width) & 3)] ?? 0) / 16 - 0.5) * SPREAD : 0
      const rgb: number[] = [0, 1, 2].map((channel: number) => Math.max(0, Math.min(255, Math.round((work[at * 4 + channel] ?? 0) + offset))))
      const index: number = Dithering.nearest(rgb, palette, lookup)
      pixels[at] = index
      if (mode === 'diffusion') Dithering.spread(work, { at, width: source.width, height: source.height }, rgb.map((value: number, channel: number) => value - Dithering.channel(Palettes.color(palette, index), channel)))
    }
    return { width: source.width, height: source.height, pixels }
  }

  /**
   * Reduces each cell to the colors its mode allows: the cell's most used own colors stay, every other pixel takes
   * the nearest of those or of the shared ones.
   *
   * @param image - The indexes, changed.
   * @param rule - The cell rule.
   * @param palette - The palette, for the distances.
   * @returns How many pixels changed.
   */
  public static reduce(image: PixelImage, rule: CellRule, palette: Palette): number {
    let changed = 0
    for (let top = 0; top < image.height; top += rule.height) {
      for (let left = 0; left < image.width; left += rule.width) changed += Dithering.reduceCell(image, { x: left, y: top, width: Math.min(rule.width, image.width - left), height: Math.min(rule.height, image.height - top) }, { rule, palette })
    }
    return changed
  }

  private static reduceCell(image: PixelImage, cell: { readonly x: number, readonly y: number, readonly width: number, readonly height: number }, look: { readonly rule: CellRule, readonly palette: Palette }): number {
    const own: number[] = [...CellChecks.colors(image.pixels, image.width, cell, look.rule.shared).entries()].sort((a, b) => b[1] - a[1]).map(([index]) => index)
    const keep: number[] = [...own.slice(0, Math.max(1, look.rule.max - look.rule.shared.length)), ...look.rule.shared]
    let changed = 0
    for (let y: number = cell.y; y < cell.y + cell.height; y++) {
      for (let x: number = cell.x; x < cell.x + cell.width; x++) {
        const index: number = image.pixels[y * image.width + x] ?? 0
        if (keep.includes(index) || (index === 0 && look.rule.shared.length > 0)) continue
        image.pixels[y * image.width + x] = Dithering.closest(Palettes.color(look.palette, index), keep, look.palette)
        changed++
      }
    }
    return changed
  }

  private static closest(color: PaletteColor, candidates: readonly number[], palette: Palette): number {
    const distance = (index: number): number => [0, 1, 2].reduce((sum: number, channel: number) => sum + (Dithering.channel(color, channel) - Dithering.channel(Palettes.color(palette, index), channel)) ** 2, 0)
    return candidates.reduce((best: number, index: number) => (distance(index) < distance(best) ? index : best), candidates[0] ?? 0)
  }

  private static nearest(rgb: readonly number[], palette: Palette, lookup: Map<number, number>): number {
    const pixel: Uint8Array = Uint8Array.of(rgb[0] ?? 0, rgb[1] ?? 0, rgb[2] ?? 0, 255)
    return ColorConversion.image({ width: 1, height: 1, pixels: pixel }, palette, lookup).image.pixels[0] ?? 0
  }

  private static spread(work: Float32Array, at: { readonly at: number, readonly width: number, readonly height: number }, error: readonly number[]): void {
    const [x, y] = [at.at % at.width, Math.floor(at.at / at.width)]
    for (const [dx, dy, share] of [[1, 0, 7], [-1, 1, 3], [0, 1, 5], [1, 1, 1]] as const) {
      if (x + dx < 0 || x + dx >= at.width || y + dy >= at.height) continue
      const target: number = ((y + dy) * at.width + x + dx) * 4
      for (let channel = 0; channel < 3; channel++) work[target + channel] = (work[target + channel] ?? 0) + ((error[channel] ?? 0) * share) / 16
    }
  }

  private static channel(color: PaletteColor, channel: number): number {
    return [color.red, color.green, color.blue][channel] ?? 0
  }
}
