/**
 * A TIC-80 background as the cart holds it: its distinct tiles as TILES rows from a first tile, and its cells in the
 * MAP section (240 cells a row, one byte a cell, each byte written with its two hex digits swapped, as TIC-80 writes
 * them) at a position on the map; the other cells of the map are kept.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import type { Tilemap } from '@/domain/model/paint/format/tilemap.model'

/** The map's width in cells. */
const MAP_WIDTH = 240
/** The map's height in cells. */
const MAP_HEIGHT = 136

/** Where a background's cells go on the map. */
export interface MapPlace {
  /** The left cell. */
  readonly x: number
  /** The top cell. */
  readonly y: number
}

/** Writes backgrounds into a text cart. */
export class Tic80Maps {
  /** The hex digits of a MAP row. */
  public static readonly ROW_LENGTH: number = MAP_WIDTH * 2

  /**
   * The background's tiles as TILES rows.
   *
   * @param tilemap - The background's tiles and map.
   * @param first - The tile the first one goes to.
   * @returns The rows by tile index.
   */
  public static tileRows(tilemap: Tilemap, first: number): Map<number, string> {
    return new Map(tilemap.tiles.map((tile: Uint32Array, index: number) => [first + index, Array.from(tile, (value: number) => Math.max(0, Math.min(15, value - 1)).toString(16)).join('')]))
  }

  /**
   * The MAP rows with the background's cells set, every other cell kept.
   *
   * @param current - The MAP section's rows as the cart has them.
   * @param tilemap - The background.
   * @param at - Where its top-left cell goes, and the tile its first tile went to.
   * @returns The changed rows by row index.
   * @throws {@link domain/model/shared/message.model!DomainError} When the background does not fit on the map there.
   */
  public static mapRows(current: ReadonlyMap<number, string>, tilemap: Tilemap, at: MapPlace & { readonly first: number }): Map<number, string> {
    if (at.x + tilemap.columns > MAP_WIDTH || at.y + tilemap.rows > MAP_HEIGHT) throw new DomainError(msg('The background does not fit on the map from cell {0},{1}.', at.x, at.y))
    const rows: Map<number, string> = new Map<number, string>()
    for (let row = 0; row < tilemap.rows; row++) {
      const cells: string[] = (current.get(at.y + row) ?? '0'.repeat(Tic80Maps.ROW_LENGTH)).match(/../g) ?? []
      for (let column = 0; column < tilemap.columns; column++) cells[at.x + column] = Tic80Maps.cell(at.first + (tilemap.map[row * tilemap.columns + column] ?? 0))
      rows.set(at.y + row, cells.join(''))
    }
    return rows
  }

  /**
   * Reads a map position written as `x,y`.
   *
   * @param text - The property's text.
   * @returns The position, or `null` when the text is no position.
   */
  public static parsePlace(text: unknown): MapPlace | null {
    const match: RegExpExecArray | null = typeof text === 'string' ? /^(\d{1,3}),(\d{1,3})$/.exec(text) : null
    return match === null ? null : { x: Number(match[1]), y: Number(match[2]) }
  }

  private static cell(tile: number): string {
    const hex: string = (tile & 0xff).toString(16).padStart(2, '0')
    return `${hex.charAt(1)}${hex.charAt(0)}`
  }
}
