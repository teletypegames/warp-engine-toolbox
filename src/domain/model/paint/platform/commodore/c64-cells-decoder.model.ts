/**
 * The inverse of {@link domain/model/paint/platform/commodore/c64-cells.model!C64Cells}: a packed picture (the dictionary of distinct
 * cells and the run-length packed tables) and a cell figure (its size, then every cell with its own colors and
 * see-through pixels) read back into palette indexes.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { C64Decoder } from '@/domain/model/paint/platform/commodore/c64-decoder.model'
import type { DecodeJob } from '@/domain/model/paint/format/paint-codec.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'

/** One cell of a figure, as read. */
interface FigureCell {
  readonly kind: number
  readonly mask: readonly number[]
  readonly bitmap: readonly number[]
  readonly pair: number
  readonly third: number
}

/** Reads the cell formats back into pictures. */
export class C64CellsDecoder {
  /**
   * Reads a packed picture into the preset's canvas.
   *
   * @param job - The data, the shared colors (the background) and the canvas.
   * @returns The picture.
   * @throws {@link domain/model/shared/message.model!DomainError} When the tables do not hold the canvas's cells.
   */
  public static packed(job: DecodeJob): PixelImage {
    const first: number = job.bytes[0] ?? 0
    const count: number = first === 0 ? 256 : first
    const dictionary: Uint8Array = job.bytes.subarray(1, 1 + count * 8)
    const [cellWidth, perCell] = job.multicolor ? [4, 3] : [8, 2]
    const cells: number = (job.size.width / cellWidth) * (job.size.height / 8)
    const tables: number[] = C64CellsDecoder.unrle(job.bytes.subarray(1 + count * 8))
    if (tables.length !== cells * perCell) throw new DomainError(msg('The packed tables hold {0} values; this preset\'s {1} cells need {2}.', tables.length, cells, cells * perCell))
    const bitmap: Uint8Array = Uint8Array.from(tables.slice(0, cells).flatMap((index: number) => Array.from(dictionary.subarray(index * 8, index * 8 + 8))))
    const background: number = job.colors.background + 1
    return C64Decoder.cells({ size: job.size, cellWidth, bitmap, bits: job.multicolor ? 2 : 1 }, (cell: number, bits: number) => {
      const pair: number = tables[cells + cell] ?? 0
      const colors: number[] = job.multicolor ? [background, (pair >> 4) + 1, (pair & 0x0f) + 1, ((tables[2 * cells + cell] ?? 0) & 0x0f) + 1] : [(pair & 0x0f) + 1, (pair >> 4) + 1]
      return colors[bits] ?? background
    })
  }

  /**
   * Reads a cell figure; its canvas is the size it names.
   *
   * @param job - The data and whether the figure is multicolor.
   * @returns The picture.
   * @throws {@link domain/model/shared/message.model!DomainError} When a cell's kind is unknown or the data ends early or goes on.
   */
  public static figure(job: DecodeJob): PixelImage {
    const [columns, rows] = [job.bytes[0] ?? 0, job.bytes[1] ?? 0]
    const cellWidth: number = job.multicolor ? 4 : 8
    const cells: FigureCell[] = []
    let at = 2
    for (let cell = 0; cell < columns * rows; cell++) {
      const read: { readonly cell: FigureCell, readonly next: number } = C64CellsDecoder.figureCell(job.bytes, at, job.multicolor)
      cells.push(read.cell)
      at = read.next
    }
    if (at !== job.bytes.length) throw new DomainError(msg('The figure data has {0} bytes; its {1} cells take {2}.', job.bytes.length, columns * rows, at))
    const bitmap: Uint8Array = Uint8Array.from(cells.flatMap((cell: FigureCell) => cell.bitmap))
    return C64Decoder.cells({ size: { width: columns * cellWidth, height: rows * 8 }, cellWidth, bitmap, bits: job.multicolor ? 2 : 1 }, (index: number, bits: number, place: { readonly x: number, readonly y: number }) => {
      const cell: FigureCell | undefined = cells[index]
      return cell === undefined ? 0 : C64CellsDecoder.figurePixel(cell, bits, { opaque: ((cell.mask[place.y] ?? 0) >> (7 - place.x)) & 1, multicolor: job.multicolor })
    })
  }

  /**
   * Unpacks the run-length packing of {@link domain/model/paint/platform/commodore/c64-cells.model!C64Cells.rle}.
   *
   * @param bytes - The packed bytes.
   * @returns The values.
   * @throws {@link domain/model/shared/message.model!DomainError} When a literal run goes past the end.
   */
  public static unrle(bytes: Uint8Array): number[] {
    const out: number[] = []
    for (let at = 0; at < bytes.length;) {
      const head: number = bytes[at] ?? 0
      if (head >= 0x80) {
        out.push(...Array.from({ length: head - 0x7d }, () => bytes[at + 1] ?? 0))
        at += 2
        continue
      }
      if (at + 1 + head + 1 > bytes.length) throw new DomainError(msg('The packed tables end inside a run.'))
      out.push(...Array.from(bytes.subarray(at + 1, at + 2 + head)))
      at += head + 2
    }
    return out
  }

  private static figureCell(bytes: Uint8Array, at: number, multicolor: boolean): { readonly cell: FigureCell, readonly next: number } {
    const kind: number = bytes[at] ?? -1
    const take = (from: number, count: number): number[] => Array.from(bytes.subarray(from, from + count))
    const byte = (offset: number): number => bytes[at + offset] ?? 0
    if (kind === 0) return { cell: { kind, mask: [], bitmap: Array.from({ length: 8 }, () => 0), pair: 0, third: 0 }, next: at + 1 }
    if (kind === 1 && multicolor) return { cell: { kind, mask: [], bitmap: take(at + 1, 8), pair: byte(9), third: byte(10) }, next: at + 11 }
    if (kind === 1) return { cell: { kind, mask: [], bitmap: take(at + 1, 8), pair: byte(9), third: 0 }, next: at + 10 }
    if (kind === 2 && !multicolor) return { cell: { kind, mask: take(at + 1, 8), bitmap: take(at + 9, 8), pair: byte(17), third: 0 }, next: at + 18 }
    throw new DomainError(msg('The figure data has an unknown cell kind {0} at byte {1}.', kind, at))
  }

  private static figurePixel(cell: FigureCell, bits: number, see: { readonly opaque: number, readonly multicolor: boolean }): number {
    const [high, low] = [(cell.pair >> 4) + 1, (cell.pair & 0x0f) + 1]
    if (cell.kind === 0 || (cell.kind === 2 && see.opaque === 0)) return 0
    const colors: number[] = see.multicolor ? [0, high, low, (cell.third & 0x0f) + 1] : [low, high]
    return colors[bits] ?? 0
  }
}
