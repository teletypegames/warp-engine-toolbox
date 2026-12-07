/**
 * The parameters of an export as the host's graphics profile describes them (`exports` of the platform's `graphics`),
 * read into typed values with stated defaults, and the bit packer they drive: bits per pixel, bit order, rows or tiles,
 * padding, index offset, transparent index.
 *
 * @module
 */
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'

/** How the pixels are walked: `rows`, `tiles` of a size (each tile row by row), or an encoder's layout name. */
export interface PackLayout {
  /** `rows`, `tiles`, or an encoder's layout (`koala`, `c64_hires`). */
  readonly kind: string
  /** The tile width (0 unless `tiles`). */
  readonly width: number
  /** The tile height (0 unless `tiles`). */
  readonly height: number
}

/** An export's parameters. */
export interface ExportSpec {
  /** Bits per pixel (1, 2, 4, 8); 0 for an export that is no bit packing (an encoder, a format). */
  readonly bpp: number
  /** `msb`: the leftmost pixel in the high bits; `lsb`: in the low bits. */
  readonly order: 'msb' | 'lsb'
  /** The walk, or an encoder's layout name (`koala`, `c64_hires`). */
  readonly layout: PackLayout
  /** Each block is padded with zeros to this many bytes (0: no padding). */
  readonly padTo: number
  /** Subtracted from a palette index to get the hardware color (the transparent entry 0 comes first). */
  readonly indexOffset: number
  /** The hardware index a transparent pixel becomes. */
  readonly transparentAs: number
  /** A special encoder (`cell_attributes`), or `null`. */
  readonly encoder: string | null
  /** The output forms (`bin`, `acme`, `c`, `tic80_lua`, `tic80_chunk`). */
  readonly wrappers: readonly string[]
  /** The output folder in the project, or `null`. */
  readonly dir: string | null
  /** A file format (`png_indexed`, `png_sheet`), or `null`. */
  readonly format: string | null
  /** The load address written before the data (Koala), or `null`. */
  readonly loadAddress: number | null
}

/** Reads export parameters and packs bits. */
export class ExportSpecs {
  /**
   * Reads the parameters the host sent.
   *
   * @param raw - The export's parameters (camelCase keys).
   * @returns The parameters, defaults where the host left a key out.
   */
  public static parse(raw: Readonly<Record<string, unknown>>): ExportSpec {
    const number = (key: string, fallback: number): number => (typeof raw[key] === 'number' ? raw[key] : fallback)
    const text = (key: string): string | null => (typeof raw[key] === 'string' ? raw[key] : null)
    const layout: unknown = raw['layout']
    return {
      bpp: number('bpp', 0), order: text('order') === 'lsb' ? 'lsb' : 'msb', layout: ExportSpecs.layout(layout), padTo: number('padTo', 0),
      indexOffset: number('indexOffset', 1), transparentAs: number('transparentAs', 0), encoder: text('encoder'),
      wrappers: Array.isArray(raw['wrappers']) ? raw['wrappers'].filter((item: unknown): item is string => typeof item === 'string') : [],
      dir: text('dir'), format: text('format'), loadAddress: typeof raw['loadAddress'] === 'number' ? raw['loadAddress'] : null
    }
  }

  /**
   * Packs an image into bytes.
   *
   * @param image - The pixels.
   * @param spec - The bits per pixel, the order, the walk and the padding.
   * @param value - The bit value of a palette index.
   * @returns The bytes.
   */
  public static pack(image: PixelImage, spec: ExportSpec, value: (index: number) => number): Uint8Array {
    const bytes: number[] = []
    for (const block of ExportSpecs.blocks(image, spec.layout)) {
      for (const row of block) bytes.push(...ExportSpecs.packRow(row.map(value), spec))
    }
    const padded: number = spec.padTo > 0 ? Math.ceil(bytes.length / spec.padTo) * spec.padTo : bytes.length
    return Uint8Array.from({ length: padded }, (_unused: unknown, at: number) => bytes[at] ?? 0)
  }

  /**
   * Unpacks bytes into an image: the inverse of {@link ExportSpecs.pack} (the padding is not read).
   *
   * @param bytes - The bytes, from the first block on.
   * @param spec - The bits per pixel, the order and the walk.
   * @param size - The image's size.
   * @returns The bit values of the pixels, row by row; bytes missing at the end read as zero.
   */
  public static unpack(bytes: Uint8Array, spec: ExportSpec, size: { readonly width: number, readonly height: number }): Uint32Array {
    const pixels: Uint32Array = new Uint32Array(size.width * size.height)
    const tiles: boolean = spec.layout.kind === 'tiles' && spec.layout.width > 0 && spec.layout.height > 0
    const [tileWidth, tileHeight] = tiles ? [spec.layout.width, spec.layout.height] : [size.width, size.height]
    const rowBytes: number = Math.ceil(tileWidth * spec.bpp / 8)
    let at = 0
    for (let top = 0; top + tileHeight <= size.height; top += tileHeight) {
      for (let left = 0; left + tileWidth <= size.width; left += tileWidth) {
        for (let y = 0; y < tileHeight; y++, at += rowBytes) ExportSpecs.unpackRow(bytes.subarray(at, at + rowBytes), spec, pixels.subarray((top + y) * size.width + left, (top + y) * size.width + left + tileWidth))
      }
    }
    return pixels
  }

  private static unpackRow(bytes: Uint8Array, spec: ExportSpec, out: Uint32Array): void {
    const perByte: number = 8 / spec.bpp
    const mask: number = (1 << spec.bpp) - 1
    for (let x = 0; x < out.length; x++) {
      const slot: number = x % perByte
      const shift: number = spec.order === 'msb' ? 8 - spec.bpp * (slot + 1) : spec.bpp * slot
      out[x] = ((bytes[Math.floor(x / perByte)] ?? 0) >> shift) & mask
    }
  }

  private static packRow(values: readonly number[], spec: ExportSpec): number[] {
    const perByte: number = 8 / spec.bpp
    const mask: number = (1 << spec.bpp) - 1
    return Array.from({ length: Math.ceil(values.length / perByte) }, (_unused: unknown, at: number) => {
      let byte = 0
      for (let slot = 0; slot < perByte; slot++) {
        const shift: number = spec.order === 'msb' ? 8 - spec.bpp * (slot + 1) : spec.bpp * slot
        byte |= ((values[at * perByte + slot] ?? 0) & mask) << shift
      }
      return byte
    })
  }

  private static blocks(image: PixelImage, layout: PackLayout): number[][][] {
    const row = (x: number, y: number, width: number): number[] => Array.from(image.pixels.subarray(y * image.width + x, y * image.width + x + width))
    if (layout.kind !== 'tiles' || layout.width <= 0 || layout.height <= 0) return [Array.from({ length: image.height }, (_unused: unknown, y: number) => row(0, y, image.width))]
    const blocks: number[][][] = []
    for (let top = 0; top + layout.height <= image.height; top += layout.height) {
      for (let left = 0; left + layout.width <= image.width; left += layout.width) blocks.push(Array.from({ length: layout.height }, (_unused: unknown, y: number) => row(left, top + y, layout.width)))
    }
    return blocks
  }

  private static layout(value: unknown): PackLayout {
    const record: Readonly<Record<string, unknown>> = typeof value === 'object' && value !== null ? value as Readonly<Record<string, unknown>> : {}
    const size = (key: string): number => (typeof record[key] === 'number' ? record[key] : 0)
    return { kind: typeof record['kind'] === 'string' ? record['kind'] : 'rows', width: size('width'), height: size('height') }
  }
}
