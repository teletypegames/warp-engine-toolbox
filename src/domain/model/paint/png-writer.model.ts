/**
 * Writing an indexed PNG (color type 3, 8 bits): the palette in PLTE, its alphas in tRNS, so every engine loads it
 * with the transparent index 0 see-through.
 *
 * @module
 */
import { ByteWriter } from './byte-writer.model'
import { Crc32 } from './crc32.model'
import type { Deflate } from './compression.model'
import type { IndexedImage } from './indexed-image.model'
import type { Palette, PaletteColor } from './palette.model'

const SIGNATURE: Uint8Array = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

/** Writes indexed PNG files. */
export class PngWriter {
  /**
   * Writes an indexed image as a PNG.
   *
   * @param image - The palette indexes.
   * @param palette - The palette; its alphas go to tRNS.
   * @param deflate - Compresses the image data.
   * @returns The file's content.
   */
  public static indexed(image: IndexedImage, palette: Palette, deflate: Deflate): Uint8Array {
    const writer: ByteWriter = new ByteWriter()
    writer.put(SIGNATURE)
    PngWriter.chunk(writer, 'IHDR', PngWriter.header(image))
    PngWriter.chunk(writer, 'PLTE', PngWriter.plte(palette.colors))
    const alphas: Uint8Array = PngWriter.trns(palette.colors)
    if (alphas.byteLength > 0) PngWriter.chunk(writer, 'tRNS', alphas)
    PngWriter.chunk(writer, 'IDAT', deflate(PngWriter.rows(image)))
    PngWriter.chunk(writer, 'IEND', new Uint8Array(0))
    return writer.bytes()
  }

  private static header(image: IndexedImage): Uint8Array {
    const writer: ByteWriter = new ByteWriter()
    writer.bigEndianDword(image.width)
    writer.bigEndianDword(image.height)
    for (const value of [8, 3, 0, 0, 0]) writer.byte(value)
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

  private static rows(image: IndexedImage): Uint8Array {
    const rows: Uint8Array = new Uint8Array((image.width + 1) * image.height)
    for (let row = 0; row < image.height; row++) {
      rows.set(image.pixels.subarray(row * image.width, (row + 1) * image.width), row * (image.width + 1) + 1)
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
