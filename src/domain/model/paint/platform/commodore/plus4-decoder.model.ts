/**
 * The inverse of {@link domain/model/paint/platform/commodore/plus4-encoder.model!Plus4Encoder}: a TED bitmap (8000 bytes of bitmap, the
 * screen's color codes and the attributes' luminances, 1000 bytes each) read back into palette indexes (a TED
 * attribute plus one).
 *
 * @module
 */
import { C64Decoder } from '@/domain/model/paint/platform/commodore/c64-decoder.model'
import type { DecodeJob } from '@/domain/model/paint/format/paint-codec.model'
import type { TedBitmap } from '@/domain/model/paint/platform/commodore/plus4-encoder.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'

/** Reads Plus/4 bitmaps back into pictures. */
export class Plus4Decoder {
  /**
   * Reads a hires or multicolor TED bitmap.
   *
   * @param job - The data (bitmap, screen, attributes), the export (`layout` `ted_hires` or `ted_multicolor`) and the shared colors ($FF15, $FF16).
   * @returns The picture.
   * @throws {@link domain/model/shared/message.model!DomainError} When the data is not 10000 bytes.
   */
  public static bitmap(job: DecodeJob): PixelImage {
    C64Decoder.refuseLength(job.bytes, 10000)
    const multicolor: boolean = job.spec.layout.kind === 'ted_multicolor'
    return Plus4Decoder.tables(job, multicolor, { bitmap: job.bytes.subarray(0, 8000), screen: job.bytes.subarray(8000, 9000), attributes: job.bytes.subarray(9000, 10000) })
  }

  /**
   * Draws a TED picture from its tables.
   *
   * @param job - The canvas and the shared colors ($FF15, $FF16).
   * @param multicolor - `true` for multicolor cells.
   * @param ted - The bitmap, the color codes and the luminances, a cell each.
   * @returns The picture.
   */
  public static tables(job: DecodeJob, multicolor: boolean, ted: TedBitmap): PixelImage {
    return C64Decoder.cells({ size: job.size, cellWidth: multicolor ? 4 : 8, bitmap: ted.bitmap, bits: multicolor ? 2 : 1 }, (cell: number, bits: number) => {
      const [code, luminance] = [ted.screen[cell] ?? 0, ted.attributes[cell] ?? 0]
      const one: number = ((luminance & 0x07) << 4) | (code >> 4)
      const zero: number = (luminance & 0x70) | (code & 0x0f)
      const colors: number[] = multicolor ? [job.colors.background + 1, one + 1, zero + 1, job.colors.d022 + 1] : [zero + 1, one + 1]
      return colors[bits] ?? 0
    })
  }
}
