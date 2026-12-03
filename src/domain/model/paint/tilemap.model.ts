/**
 * A background as tiles and a map: the image cut into 8×8 tiles, each distinct tile once (mirrored copies are not
 * merged), the map the tile number of every cell. TIC-80 writes the tiles into the cart's TILES and the map into its
 * MAP; the C64 writes a character set, a screen and a color map.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'

/** A background cut into tiles. */
export interface Tilemap {
  /** The distinct tiles, each 64 palette indexes row by row. */
  readonly tiles: readonly Uint32Array[]
  /** The tile number (from 0) of every cell, row by row. */
  readonly map: readonly number[]
  /** Cells across. */
  readonly columns: number
  /** Cells down. */
  readonly rows: number
}

/** Cuts backgrounds into tiles. */
export class Tilemaps {
  /**
   * Cuts an image into 8×8 tiles.
   *
   * @param pixels - The palette indexes.
   * @param size - The image size (multiples of 8).
   * @param size.width - The width in pixels.
   * @param size.height - The height in pixels.
   * @param limit - The most distinct tiles there is room for.
   * @returns The tiles and the map.
   * @throws {@link domain/model/shared/message.model!DomainError} When the size is no multiple of 8 or there are more distinct tiles than the limit.
   */
  public static build(pixels: Uint32Array, size: { readonly width: number, readonly height: number }, limit: number): Tilemap {
    if (size.width % 8 !== 0 || size.height % 8 !== 0) throw new DomainError(msg('A background is a multiple of 8 pixels wide and tall; this one is {0}×{1}.', size.width, size.height))
    const [columns, rows] = [size.width / 8, size.height / 8]
    const seen: Map<string, number> = new Map<string, number>()
    const tiles: Uint32Array[] = []
    const map: number[] = []
    for (let cell = 0; cell < columns * rows; cell++) {
      const tile: Uint32Array = Tilemaps.tile(pixels, size.width, { x: (cell % columns) * 8, y: Math.floor(cell / columns) * 8 })
      const key: string = tile.join(',')
      if (!seen.has(key)) seen.set(key, tiles.push(tile) - 1)
      map.push(seen.get(key) ?? 0)
    }
    if (tiles.length > limit) throw new DomainError(msg('The background has {0} different 8×8 tiles; there is room for {1}. Use fewer different tiles, or start them earlier.', tiles.length, limit))
    return { tiles, map, columns, rows }
  }

  private static tile(pixels: Uint32Array, width: number, at: { readonly x: number, readonly y: number }): Uint32Array {
    const tile: Uint32Array = new Uint32Array(64)
    for (let row = 0; row < 8; row++) tile.set(pixels.subarray((at.y + row) * width + at.x, (at.y + row) * width + at.x + 8), row * 8)
    return tile
  }
}
