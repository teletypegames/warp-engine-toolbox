/**
 * What a pixel value means in each color mode: a palette index in an indexed sprite, a packed color (`0xRRGGBBAA`) in
 * an RGB one; 0 is transparent in both, and an RGB color of alpha 0 is always stored as 0.
 *
 * @module
 */
import { Palettes } from '@/domain/model/paint/sprite/palette.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** Reads and makes pixel values. */
export class PixelValues {
  /**
   * Packs a color into an RGB pixel value.
   *
   * @param color - The color.
   * @returns `0xRRGGBBAA`, or 0 for a color of alpha 0.
   */
  public static pack(color: PaletteColor): number {
    return color.alpha === 0 ? 0 : ((color.red << 24) | (color.green << 16) | (color.blue << 8) | color.alpha) >>> 0
  }

  /**
   * Unpacks an RGB pixel value.
   *
   * @param value - `0xRRGGBBAA`.
   * @returns The color.
   */
  public static unpack(value: number): PaletteColor {
    return { red: (value >>> 24) & 0xff, green: (value >>> 16) & 0xff, blue: (value >>> 8) & 0xff, alpha: value & 0xff }
  }

  /**
   * The color a pixel value shows.
   *
   * @param sprite - The sprite (its color mode and palette).
   * @param value - The pixel value.
   * @returns The color; transparent for 0.
   */
  public static color(sprite: Sprite, value: number): PaletteColor {
    if (value === 0) return Palettes.CLEAR
    return sprite.colorMode === 'rgb' ? PixelValues.unpack(value) : Palettes.color(sprite.palette, value)
  }

  /**
   * The pixel value that paints a palette entry.
   *
   * @param sprite - The sprite.
   * @param index - The palette entry.
   * @returns The index itself in an indexed sprite, the entry's packed color in an RGB one.
   */
  public static ofEntry(sprite: Sprite, index: number): number {
    return sprite.colorMode === 'rgb' ? PixelValues.pack(Palettes.color(sprite.palette, index)) : index
  }

  /**
   * The palette entry a pixel value is.
   *
   * @param sprite - The sprite.
   * @param value - The pixel value.
   * @returns The value itself in an indexed sprite; in an RGB one the first entry of exactly that color, or -1.
   */
  public static entryOf(sprite: Sprite, value: number): number {
    if (sprite.colorMode !== 'rgb') return value
    return sprite.palette.colors.findIndex((color: PaletteColor) => PixelValues.pack(color) === value)
  }

  /**
   * A short name of a pixel value for the status bar and the color panel.
   *
   * @param sprite - The sprite.
   * @param value - The pixel value.
   * @returns `#3` (an index), or the color as `#rrggbb` (with its alpha when not opaque).
   */
  public static label(sprite: Sprite, value: number): string {
    if (sprite.colorMode !== 'rgb') return `#${String(value)}`
    const color: PaletteColor = PixelValues.unpack(value)
    return `#${Palettes.hex({ ...color, alpha: 255 })}${color.alpha === 255 ? '' : ` α${String(color.alpha)}`}`
  }
}
