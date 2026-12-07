/**
 * The checks of a TIC-80 background export: the tiles it really takes (its distinct tiles from the first one, a number
 * known only after it is cut), the tiles and map cells already in the cart there that it would overwrite (drawn in
 * TIC-80, or edited since the last export), and the map area a moved or resized background leaves behind.
 *
 * @module
 */
import { Tic80Carts } from '@/domain/model/paint/platform/tic80/tic80-cart.model'
import { Tic80Maps } from '@/domain/model/paint/platform/tic80/tic80-map.model'
import type { Tic80Place } from '@/domain/model/paint/platform/tic80/tic80-cart.model'
import type { MapPlace } from '@/domain/model/paint/platform/tic80/tic80-map.model'
import type { Sprite, SpriteProperty } from '@/domain/model/paint/sprite/sprite.model'

/** The cells a background takes on the map. */
export interface MapArea extends MapPlace {
  /** Cells across. */
  readonly columns: number
  /** Cells down. */
  readonly rows: number
}

/** What a background export would overwrite or leave behind. */
export interface BackgroundCheck {
  /** Tiles in the new range that hold something the last export did not write (drawn in TIC-80, or another's). */
  readonly foreign: readonly number[]
  /** `true` when the tiles the last export wrote changed in the cart since. */
  readonly tilesEdited: boolean
  /** `true` when the map cells the last export wrote changed in the cart since. */
  readonly mapEdited: boolean
  /** The map area of the last export when this one goes elsewhere: its cells stay in the cart. */
  readonly leftBehind: MapArea | null
}

/** What {@link Tic80Backgrounds.check} compares. */
export interface BackgroundCheckInput {
  /** The background's properties as the last export left them. */
  readonly properties: Readonly<Record<string, SpriteProperty>>
  /** The tiles the export would take now. */
  readonly tiles: readonly number[]
  /** The map area it would take now. */
  readonly area: MapArea
  /** The cart's TILES rows. */
  readonly tileRows: ReadonlyMap<number, string>
  /** The cart's MAP rows. */
  readonly mapRows: ReadonlyMap<number, string>
}

const EMPTY_TILE: string = '0'.repeat(64)

/** The rules of TIC-80 background exports. */
export class Tic80Backgrounds {
  /** The property that keeps how many tiles the last export took. */
  public static readonly TILES: string = 'warpengine.tic80.tiles'
  /** The property that keeps the map area of the last export (`x,y,columns,rows`). */
  public static readonly MAP_AREA: string = 'warpengine.tic80.mapArea'
  /** The property that keeps the hash of the map cells the last export wrote. */
  public static readonly MAP_HASH: string = 'warpengine.tic80.mapHash'
  /** The property that keeps the hash of the tiles the last export wrote (shared with sprites). */
  public static readonly TILE_HASH: string = 'warpengine.tic80.hash'

  /**
   * The tiles a sprite takes in the cart: a background its distinct tiles from the first one (as many as the last
   * export wrote), any other sprite its frames' tiles.
   *
   * @param sprite - The sprite.
   * @param place - Its place.
   * @returns The tile indexes.
   */
  public static occupied(sprite: Sprite, place: Tic80Place): number[] {
    if (sprite.properties['warpengine.tic80.map'] === undefined) return Tic80Carts.ids(sprite, place)
    const count: SpriteProperty | undefined = sprite.properties[Tic80Backgrounds.TILES]
    return Tic80Backgrounds.range(place.tile, typeof count === 'number' ? count : 0)
  }

  /**
   * The tile indexes from a first one.
   *
   * @param first - The first tile.
   * @param count - How many.
   * @returns The indexes.
   */
  public static range(first: number, count: number): number[] {
    return Array.from({ length: count }, (_unused: unknown, index: number) => first + index)
  }

  /**
   * Compares the cart with what the last export wrote and what this one would write.
   *
   * @param input - The properties, the new tiles and area, and the cart's rows.
   * @returns What would be overwritten or left behind.
   */
  public static check(input: BackgroundCheckInput): BackgroundCheck {
    const before: Tic80Place | null = Tic80Carts.parsePlace(input.properties['warpengine.tic80.place'])
    const count: SpriteProperty | undefined = input.properties[Tic80Backgrounds.TILES]
    const written: number[] = before === null || typeof count !== 'number' ? [] : Tic80Backgrounds.range(before.tile, count)
    const area: MapArea | null = Tic80Backgrounds.parseArea(input.properties[Tic80Backgrounds.MAP_AREA])
    return {
      foreign: input.tiles.filter((tile: number) => !written.includes(tile) && /[^0]/.test(input.tileRows.get(tile) ?? '')),
      tilesEdited: Tic80Backgrounds.differs(input.properties[Tic80Backgrounds.TILE_HASH], written.length === 0 ? null : Tic80Backgrounds.tileHash(input.tileRows, written)),
      mapEdited: Tic80Backgrounds.differs(input.properties[Tic80Backgrounds.MAP_HASH], area === null ? null : Tic80Backgrounds.mapHash(input.mapRows, area)),
      leftBehind: area !== null && Tic80Backgrounds.formatArea(area) !== Tic80Backgrounds.formatArea(input.area) ? area : null
    }
  }

  /**
   * The hash of tile rows, an absent row read as an empty tile.
   *
   * @param rows - The TILES rows.
   * @param tiles - The tiles hashed.
   * @returns The hash.
   */
  public static tileHash(rows: ReadonlyMap<number, string>, tiles: readonly number[]): string {
    return Tic80Carts.hash(new Map(tiles.map((tile: number) => [tile, rows.get(tile) ?? EMPTY_TILE])), tiles)
  }

  /**
   * The hash of the map cells of an area, an absent row read as empty cells.
   *
   * @param rows - The MAP rows.
   * @param area - The area.
   * @returns The hash.
   */
  public static mapHash(rows: ReadonlyMap<number, string>, area: MapArea): string {
    const lines: number[] = Tic80Backgrounds.range(area.y, area.rows)
    const cells = new Map<number, string>(lines.map((row: number) => [row, (rows.get(row) ?? '0'.repeat(Tic80Maps.ROW_LENGTH)).slice(area.x * 2, (area.x + area.columns) * 2)]))
    return Tic80Carts.hash(cells, lines)
  }

  /**
   * Writes a map area as `x,y,columns,rows`.
   *
   * @param area - The area.
   * @returns The text.
   */
  public static formatArea(area: MapArea): string {
    return [area.x, area.y, area.columns, area.rows].map(String).join(',')
  }

  /**
   * Reads a map area written as `x,y,columns,rows`.
   *
   * @param text - The property's text.
   * @returns The area, or `null` when the text is none.
   */
  public static parseArea(text: unknown): MapArea | null {
    const match: RegExpExecArray | null = typeof text === 'string' ? /^(\d{1,3}),(\d{1,3}),(\d{1,3}),(\d{1,3})$/.exec(text) : null
    return match === null ? null : { x: Number(match[1]), y: Number(match[2]), columns: Number(match[3]), rows: Number(match[4]) }
  }

  private static differs(stored: SpriteProperty | undefined, now: string | null): boolean {
    return typeof stored === 'string' && now !== null && stored !== now
  }
}
