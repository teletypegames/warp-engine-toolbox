/**
 * Reading a PNG for WarpEngine Paint: any non-interlaced PNG into RGBA, and an indexed one also into its palette
 * indexes and palette.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { ByteReader } from '@/domain/model/paint/file/byte-reader.model'
import { PngPixels } from '@/domain/model/paint/file/png-pixels.model'
import type { Inflate } from '@/domain/model/paint/file/compression.model'
import type { PixelImage, RgbaImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Palette, PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { PngHeader } from '@/domain/model/paint/file/png-pixels.model'

/** A PNG as read. */
export interface PngImage {
  /** The pixels in RGBA. */
  readonly rgba: RgbaImage
  /** The indexes and the palette of an indexed PNG, or `null` for any other color type. */
  readonly indexed: IndexedPng | null
}

/** The indexes and the palette of an indexed PNG, as the file has them. */
export interface IndexedPng {
  /** The palette indexes. */
  readonly image: PixelImage
  /** The PLTE entries with the tRNS alphas. */
  readonly palette: Palette
}

const SIGNATURE: readonly number[] = [137, 80, 78, 71, 13, 10, 26, 10]

/** The chunks of a PNG Paint reads. */
interface PngChunks {
  header: PngHeader | null
  readonly palette: PaletteColor[]
  readonly data: Uint8Array[]
}

/** Reads PNG files. */
export class PngReader {
  /**
   * Reads a PNG.
   *
   * @param bytes - The file's content.
   * @param inflate - Decompresses the image data.
   * @returns The image.
   * @throws {@link domain/model/shared/message.model!DomainError} When the data is not a PNG, is interlaced or is cut short.
   */
  public static read(bytes: Uint8Array, inflate: Inflate): PngImage {
    if (SIGNATURE.some((value: number, index: number) => bytes[index] !== value)) throw new DomainError(msg('This is not a PNG file.'))
    const chunks: PngChunks = PngReader.chunks(new ByteReader(bytes, SIGNATURE.length))
    if (chunks.header === null) throw new DomainError(msg('This PNG has no image header.'))
    const header: PngHeader = chunks.header
    const raw: Uint8Array = PngPixels.unfilter(inflate(PngReader.concat(chunks.data)), header)
    const rgba: RgbaImage = PngReader.toRgba(raw, header, chunks.palette)
    return { rgba, indexed: header.colorType === 3 ? { image: PngReader.toIndexes(raw, header), palette: { colors: chunks.palette } } : null }
  }

  private static chunks(reader: ByteReader): PngChunks {
    const chunks: PngChunks = { header: null, palette: [], data: [] }
    while (reader.remaining >= 12) {
      const length: number = reader.bigEndianDword()
      const type: string = new TextDecoder().decode(reader.take(4))
      const data: Uint8Array = reader.take(length)
      reader.skip(4)
      if (type === 'IEND') break
      PngReader.chunk(type, data, chunks)
    }
    return chunks
  }

  private static chunk(type: string, data: Uint8Array, chunks: PngChunks): void {
    if (type === 'IHDR') chunks.header = PngReader.header(data)
    else if (type === 'PLTE') PngReader.plte(data, chunks.palette)
    else if (type === 'tRNS') data.forEach((alpha: number, index: number) => { PngReader.alpha(chunks.palette, index, alpha) })
    else if (type === 'IDAT') chunks.data.push(data)
  }

  private static header(data: Uint8Array): PngHeader {
    const reader: ByteReader = new ByteReader(data)
    const width: number = reader.bigEndianDword()
    const height: number = reader.bigEndianDword()
    const bitDepth: number = reader.byte()
    const colorType: number = reader.byte()
    reader.skip(2)
    if (reader.byte() !== 0) throw new DomainError(msg('Interlaced PNGs cannot be read: save the image without interlacing.'))
    return { width, height, bitDepth, colorType }
  }

  private static plte(data: Uint8Array, palette: PaletteColor[]): void {
    for (let at = 0; at + 2 < data.byteLength; at += 3) palette.push({ red: data[at] ?? 0, green: data[at + 1] ?? 0, blue: data[at + 2] ?? 0, alpha: 255 })
  }

  private static alpha(palette: PaletteColor[], index: number, alpha: number): void {
    const color: PaletteColor | undefined = palette[index]
    if (color !== undefined) palette[index] = { ...color, alpha }
  }

  private static concat(parts: readonly Uint8Array[]): Uint8Array {
    const all: Uint8Array = new Uint8Array(parts.reduce((sum: number, part: Uint8Array) => sum + part.byteLength, 0))
    let at = 0
    for (const part of parts) {
      all.set(part, at)
      at += part.byteLength
    }
    return all
  }

  private static toRgba(raw: Uint8Array, header: PngHeader, palette: readonly PaletteColor[]): RgbaImage {
    const channels: number = PngPixels.channels(header)
    const pixels: Uint8Array = new Uint8Array(header.width * header.height * 4)
    for (let row = 0; row < header.height; row++) {
      for (let x = 0; x < header.width; x++) {
        const samples: number[] = Array.from({ length: channels }, (_unused: unknown, channel: number) => PngPixels.sample(raw, header, { row, index: x * channels + channel }))
        pixels.set(PngPixels.rgba(samples, header.colorType, palette), (row * header.width + x) * 4)
      }
    }
    return { width: header.width, height: header.height, pixels }
  }

  private static toIndexes(raw: Uint8Array, header: PngHeader): PixelImage {
    const pixels: Uint32Array = new Uint32Array(header.width * header.height)
    for (let row = 0; row < header.height; row++) {
      for (let x = 0; x < header.width; x++) pixels[row * header.width + x] = PngPixels.sample(raw, header, { row, index: x })
    }
    return { width: header.width, height: header.height, pixels }
  }
}
