/**
 * The palette an image brings with it: its own opaque colors, for a sprite made from a picture that already has at most
 * 255 colors (the 256th entry of a Paint palette is the transparent one at index 0).
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { ColorConversion } from '@/domain/model/paint/sprite/color-conversion.model'
import { Palettes } from '@/domain/model/paint/sprite/palette.model'
import type { GraphicsPaletteDescription } from '@/domain/model/host/graphics-description.model'
import type { RgbaImage } from '@/domain/model/paint/sprite/pixel-image.model'

/** Reads the palette of an image. */
export class ImagePalettes {
  /** The palette key of a sprite whose palette is its image's own colors. */
  public static readonly KEY: string = 'image'

  /**
   * The image's opaque colors as a palette description, the most used first.
   *
   * @param image - The image.
   * @param name - The image's file name, for the message.
   * @returns The palette (editable, without the transparent entry, which Paint puts at index 0).
   * @throws {@link domain/model/shared/message.model!DomainError} When the image has more than 255 colors.
   */
  public static of(image: RgbaImage, name: string): GraphicsPaletteDescription {
    const counts: Map<string, number> = ImagePalettes.counts(image)
    const limit: number = Palettes.MAX_COLORS - 1
    if (counts.size > limit) throw new DomainError(msg('{0} has {1} colors; a sprite with its own palette takes at most {2}: reduce the image first.', name, counts.size, limit))
    const colors: string[] = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([hex]) => hex)
    return { key: ImagePalettes.KEY, label: name, fixed: false, colors }
  }

  private static counts(image: RgbaImage): Map<string, number> {
    const counts: Map<string, number> = new Map<string, number>()
    for (let at = 0; at + 3 < image.pixels.length; at += 4) {
      if ((image.pixels[at + 3] ?? 0) < ColorConversion.ALPHA_THRESHOLD) continue
      const hex: string = [0, 1, 2].map((part: number) => (image.pixels[at + part] ?? 0).toString(16).padStart(2, '0')).join('')
      counts.set(hex, (counts.get(hex) ?? 0) + 1)
    }
    return counts
  }
}
