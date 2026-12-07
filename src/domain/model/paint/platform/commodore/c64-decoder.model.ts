/**
 * The inverse of the C64 encoders ({@link domain/model/paint/c64-encoder.model!C64Encoder}): hires and multicolor
 * sprites, character sets, the hires bitmap, the Koala picture and the character background read back into palette
 * indexes (a hardware color plus one, index 0 transparent). What the data does not hold — a sprite's own color
 * ($D027 + n), a character's color RAM — becomes the first hardware color the shared ones leave free.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { ExportSpecs } from '@/domain/model/paint/format/export-spec.model'
import type { C64Colors } from '@/domain/model/paint/format/shared-colors.model'
import type { ExportSpec } from '@/domain/model/paint/format/export-spec.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'

/** What a decoder reads. */
export interface DecodeJob {
  /** The data. */
  readonly bytes: Uint8Array
  /** The export's parameters. */
  readonly spec: ExportSpec
  /** The shared colors. */
  readonly colors: C64Colors
  /** The preset's canvas. */
  readonly size: {
    /** The width in pixels. */
    readonly width: number
    /** The height in pixels. */
    readonly height: number
  }
  /** `true` for a multicolor preset (a 2:1 pixel ratio). */
  readonly multicolor: boolean
}

const SPRITE_BYTES = 63

/** Reads C64 graphics data back into pictures. */
export class C64Decoder {
  /**
   * Reads hardware sprites, one frame per 64 bytes (or per 63 when the data is not padded).
   *
   * @param job - The data, the export (1 bpp hires, 2 bpp multicolor) and the shared colors.
   * @returns The frames.
   * @throws {@link domain/model/shared/message.model!DomainError} When the data is not a whole number of sprites.
   */
  public static sprites(job: DecodeJob): PixelImage[] {
    const length: number = job.bytes.length
    const stride: number = length > 0 && length % 64 === 0 ? 64 : length > 0 && length % SPRITE_BYTES === 0 ? SPRITE_BYTES : 0
    if (stride === 0) throw new DomainError(msg('The data has {0} bytes, not a whole number of sprites (64 bytes, or 63 without the pad byte).', length))
    const own: number = C64Decoder.free(job.multicolor ? [job.colors.d025, job.colors.d026] : []) + 1
    const pairs: readonly number[] = [0, job.colors.d025 + 1, own, job.colors.d026 + 1]
    const value = (bits: number): number => (job.spec.bpp === 1 ? (bits === 0 ? 0 : own) : pairs[bits] ?? 0)
    return Array.from({ length: length / stride }, (_unused: unknown, frame: number) => C64Decoder.image(job.size, ExportSpecs.unpack(job.bytes.subarray(frame * stride, frame * stride + SPRITE_BYTES), { ...job.spec, layout: { kind: 'rows', width: 0, height: 0 } }, job.size).map(value)))
  }

  /**
   * Reads a character set, 8 bytes a character, into a canvas as wide as the preset's (16 characters a row), as many
   * rows as the characters take; the cells after the last character stay transparent.
   *
   * @param job - The data, the export and the shared colors.
   * @returns The picture.
   * @throws {@link domain/model/shared/message.model!DomainError} When the data is longer than the preset's canvas holds.
   */
  public static charset(job: DecodeJob): PixelImage {
    const [cellWidth, bpp] = job.multicolor ? [4, 2] : [8, 1]
    const perRow: number = job.size.width / cellWidth
    C64Decoder.refuseLonger(job.bytes, perRow * (job.size.height / 8) * 8)
    const chars: number = Math.max(1, Math.ceil(job.bytes.length / 8))
    const size: { readonly width: number, readonly height: number } = { width: perRow * cellWidth, height: Math.ceil(chars / perRow) * 8 }
    const { background, d022, d023 } = job.colors
    const values: readonly number[] = job.multicolor ? [0, d022 + 1, d023 + 1, C64Decoder.free([background, d022, d023]) + 1] : [0, C64Decoder.free([background]) + 1]
    const spec: ExportSpec = { ...job.spec, bpp, layout: { kind: 'tiles', width: cellWidth, height: 8 } }
    return C64Decoder.image(size, ExportSpecs.unpack(job.bytes, spec, size).map((bits: number) => values[bits] ?? 0))
  }

  /**
   * How many characters a character set holds when they do not fill the last row of the canvas
   * {@link C64Decoder.charset} makes.
   *
   * @param job - The data and the preset's canvas.
   * @returns The number of characters, or `null` when they fill whole rows.
   */
  public static charCount(job: DecodeJob): number | null {
    const perRow: number = job.size.width / (job.multicolor ? 4 : 8)
    const chars: number = Math.max(1, Math.ceil(job.bytes.length / 8))
    return chars % perRow === 0 ? null : chars
  }

  /**
   * Reads a bitmap: hires (bitmap and screen, 9000 bytes) or Koala (load address, bitmap, screen, color RAM and
   * background, 10003 bytes).
   *
   * @param job - The data, the export (`layout` `koala` or `c64_hires`) and the shared colors (the background).
   * @returns The picture.
   * @throws {@link domain/model/shared/message.model!DomainError} When the data is not that long.
   */
  public static bitmap(job: DecodeJob): PixelImage {
    const koala: boolean = job.spec.layout.kind === 'koala'
    const data: Uint8Array = koala ? job.bytes.subarray(2) : job.bytes
    C64Decoder.refuseLength(job.bytes, koala ? 10003 : 9000)
    const [bitmap, screen, color] = [data.subarray(0, 8000), data.subarray(8000, 9000), data.subarray(9000, 10000)]
    const background: number = job.colors.background + 1
    return C64Decoder.cells({ size: job.size, cellWidth: koala ? 4 : 8, bitmap, bits: koala ? 2 : 1 }, (cell: number, bits: number) => {
      const [high, low] = [((screen[cell] ?? 0) >> 4) + 1, ((screen[cell] ?? 0) & 0x0f) + 1]
      if (!koala) return bits === 1 ? high : low
      return [background, high, low, ((color[cell] ?? 0) & 0x0f) + 1][bits] ?? background
    })
  }

  /**
   * Reads a character background: the character set of its distinct cells, the screen (1000 bytes) and the color map
   * (1000 bytes), one after the other.
   *
   * @param job - The data and the shared colors (the background).
   * @returns The picture.
   * @throws {@link domain/model/shared/message.model!DomainError} When the data is not a character set and two tables of 1000 bytes.
   */
  public static charscreen(job: DecodeJob): PixelImage {
    const chars: number = job.bytes.length - 2000
    if (chars <= 0 || chars % 8 !== 0) throw new DomainError(msg('The data has {0} bytes, not a character set followed by a screen and a color map of 1000 bytes each.', job.bytes.length))
    const [screen, colors] = [job.bytes.subarray(chars, chars + 1000), job.bytes.subarray(chars + 1000)]
    const background: number = job.colors.background + 1
    return C64Decoder.cells({ size: job.size, cellWidth: 8, bitmap: new Uint8Array(0), bits: 1 }, (cell: number, _bits: number, at: { readonly x: number, readonly y: number }) => {
      const byte: number = job.bytes[(screen[cell] ?? 0) * 8 + at.y] ?? 0
      return ((byte >> (7 - at.x)) & 1) === 1 ? ((colors[cell] ?? 0) & 0x0f) + 1 : background
    })
  }

  /**
   * Walks the 8-pixel-high cells of a picture, 40 a row, and asks each pixel's palette index.
   *
   * @param grid - The canvas, the cell width, the bitmap (8 bytes a cell) and its bits per pixel.
   * @param pixel - The palette index of a pixel: its cell, its bits in the bitmap and its place in the cell.
   * @returns The picture.
   */
  public static cells(grid: CellGrid, pixel: (cell: number, bits: number, at: { readonly x: number, readonly y: number }) => number): PixelImage {
    const pixels: Uint32Array = new Uint32Array(grid.size.width * grid.size.height)
    const columns: number = grid.size.width / grid.cellWidth
    for (let y = 0; y < grid.size.height; y++) {
      for (let x = 0; x < grid.size.width; x++) {
        const cell: number = Math.floor(y / 8) * columns + Math.floor(x / grid.cellWidth)
        const byte: number = grid.bitmap[cell * 8 + (y % 8)] ?? 0
        const bits: number = (byte >> (8 - grid.bits * ((x % grid.cellWidth) + 1))) & ((1 << grid.bits) - 1)
        pixels[y * grid.size.width + x] = pixel(cell, bits, { x: x % grid.cellWidth, y: y % 8 })
      }
    }
    return { width: grid.size.width, height: grid.size.height, pixels }
  }

  /**
   * The first hardware color the shared ones leave free, for what the data does not hold.
   *
   * @param taken - The hardware colors in use.
   * @returns White (1) when it is free, else the first free one.
   */
  public static free(taken: readonly number[]): number {
    return [1, ...Array.from({ length: 16 }, (_unused: unknown, color: number) => color)].find((color: number) => !taken.includes(color)) ?? 1
  }

  /**
   * Refuses data of another length than the format has.
   *
   * @param bytes - The data.
   * @param length - The format's length.
   * @throws {@link domain/model/shared/message.model!DomainError} When the lengths differ.
   */
  public static refuseLength(bytes: Uint8Array, length: number): void {
    if (bytes.length !== length) throw new DomainError(msg('The data has {0} bytes; this preset\'s format has {1}.', bytes.length, length))
  }

  private static refuseLonger(bytes: Uint8Array, length: number): void {
    if (bytes.length > length) throw new DomainError(msg('The data has {0} bytes; this preset\'s canvas holds {1}.', bytes.length, length))
  }

  private static image(size: { readonly width: number, readonly height: number }, pixels: Uint32Array): PixelImage {
    return { width: size.width, height: size.height, pixels }
  }
}

/** A picture of 8-pixel-high cells for {@link C64Decoder.cells}. */
export interface CellGrid {
  /** The canvas. */
  readonly size: {
    /** The width in pixels. */
    readonly width: number
    /** The height in pixels. */
    readonly height: number
  }
  /** The cell width in pixels (8 hires, 4 multicolor). */
  readonly cellWidth: number
  /** The bitmap, 8 bytes a cell. */
  readonly bitmap: Uint8Array
  /** Bits per pixel (1 or 2). */
  readonly bits: number
}
