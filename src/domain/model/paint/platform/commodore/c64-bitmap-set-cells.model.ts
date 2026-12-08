/**
 * The cells of a C64 multicolor bitmap set: every frame's cells of the region, encoded so that a cell keeps one color
 * RAM value through all the frames (color RAM exists once; a game that swaps bitmaps and screens never rewrites it).
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { Composite } from '@/domain/model/paint/sprite/composite.model'
import type { BitmapSetup } from '@/domain/model/paint/platform/commodore/c64-bitmap-set-setup.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** One cell of one frame. */
export interface SetCell {
  /** The pixels as one text, equal for equal pictures. */
  readonly picture: string
  /** The 8 bitmap bytes. */
  readonly bitmap: readonly number[]
  /** The screen byte: %01 in the high nibble, %10 in the low one. */
  readonly screen: number
  /** The color RAM value, the same in every frame. */
  readonly color: number
}

/** Encodes the cells of a bitmap set. */
export class BitmapSetCells {
  /**
   * Encodes every frame's cells of the region.
   *
   * @param sprite - The sprite (multicolor).
   * @param region - The cells to take.
   * @param background - The background's palette index.
   * @returns Per frame, the cells of the region row by row.
   * @throws {@link domain/model/shared/message.model!DomainError} When a cell has too many colors, or no color can
   *   stay in color RAM through all frames.
   */
  public static of(sprite: Sprite, region: BitmapSetup['region'], background: number): SetCell[][] {
    const frames: Uint32Array[] = sprite.frames.map((_frame: unknown, frame: number) => Composite.values(sprite, frame).map((index: number) => (index === 0 ? background : index)))
    const out: SetCell[][] = frames.map(() => [])
    for (let at = 0; at < region.width * region.height; at++) {
      const x: number = (region.column + at % region.width) * 4
      const y: number = (region.row + Math.floor(at / region.width)) * 8
      const pictures: number[][] = frames.map((pixels: Uint32Array) => Array.from({ length: 32 }, (_unused: unknown, pixel: number) => pixels[(y + Math.floor(pixel / 4)) * sprite.width + x + pixel % 4] ?? background))
      const colors: number[][] = pictures.map((picture: number[]) => [...new Set(picture)].filter((index: number) => index !== background).sort((a: number, b: number) => a - b))
      const fixed: number = BitmapSetCells.fixed(colors, pictures, { x, y })
      pictures.forEach((picture: number[], frame: number) => out[frame]?.push(BitmapSetCells.cell(picture, colors[frame] ?? [], { fixed, background })))
    }
    return out
  }

  private static fixed(colors: readonly number[][], pictures: readonly number[][], place: { readonly x: number, readonly y: number }): number {
    const many: number = colors.findIndex((used: number[]) => used.length > 3)
    if (many >= 0) throw new DomainError(msg('The cell at {0},{1} of frame {2} has more colors than the mode allows.', place.x, place.y, many + 1))
    const full: number[][] = colors.filter((used: number[]) => used.length === 3)
    const every: number[] = [...new Set(colors.flat())].sort((a: number, b: number) => a - b)
    const candidates: number[] = every.filter((index: number) => full.every((used: number[]) => used.includes(index)))
    if (full.length > 0 && candidates.length === 0) {
      const frames: string = colors.flatMap((used: number[], frame: number) => (used.length === 3 ? [frame + 1] : [])).join(', ')
      throw new DomainError(msg('The cell at {0},{1} has no color that can stay in color RAM through frames {2}.', place.x, place.y, frames))
    }
    const all: number[] = pictures.flat()
    const count = (index: number): number => all.filter((value: number) => value === index).length
    return [...candidates].sort((a: number, b: number) => count(b) - count(a))[0] ?? 0
  }

  private static cell(picture: readonly number[], used: readonly number[], shared: { readonly fixed: number, readonly background: number }): SetCell {
    const [first, second] = used.filter((index: number) => index !== shared.fixed)
    const code = (index: number): number => (index === shared.background ? 0 : index === shared.fixed ? 3 : index === first ? 1 : 2)
    const bitmap: number[] = Array.from({ length: 8 }, (_unused: unknown, row: number) => picture.slice(row * 4, row * 4 + 4).reduce((byte: number, index: number) => (byte << 2) | code(index), 0))
    const hardware = (index: number | undefined): number => Math.max(0, (index ?? 1) - 1)
    return { picture: picture.join(','), bitmap, screen: (hardware(first) << 4) | hardware(second), color: hardware(shared.fixed === 0 ? undefined : shared.fixed) }
  }
}
