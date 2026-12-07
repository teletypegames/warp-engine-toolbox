/**
 * The DOS encoder of WarpEngine Paint: every frame as linear 8-bit pixels (VGA mode 13h, one byte a pixel, row by row;
 * palette index n is VGA color n − 1, a transparent pixel color 0), and the palette as the 768 bytes of a `.pal` the
 * game loads into the DAC: red, green and blue of 256 colors at 6 bits (`value >> 2`), the missing ones black.
 *
 * @module
 */
import { Composite } from '@/domain/model/paint/sprite/composite.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** Encodes DOS images. */
export class VgaEncoder {
  /**
   * The frames as linear 8-bit pixels, one after the other.
   *
   * @param sprite - The indexed sprite.
   * @returns The bytes, `width × height` a frame.
   */
  public static pixels(sprite: Sprite): Uint8Array {
    const size: number = sprite.width * sprite.height
    const out: Uint8Array = new Uint8Array(size * sprite.frames.length)
    sprite.frames.forEach((_frame: unknown, frame: number) => {
      Composite.values(sprite, frame).forEach((index: number, pixel: number) => { out[frame * size + pixel] = Math.max(0, index - 1) })
    })
    return out
  }

  /**
   * The palette as a VGA `.pal`.
   *
   * @param sprite - The sprite (its palette after the transparent entry).
   * @returns 768 bytes of 6-bit values.
   */
  public static palette(sprite: Sprite): Uint8Array {
    const out: Uint8Array = new Uint8Array(768)
    sprite.palette.colors.slice(1, 257).forEach((color: PaletteColor, index: number) => { out.set([color.red >> 2, color.green >> 2, color.blue >> 2], index * 3) })
    return out
  }
}
