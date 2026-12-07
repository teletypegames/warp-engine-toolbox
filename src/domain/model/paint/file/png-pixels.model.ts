/**
 * The pixel side of PNG: undoing the row filters and turning the samples of any 8-bit-or-less color type into RGBA
 * or palette indexes.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'

/** The PNG image header (IHDR) Paint needs. */
export interface PngHeader {
  /** The width in pixels. */
  readonly width: number
  /** The height in pixels. */
  readonly height: number
  /** Bits per sample: 1, 2, 4, 8 or 16. */
  readonly bitDepth: number
  /** 0 gray, 2 RGB, 3 indexed, 4 gray + alpha, 6 RGBA. */
  readonly colorType: number
}

const CHANNELS: ReadonlyMap<number, number> = new Map([[0, 1], [2, 3], [3, 1], [4, 2], [6, 4]])

/** Red, green, blue and alpha, 0–255 each. */
export type Rgba = [number, number, number, number]

type ToRgba = (samples: readonly number[]) => Rgba

const TO_RGBA_DEFAULT: ToRgba = (samples: readonly number[]): Rgba => [samples[0] ?? 0, samples[1] ?? 0, samples[2] ?? 0, samples[3] ?? 255]

const TO_RGBA: ReadonlyMap<number, ToRgba> = new Map<number, ToRgba>([
  [0, (samples: readonly number[]): Rgba => [samples[0] ?? 0, samples[0] ?? 0, samples[0] ?? 0, 255]],
  [2, (samples: readonly number[]): Rgba => [samples[0] ?? 0, samples[1] ?? 0, samples[2] ?? 0, 255]],
  [4, (samples: readonly number[]): Rgba => [samples[0] ?? 0, samples[0] ?? 0, samples[0] ?? 0, samples[1] ?? 255]]
])

/** Decodes the pixel data of a PNG. */
export class PngPixels {
  /**
   * Counts the samples of one pixel.
   *
   * @param header - The image header.
   * @returns 1–4.
   * @throws {@link domain/model/shared/message.model!DomainError} When the color type is unknown.
   */
  public static channels(header: PngHeader): number {
    const channels: number | undefined = CHANNELS.get(header.colorType)
    if (channels === undefined) throw new DomainError(msg('This PNG uses a color type Paint cannot read ({0}).', header.colorType))
    return channels
  }

  /**
   * Undoes the row filters of the decompressed image data.
   *
   * @param data - The inflated IDAT data: each row a filter byte and the filtered bytes.
   * @param header - The image header.
   * @returns The raw rows, without the filter bytes.
   */
  public static unfilter(data: Uint8Array, header: PngHeader): Uint8Array {
    const step: number = Math.max(1, (PngPixels.channels(header) * header.bitDepth) >> 3)
    const stride: number = Math.ceil((header.width * PngPixels.channels(header) * header.bitDepth) / 8)
    const raw: Uint8Array = new Uint8Array(stride * header.height)
    for (let row = 0; row < header.height; row++) {
      const filter: number = data[row * (stride + 1)] ?? 0
      const line: Uint8Array = data.subarray(row * (stride + 1) + 1, (row + 1) * (stride + 1))
      PngPixels.unfilterRow({ raw, line, at: row * stride, stride, step, filter })
    }
    return raw
  }

  /**
   * Reads one sample.
   *
   * @param raw - The unfiltered rows.
   * @param header - The image header.
   * @param at - The row and the sample's index in it.
   * @returns The sample, scaled to 0–255 (a palette index unscaled).
   */
  public static sample(raw: Uint8Array, header: PngHeader, at: { readonly row: number, readonly index: number }): number {
    const stride: number = Math.ceil((header.width * PngPixels.channels(header) * header.bitDepth) / 8)
    const start: number = at.row * stride
    if (header.bitDepth === 16) return raw[start + at.index * 2] ?? 0
    if (header.bitDepth === 8) return raw[start + at.index] ?? 0
    const bit: number = at.index * header.bitDepth
    const value: number = ((raw[start + (bit >> 3)] ?? 0) >> (8 - header.bitDepth - (bit & 7))) & ((1 << header.bitDepth) - 1)
    return header.colorType === 3 ? value : Math.round((value * 255) / ((1 << header.bitDepth) - 1))
  }

  /**
   * Turns the samples of a pixel into RGBA.
   *
   * @param samples - The pixel's samples, 0–255 (an index for indexed images).
   * @param colorType - The PNG color type.
   * @param palette - The PLTE entries with the tRNS alphas, for indexed images.
   * @returns Red, green, blue and alpha.
   */
  public static rgba(samples: readonly number[], colorType: number, palette: readonly PaletteColor[]): Rgba {
    if (colorType !== 3) return (TO_RGBA.get(colorType) ?? TO_RGBA_DEFAULT)(samples)
    const color: PaletteColor | undefined = palette[samples[0] ?? 0]
    return color === undefined ? [0, 0, 0, 0] : [color.red, color.green, color.blue, color.alpha]
  }

  private static unfilterRow(input: FilterInput): void {
    const { raw, line, at, stride, filter } = input
    for (let x = 0; x < stride; x++) {
      const near: [number, number, number] = PngPixels.neighbours(input, x)
      raw[at + x] = ((line[x] ?? 0) + PngPixels.predict(filter, ...near)) & 0xff
    }
  }

  private static neighbours(input: FilterInput, x: number): [number, number, number] {
    const { raw, at, stride, step } = input
    const hasLeft: boolean = x >= step
    const hasUp: boolean = at >= stride
    const left: number = hasLeft ? raw[at + x - step] ?? 0 : 0
    const up: number = hasUp ? raw[at - stride + x] ?? 0 : 0
    return [left, up, hasLeft && hasUp ? raw[at - stride + x - step] ?? 0 : 0]
  }

  private static predict(filter: number, left: number, up: number, upLeft: number): number {
    if (filter === 1) return left
    if (filter === 2) return up
    if (filter === 3) return (left + up) >> 1
    if (filter === 4) return PngPixels.paeth(left, up, upLeft)
    return 0
  }

  private static paeth(left: number, up: number, upLeft: number): number {
    const estimate: number = left + up - upLeft
    const toLeft: number = Math.abs(estimate - left)
    const toUp: number = Math.abs(estimate - up)
    const toUpLeft: number = Math.abs(estimate - upLeft)
    if (toLeft <= toUp && toLeft <= toUpLeft) return left
    return toUp <= toUpLeft ? up : upLeft
  }
}

/** One row for {@link PngPixels.unfilter}. */
interface FilterInput {
  /** The output buffer. */
  readonly raw: Uint8Array
  /** The filtered bytes of the row. */
  readonly line: Uint8Array
  /** Where the row starts in the output. */
  readonly at: number
  /** The bytes per row. */
  readonly stride: number
  /** The bytes per pixel (at least 1). */
  readonly step: number
  /** The filter type, 0–4. */
  readonly filter: number
}
