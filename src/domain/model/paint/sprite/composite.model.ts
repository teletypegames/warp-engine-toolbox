/**
 * Compositing a frame of a sprite into RGBA pixels for the canvas: the visible layers from the bottom, each value read
 * as its color (a palette entry, or the packed color of an RGB sprite), the transparent value 0 skipped, layer and cel opacity blended (a preview only; the export
 * never blends).
 *
 * @module
 */
import { PixelValues } from '@/domain/model/paint/sprite/pixel-value.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { ImageCel, Sprite, SpriteLayer } from '@/domain/model/paint/sprite/sprite.model'

/** Composites frames. */
export class Composite {
  /**
   * Composites one frame.
   *
   * @param sprite - The sprite.
   * @param frame - The frame.
   * @returns The pixels, `width × height × 4` bytes of straight RGBA.
   */
  public static frame(sprite: Sprite, frame: number): Uint8ClampedArray<ArrayBuffer> {
    const out: Uint8ClampedArray<ArrayBuffer> = new Uint8ClampedArray(sprite.width * sprite.height * 4)
    sprite.layers.forEach((layer: SpriteLayer, index: number) => {
      const cel: ImageCel<PixelImage> | null = layer.visible ? Sprites.imageCel(sprite, index, frame) : null
      if (cel !== null) Composite.layer(out, cel, { color: (value: number) => PixelValues.color(sprite, value), opacity: (layer.opacity * cel.opacity) / (255 * 255) })
    })
    return out
  }

  /**
   * The value each pixel shows in a frame: the topmost visible layer's non-transparent value, else 0.
   *
   * @param sprite - The sprite.
   * @param frame - The frame.
   * @returns The values, `width × height`.
   */
  public static values(sprite: Sprite, frame: number): Uint32Array {
    const out: Uint32Array = new Uint32Array(sprite.width * sprite.height)
    sprite.layers.forEach((layer: SpriteLayer, index: number) => {
      const cel: ImageCel<PixelImage> | null = layer.visible && !layer.reference ? Sprites.imageCel(sprite, index, frame) : null
      cel?.image.pixels.forEach((value: number, at: number) => { if (value !== 0) out[at] = value })
    })
    return out
  }

  /**
   * Tints composited pixels toward a color (the onion skin: earlier frames red, later ones blue).
   *
   * @param rgba - The pixels, changed.
   * @param color - The tint, red, green and blue 0–255.
   * @param amount - How far toward the tint, 0–1.
   */
  public static tint(rgba: Uint8ClampedArray, color: readonly [number, number, number], amount: number): void {
    for (let at = 0; at < rgba.length; at += 4) {
      for (let channel = 0; channel < 3; channel++) rgba[at + channel] = (rgba[at + channel] ?? 0) * (1 - amount) + (color[channel] ?? 0) * amount
    }
  }

  private static layer(out: Uint8ClampedArray, cel: ImageCel<PixelImage>, look: { readonly color: (value: number) => PaletteColor, readonly opacity: number }): void {
    cel.image.pixels.forEach((value: number, pixel: number) => {
      if (value === 0) return
      const color: PaletteColor = look.color(value)
      Composite.blend(out, pixel * 4, color, (color.alpha / 255) * look.opacity)
    })
  }

  private static blend(out: Uint8ClampedArray, at: number, color: PaletteColor, alpha: number): void {
    if (alpha <= 0) return
    const below: number = (out[at + 3] ?? 0) / 255
    const total: number = alpha + below * (1 - alpha)
    const mix = (top: number, bottom: number): number => (top * alpha + bottom * below * (1 - alpha)) / total
    out[at] = mix(color.red, out[at] ?? 0)
    out[at + 1] = mix(color.green, out[at + 1] ?? 0)
    out[at + 2] = mix(color.blue, out[at + 2] ?? 0)
    out[at + 3] = total * 255
  }
}
