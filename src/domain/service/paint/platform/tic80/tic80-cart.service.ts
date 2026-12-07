/**
 * A project's TIC-80 text carts: finding them, reading a sprite's rows before an export (and whether they changed in
 * TIC-80 since the last one), the other sprites whose tiles overlap, and writing tiles, or a background's tiles and
 * map, into a cart.
 *
 * @module
 */
import { AsepriteReader } from '@/domain/model/paint/file/aseprite-reader.model'
import { Composite } from '@/domain/model/paint/sprite/composite.model'
import { Tic80Carts } from '@/domain/model/paint/platform/tic80/tic80-cart.model'
import { Tic80Backgrounds } from '@/domain/model/paint/platform/tic80/tic80-background.model'
import { Tic80Maps } from '@/domain/model/paint/platform/tic80/tic80-map.model'
import { Tilemaps } from '@/domain/model/paint/format/tilemap.model'
import { FilePath } from '@/domain/model/shared/path.model'
import type { AsepriteFile } from '@/domain/model/paint/file/aseprite-reader.model'
import type { BackgroundCheck, MapArea } from '@/domain/model/paint/platform/tic80/tic80-background.model'
import type { MapPlace } from '@/domain/model/paint/platform/tic80/tic80-map.model'
import type { Tilemap } from '@/domain/model/paint/format/tilemap.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { Tic80Place } from '@/domain/model/paint/platform/tic80/tic80-cart.model'
import type { CompressionRepository } from '@/domain/repository/paint/compression.repository'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'

/** The sprite property holding the hash of the cart rows the last export wrote. */
export const TIC80_HASH = 'warpengine.tic80.hash'

/** What a TIC-80 export found in the cart before writing. */
export interface CartState {
  /** The rows of the sprite's section. */
  readonly rows: ReadonlyMap<number, string>
  /** `true` when the sprite's rows are not what the last export wrote (edited in TIC-80). */
  readonly changed: boolean
}

/** What a background export wrote into the cart. */
export interface MapWritten {
  /** How many distinct tiles it took. */
  readonly tiles: number
  /** The hash of the written tile rows. */
  readonly hash: string
  /** The map cells it took. */
  readonly area: MapArea
  /** The hash of the written map cells. */
  readonly mapHash: string
}

/** What a background export would take and find, before writing. */
export interface BackgroundPlan {
  /** The tiles it would take. */
  readonly tiles: readonly number[]
  /** The map cells it would take. */
  readonly area: MapArea
  /** What of the cart it would overwrite or leave behind. */
  readonly check: BackgroundCheck
}

/** Reads and writes a project's TIC-80 carts. */
export class Tic80CartService {
  /**
   * Creates the service.
   *
   * @param files - Reads and writes the project's files.
   * @param compression - The zlib of the PNG and Aseprite files.
   */
  public constructor(private readonly files: FileSystemRepository, private readonly compression: CompressionRepository) {}

  /**
   * The project's text carts: the `.lua` files with a section of tiles, sprites or palette.
   *
   * @param folder - The project folder.
   * @returns Their absolute paths.
   */
  public async carts(folder: string): Promise<string[]> {
    const paths: string[] = await this.files.find({ folder, include: '**/*.lua', exclude: null, limit: 200 })
    const found: string[] = []
    for (const path of paths) {
      if (/^-- <(TILES|SPRITES|PALETTE)\d*>$/m.test((await this.files.readText(path)) ?? '')) found.push(path)
    }
    return found
  }

  /**
   * Reads the cart before an export and tells whether the sprite's rows changed since the last one.
   *
   * @param sprite - The sprite.
   * @param place - Its place.
   * @param cart - The cart's absolute path.
   * @returns The rows and whether they changed.
   */
  public async cartState(sprite: Sprite, place: Tic80Place, cart: string): Promise<CartState> {
    const rows: Map<number, string> = Tic80Carts.read((await this.files.readText(cart)) ?? '', Tic80Carts.section(place))
    const last: unknown = sprite.properties[TIC80_HASH]
    return { rows, changed: typeof last === 'string' && last !== Tic80Carts.hash(rows, Tic80Carts.ids(sprite, place)) }
  }

  /**
   * The other sprites of the project whose tiles overlap this one's.
   *
   * @param folder - The project folder.
   * @param sprite - The sprite.
   * @param path - Its own file (left out).
   * @returns The overlapping files' names.
   */
  public async overlaps(folder: string, sprite: Sprite, path: string): Promise<string[]> {
    const place: Tic80Place | null = Tic80Carts.parsePlace(sprite.properties['warpengine.tic80.place'])
    if (place === null) return []
    const mine: Set<number> = new Set<number>(Tic80Backgrounds.occupied(sprite, place))
    const names: string[] = []
    for (const other of await this.files.find({ folder, include: '**/*.{aseprite,ase}', exclude: null, limit: 500 })) {
      if (other !== path && this.clashes(await this.read(other), place, mine)) names.push(FilePath.relative(folder, other))
    }
    return names
  }

  /**
   * Writes the sprite's tiles into the cart.
   *
   * @param sprite - The sprite.
   * @param place - Its place.
   * @param cart - The cart's absolute path.
   * @returns The hash of the written rows, for the sprite's properties.
   */
  public async writeTic80(sprite: Sprite, place: Tic80Place, cart: string): Promise<string> {
    const lua: string = (await this.files.readText(cart)) ?? ''
    const written: string = Tic80Carts.write(lua, Tic80Carts.section(place), Tic80Carts.rows(sprite, place))
    await this.files.writeText(cart, written)
    return Tic80Carts.hash(Tic80Carts.read(written, Tic80Carts.section(place)), Tic80Carts.ids(sprite, place))
  }

  /**
   * Reads the cart before a background export: the tiles and the map area it would take, and what of the cart it
   * would overwrite or leave behind.
   *
   * @param sprite - The background, its properties as the last export left them.
   * @param place - The first tile (and its section) and the map position.
   * @param cart - The cart's absolute path.
   * @returns The tiles, the area and the check.
   * @throws {@link domain/model/shared/message.model!DomainError} When the tiles do not fit from the first tile.
   */
  public async backgroundCheck(sprite: Sprite, place: Tic80Place & { readonly map: MapPlace }, cart: string): Promise<BackgroundPlan> {
    const tilemap: Tilemap = Tilemaps.build(Composite.values(sprite, 0), sprite, 256 - place.tile)
    const lua: string = (await this.files.readText(cart)) ?? ''
    const tiles: number[] = Tic80Backgrounds.range(place.tile, tilemap.tiles.length)
    const area: MapArea = { ...place.map, columns: tilemap.columns, rows: tilemap.rows }
    const check: BackgroundCheck = Tic80Backgrounds.check({ properties: sprite.properties, tiles, area, tileRows: Tic80Carts.read(lua, Tic80Carts.section(place)), mapRows: Tic80Carts.read(lua, 'MAP', Tic80Maps.ROW_LENGTH) })
    return { tiles, area, check }
  }

  /**
   * Writes a background into the cart: its distinct tiles into TILES from a first tile, its cells into MAP at a
   * position; the other rows and cells stay.
   *
   * @param sprite - The background.
   * @param place - The first tile (and its section) and the map position.
   * @param cart - The cart's absolute path.
   * @returns How many tiles it took, the map area, and the hashes of the written tiles and cells.
   * @throws {@link domain/model/shared/message.model!DomainError} When the tiles do not fit from the first tile, or the map does not fit.
   */
  public async writeTic80Map(sprite: Sprite, place: Tic80Place & { readonly map: MapPlace }, cart: string): Promise<MapWritten> {
    const tilemap: Tilemap = Tilemaps.build(Composite.values(sprite, 0), sprite, 256 - place.tile)
    const lua: string = (await this.files.readText(cart)) ?? ''
    const tiles: Map<number, string> = Tic80Maps.tileRows(tilemap, place.tile)
    const withTiles: string = Tic80Carts.write(lua, Tic80Carts.section(place), tiles)
    const mapRows: Map<number, string> = Tic80Maps.mapRows(Tic80Carts.read(withTiles, 'MAP', Tic80Maps.ROW_LENGTH), tilemap, { ...place.map, first: place.tile })
    await this.files.writeText(cart, Tic80Carts.write(withTiles, 'MAP', mapRows, Tic80Maps.ROW_LENGTH))
    const area: MapArea = { ...place.map, columns: tilemap.columns, rows: tilemap.rows }
    return { tiles: tilemap.tiles.length, hash: Tic80Backgrounds.tileHash(tiles, [...tiles.keys()]), area, mapHash: Tic80Backgrounds.mapHash(mapRows, area) }
  }

  private clashes(file: AsepriteFile | null, place: Tic80Place, mine: ReadonlySet<number>): boolean {
    if (file === null) return false
    const other: Tic80Place | null = Tic80Carts.parsePlace(file.sprite.properties['warpengine.tic80.place'])
    if (other === null || Tic80Carts.section(other) !== Tic80Carts.section(place)) return false
    try {
      return Tic80Backgrounds.occupied(file.sprite, other).some((id: number) => mine.has(id))
    } catch {
      return false
    }
  }

  private async read(path: string): Promise<AsepriteFile | null> {
    try {
      return AsepriteReader.read(await this.files.readBytes(path), (bytes: Uint8Array) => this.compression.inflate(bytes))
    } catch {
      return null
    }
  }
}
