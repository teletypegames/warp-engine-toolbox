/**
 * The C64 bitmap set: one picture a frame over a shared base, for a game that animates parts of a multicolor bitmap
 * by copying only the cells that change. It writes the base picture (`_base_bmp`, `_base_scr`, `_base_col`), for each
 * part and union the cells its frames change as runs (`_<name>_runs`: row, column, number of cells; 255 ends), and for
 * each frame of a part (`_<part><i>`) a bit mask over the part's cells and over each of its unions' cells, then the
 * frame's own cells, 8 bitmap bytes and a screen byte each. A frame with cells outside a union cannot be drawn over
 * it and has an empty mask there.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { BitmapSetCells } from '@/domain/model/paint/platform/commodore/c64-bitmap-set-cells.model'
import { BitmapSetups } from '@/domain/model/paint/platform/commodore/c64-bitmap-set-setup.model'
import type { SetCell } from '@/domain/model/paint/platform/commodore/c64-bitmap-set-cells.model'
import type { BitmapPart, BitmapSetup, FrameGroup } from '@/domain/model/paint/platform/commodore/c64-bitmap-set-setup.model'
import type { BitmapSetOptions } from '@/domain/model/paint/format/paint-codec.model'
import type { ExportDefine, LabeledBytes } from '@/domain/model/paint/format/export-wrapper.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

interface Union {
  readonly name: string
  readonly cells: readonly number[]
}

interface PartCells {
  readonly part: BitmapPart
  readonly own: readonly (readonly number[])[]
  readonly unions: readonly Union[]
}

/** Encodes C64 bitmap sets. */
export class C64BitmapSet {
  /**
   * Encodes a sprite as a bitmap set.
   *
   * @param sprite - The sprite (multicolor, one frame a pose).
   * @param job - The settings and the background (a hardware color).
   * @param label - The label the blocks are named after.
   * @returns The blocks: the base, the runs, the frames; each with the file it goes to.
   * @throws {@link domain/model/shared/message.model!DomainError} When the sprite does not fit the settings or the hardware.
   */
  public static encode(sprite: Sprite, job: { readonly options: BitmapSetOptions, readonly background: number }, label: string): LabeledBytes[] {
    if (sprite.pixelRatio.width !== 2 || sprite.width % 4 !== 0 || sprite.height % 8 !== 0) throw new DomainError(msg('A bitmap set needs a multicolor canvas of whole cells.'))
    const setup: BitmapSetup = BitmapSetups.read(job.options, { columns: sprite.width / 4, rows: sprite.height / 8, frames: sprite.frames.length })
    const frames: SetCell[][] = BitmapSetCells.of(sprite, setup.region, job.background + 1)
    const parts: PartCells[] = setup.parts.map((part: BitmapPart) => C64BitmapSet.part(part, frames, setup.base))
    C64BitmapSet.changing(parts)
    C64BitmapSet.apart(parts)
    const blocks: LabeledBytes[] = [
      ...C64BitmapSet.base(frames[setup.base] ?? []),
      ...parts.flatMap((part: PartCells) => part.unions.map((union: Union) => C64BitmapSet.runs(union, setup.region))),
      ...parts.flatMap((part: PartCells) => C64BitmapSet.frames(part, frames))
    ]
    C64BitmapSet.distinct(blocks)
    return C64BitmapSet.named(blocks, setup, label)
  }

  private static part(part: BitmapPart, frames: readonly SetCell[][], base: number): PartCells {
    const own: number[][] = part.frames.map((frame: number) => (frames[frame] ?? []).flatMap((cell: SetCell, at: number) => (cell.picture === frames[base]?.[at]?.picture ? [] : [at])))
    const union = (group: FrameGroup): Union => ({
      name: group.name,
      cells: [...new Set(group.frames.flatMap((frame: number) => own[part.frames.indexOf(frame)] ?? []))].sort((a: number, b: number) => a - b)
    })
    return { part, own, unions: [part, ...part.unions].map(union) }
  }

  private static changing(parts: readonly PartCells[]): void {
    const still: PartCells | undefined = parts.find((part: PartCells) => part.unions[0]?.cells.length === 0)
    if (still !== undefined) throw new DomainError(msg('The part {0} changes no cell of the base frame.', still.part.name))
  }

  private static distinct(blocks: readonly LabeledBytes[]): void {
    const twice: LabeledBytes | undefined = blocks.find((block: LabeledBytes, at: number) => blocks.findIndex((other: LabeledBytes) => other.label === block.label) !== at)
    if (twice !== undefined) throw new DomainError(msg('The name {0} is used twice or is reserved.', twice.label))
  }

  private static apart(parts: readonly PartCells[]): void {
    const taken = new Map<number, string>()
    for (const part of parts) {
      for (const cell of part.unions[0]?.cells ?? []) {
        const other: string | undefined = taken.get(cell)
        if (other !== undefined) throw new DomainError(msg('The parts {0} and {1} change the same cell; parts must not overlap.', other, part.part.name))
        taken.set(cell, part.part.name)
      }
    }
  }

  private static base(cells: readonly SetCell[]): LabeledBytes[] {
    return [
      { label: 'base_bmp', bytes: Uint8Array.from(cells.flatMap((cell: SetCell) => cell.bitmap)) },
      { label: 'base_scr', bytes: Uint8Array.from(cells, (cell: SetCell) => cell.screen) },
      { label: 'base_col', bytes: Uint8Array.from(cells, (cell: SetCell) => cell.color) }
    ]
  }

  private static runs(union: Union, region: BitmapSetup['region']): LabeledBytes {
    const out: number[] = []
    union.cells.forEach((cell: number, at: number) => {
      const follows: boolean = at > 0 && union.cells[at - 1] === cell - 1 && cell % region.width !== 0
      if (follows) out[out.length - 1] = (out[out.length - 1] ?? 0) + 1
      else out.push(region.row + Math.floor(cell / region.width), region.column + cell % region.width, 1)
    })
    const name: string = union.name.toUpperCase()
    const defines: ExportDefine[] = [{ name: `${name}_CELLS`, value: union.cells.length }, { name: `${name}_MASK`, value: Math.ceil(union.cells.length / 8) }]
    return { label: `${union.name}_runs`, bytes: Uint8Array.from([...out, 255]), defines }
  }

  private static frames(part: PartCells, frames: readonly SetCell[][]): LabeledBytes[] {
    return part.part.frames.map((frame: number, index: number) => {
      const own: readonly number[] = part.own[index] ?? []
      const cells: number[] = own.flatMap((at: number) => [...(frames[frame]?.[at]?.bitmap ?? []), frames[frame]?.[at]?.screen ?? 0])
      const bytes: Uint8Array = Uint8Array.from([...part.unions.flatMap((union: Union) => C64BitmapSet.mask(union, own)), ...cells])
      const defines: ExportDefine[] = index === 0 ? [{ name: `${part.part.name.toUpperCase()}_FRAMES`, value: part.part.frames.length }] : []
      return { label: `${part.part.name}${String(index)}`, bytes, defines }
    })
  }

  private static mask(union: Union, own: readonly number[]): number[] {
    const out: number[] = Array.from({ length: Math.ceil(union.cells.length / 8) }, () => 0)
    const fits: boolean = own.every((cell: number) => union.cells.includes(cell))
    union.cells.forEach((cell: number, bit: number) => {
      if (fits && own.includes(cell)) out[bit >> 3] = (out[bit >> 3] ?? 0) | (1 << (bit & 7))
    })
    return out
  }

  private static named(blocks: readonly LabeledBytes[], setup: BitmapSetup, label: string): LabeledBytes[] {
    const unknown: string | undefined = [...setup.files.keys()].find((name: string) => !blocks.some((block: LabeledBytes) => block.label === name))
    if (unknown !== undefined) throw new DomainError(msg('The bitmap set cannot read its setting {0}: {1}', 'files', unknown))
    return blocks.map((block: LabeledBytes) => {
      const file: string | undefined = setup.files.get(block.label)
      const defines: ExportDefine[] = (block.defines ?? []).map((define: ExportDefine) => ({ ...define, name: `${label.toUpperCase()}_${define.name}` }))
      return { label: `${label}_${block.label}`, bytes: block.bytes, defines, ...(file === undefined ? {} : { file }) }
    })
  }
}
