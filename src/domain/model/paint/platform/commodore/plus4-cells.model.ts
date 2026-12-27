/**
 * The packed Plus/4 picture of WarpEngine Paint, for games that draw a picture cell by cell: the C64's packed picture
 * ({@link domain/model/paint/platform/commodore/c64-cells.model!C64Cells.packed}) with the TED's color tables, and its inverse.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { C64CellsDecoder } from '@/domain/model/paint/platform/commodore/c64-cells-decoder.model'
import { C64Cells } from '@/domain/model/paint/platform/commodore/c64-cells.model'
import { Plus4Decoder } from '@/domain/model/paint/platform/commodore/plus4-decoder.model'
import { Plus4Encoder } from '@/domain/model/paint/platform/commodore/plus4-encoder.model'
import type { DecodeJob } from '@/domain/model/paint/format/paint-codec.model'
import type { C64Colors } from '@/domain/model/paint/format/shared-colors.model'
import type { TedCell } from '@/domain/model/paint/platform/commodore/plus4-encoder.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

const CELL_BYTES = 8
const MOST_CELLS = 256
const TABLES = 3

/** Packs Plus/4 pictures and reads them back. */
export class Plus4Cells {
  /**
   * Encodes the first frame as a packed picture: the number of distinct cells (0 for 256), their 8 bitmap bytes each
   * in ascending order, then one run-length packed stream
   * ({@link domain/model/paint/platform/commodore/c64-cells.model!C64Cells.rle}) of every cell's dictionary index, its color codes
   * (the TED's screen) and its luminances (the attributes), cell by cell, row by row.
   *
   * @param sprite - The sprite (any multiple of the cell size).
   * @param colors - The shared colors ($FF15 as `background`, $FF16 as `d022`; multicolor only), TED attributes.
   * @returns The bytes.
   * @throws {@link domain/model/shared/message.model!DomainError} When a cell has too many colors, or there are more than 256 distinct cells.
   */
  public static packed(sprite: Sprite, colors: C64Colors): Uint8Array {
    const cells: TedCell[] = Plus4Encoder.cells(sprite, sprite.pixelRatio.width === 2, colors)
    const keys: string[] = cells.map((cell: TedCell) => Plus4Cells.key(cell.bitmap))
    const distinct: string[] = [...new Set(keys)].sort()
    if (distinct.length > MOST_CELLS) throw new DomainError(msg('The picture has {0} distinct cells; a packed picture holds 256.', distinct.length))
    const codes = new Map<string, number>(distinct.map((key: string, index: number) => [key, index]))
    const tables: number[] = [...keys.map((key: string) => codes.get(key) ?? 0), ...cells.map((cell: TedCell) => cell.screen), ...cells.map((cell: TedCell) => cell.attribute)]
    return Uint8Array.from([distinct.length & 0xff, ...distinct.flatMap((key: string) => key.split(',').map(Number)), ...C64Cells.rle(tables)])
  }

  /**
   * Reads a packed picture into the preset's canvas.
   *
   * @param job - The data, the shared colors ($FF15, $FF16) and the canvas.
   * @returns The picture.
   * @throws {@link domain/model/shared/message.model!DomainError} When the tables do not hold the canvas's cells.
   */
  public static unpacked(job: DecodeJob): PixelImage {
    const first: number = job.bytes[0] ?? 0
    const start: number = 1 + (first === 0 ? MOST_CELLS : first) * CELL_BYTES
    const cells: number = (job.size.width / (job.multicolor ? 4 : 8)) * (job.size.height / 8)
    const tables: number[] = C64CellsDecoder.unrle(job.bytes.subarray(start))
    if (tables.length !== cells * TABLES) throw new DomainError(msg('The packed tables hold {0} values; this preset\'s {1} cells need {2}.', tables.length, cells, cells * TABLES))
    const bitmap: number[] = tables.slice(0, cells).flatMap((index: number) => Array.from(job.bytes.subarray(1 + index * CELL_BYTES, 1 + (index + 1) * CELL_BYTES)))
    return Plus4Decoder.tables(job, job.multicolor, { bitmap: Uint8Array.from(bitmap), screen: Uint8Array.from(tables.slice(cells, 2 * cells)), attributes: Uint8Array.from(tables.slice(2 * cells)) })
  }

  private static key(bitmap: readonly number[]): string {
    return bitmap.map((value: number) => String(value).padStart(3, '0')).join(',')
  }
}
