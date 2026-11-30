/**
 * Compositing a frame of a sprite into RGBA pixels for the canvas: the visible layers from the bottom, each index
 * looked up in the palette, transparent index 0 skipped, layer and cel opacity blended (a preview only; the export
 * never blends).
 *
 * @module
 */
import { Sprites } from './sprite.model'
import type { IndexedImage } from './indexed-image.model'
import type { PaletteColor } from './palette.model'
import type { ImageCel, Sprite, SpriteLayer } from './sprite.model'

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
      const cel: ImageCel<IndexedImage> | null = layer.visible ? Sprites.imageCel(sprite, index, frame) : null
      if (cel !== null) Composite.layer(out, cel, { palette: sprite.palette.colors, opacity: (layer.opacity * cel.opacity) / (255 * 255) })
    })
    return out
  }

  /**
   * The palette index each pixel shows in a frame: the topmost visible layer's non-transparent index, else 0.
   *
   * @param sprite - The sprite.
   * @param frame - The frame.
   * @returns The indexes, `width × height`.
   */
  public static indexes(sprite: Sprite, frame: number): Uint8Array {
    const out: Uint8Array = new Uint8Array(sprite.width * sprite.height)
    sprite.layers.forEach((layer: SpriteLayer, index: number) => {
      const cel: ImageCel<IndexedImage> | null = layer.visible && !layer.reference ? Sprites.imageCel(sprite, index, frame) : null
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

  private static layer(out: Uint8ClampedArray, cel: ImageCel<IndexedImage>, look: { readonly palette: readonly PaletteColor[], readonly opacity: number }): void {
    cel.image.pixels.forEach((index: number, pixel: number) => {
      const color: PaletteColor | undefined = index === 0 ? undefined : look.palette[index]
      if (color !== undefined) Composite.blend(out, pixel * 4, color, (color.alpha / 255) * look.opacity)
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
