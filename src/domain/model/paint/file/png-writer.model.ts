/**
 * Writing a PNG: indexed (color type 3, 8 bits) with the palette in PLTE and its alphas in tRNS, so every engine loads
 * it with the transparent index 0 see-through; or RGBA (color type 6) for an RGB sprite.
 *
 * @module
 */
import { ByteWriter } from '@/domain/model/paint/file/byte-writer.model'
import { Crc32 } from '@/domain/model/paint/file/crc32.model'
import type { Deflate } from '@/domain/model/paint/file/compression.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Palette, PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import { PixelValues } from '@/domain/model/paint/sprite/pixel-value.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

const SIGNATURE: Uint8Array = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

/** Writes PNG files. */
export class PngWriter {
  /**
   * Writes an indexed image as a PNG.
   *
   * @param image - The palette indexes.
   * @param palette - The palette; its alphas go to tRNS.
   * @param deflate - Compresses the image data.
   * @returns The file's content.
   */
  public static indexed(image: PixelImage, palette: Palette, deflate: Deflate): Uint8Array {
    const writer: ByteWriter = new ByteWriter()
    writer.put(SIGNATURE)
    PngWriter.chunk(writer, 'IHDR', PngWriter.header(image, 3))
    PngWriter.chunk(writer, 'PLTE', PngWriter.plte(palette.colors))
    const alphas: Uint8Array = PngWriter.trns(palette.colors)
    if (alphas.byteLength > 0) PngWriter.chunk(writer, 'tRNS', alphas)
    PngWriter.chunk(writer, 'IDAT', deflate(PngWriter.rows(image)))
    PngWriter.chunk(writer, 'IEND', new Uint8Array(0))
    return writer.bytes()
  }

  /**
   * Writes an image of RGB pixel values (packed colors) as an RGBA PNG.
   *
   * @param image - The packed colors.
   * @param deflate - Compresses the image data.
   * @returns The file's content.
   */
  public static rgba(image: PixelImage, deflate: Deflate): Uint8Array {
    const writer: ByteWriter = new ByteWriter()
    writer.put(SIGNATURE)
    PngWriter.chunk(writer, 'IHDR', PngWriter.header(image, 6))
    const rows: Uint8Array = new Uint8Array((image.width * 4 + 1) * image.height)
    image.pixels.forEach((value: number, pixel: number) => {
      const color: PaletteColor = PixelValues.unpack(value)
      rows.set([color.red, color.green, color.blue, color.alpha], Math.floor(pixel / image.width) * (image.width * 4 + 1) + 1 + (pixel % image.width) * 4)
    })
    PngWriter.chunk(writer, 'IDAT', deflate(rows))
    PngWriter.chunk(writer, 'IEND', new Uint8Array(0))
    return writer.bytes()
  }

  /**
   * Writes an image of a sprite as the PNG its color mode calls for: indexed on its palette, or RGBA.
   *
   * @param sprite - The sprite (its color mode and palette).
   * @param image - The pixel values.
   * @param deflate - Compresses the image data.
   * @returns The file's content.
   */
  public static of(sprite: Sprite, image: PixelImage, deflate: Deflate): Uint8Array {
    return sprite.colorMode === 'rgb' ? PngWriter.rgba(image, deflate) : PngWriter.indexed(image, sprite.palette, deflate)
  }

  private static header(image: PixelImage, colorType: number): Uint8Array {
    const writer: ByteWriter = new ByteWriter()
    writer.bigEndianDword(image.width)
    writer.bigEndianDword(image.height)
    for (const value of [8, colorType, 0, 0, 0]) writer.byte(value)
    return writer.bytes()
  }

  private static plte(colors: readonly PaletteColor[]): Uint8Array {
    const entries: readonly PaletteColor[] = colors.length > 0 ? colors : [{ red: 0, green: 0, blue: 0, alpha: 0 }]
    return new Uint8Array(entries.flatMap((color: PaletteColor) => [color.red, color.green, color.blue]))
  }

  private static trns(colors: readonly PaletteColor[]): Uint8Array {
    const last: number = colors.findLastIndex((color: PaletteColor) => color.alpha !== 255)
    return new Uint8Array(colors.slice(0, last + 1).map((color: PaletteColor) => color.alpha))
  }

  private static rows(image: PixelImage): Uint8Array {
    const rows: Uint8Array = new Uint8Array((image.width + 1) * image.height)
    for (let row = 0; row < image.height; row++) {
      rows.set(Uint8Array.from(image.pixels.subarray(row * image.width, (row + 1) * image.width)), row * (image.width + 1) + 1)
    }
    return rows
  }

  private static chunk(writer: ByteWriter, type: string, data: Uint8Array): void {
    const name: Uint8Array = new TextEncoder().encode(type)
    writer.bigEndianDword(data.byteLength)
    writer.put(name)
    writer.put(data)
    writer.bigEndianDword(Crc32.of(name, data))
  }
}
