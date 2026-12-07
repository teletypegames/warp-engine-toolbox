/**
 * Exporting a WarpEngine Paint sprite into the game's own format: TIC-80 tiles into a text cart (only the sprite's
 * own tiles, refusing an overlap with another sprite, telling when the cart changed since the last export), C64
 * sprites, character sets and bitmaps into a generated include file, and indexed PNG.
 *
 * @module
 */
import { AsepriteReader } from '@/domain/model/paint/aseprite-reader.model'
import { Composite } from '@/domain/model/paint/composite.model'
import { EngineMetadata } from '@/domain/model/paint/engine-metadata.model'
import { Sheets } from '@/domain/model/paint/sheet.model'
import type { EngineMeta } from '@/domain/model/paint/engine-metadata.model'
import type { SheetPart, SpriteSheet } from '@/domain/model/paint/sheet.model'
import { ExportBlocks } from '@/domain/model/paint/export-blocks.model'
import { ExportWrappers } from '@/domain/model/paint/export-wrapper.model'
import { PaintSettingsFiles } from '@/domain/model/paint/paint-settings.model'
import { PngWriter } from '@/domain/model/paint/png-writer.model'
import { Tic80Carts } from '@/domain/model/paint/tic80-cart.model'
import { VgaEncoder } from '@/domain/model/paint/vga-encoder.model'
import { Tic80Backgrounds } from '@/domain/model/paint/tic80-background.model'
import type { BackgroundCheck, MapArea } from '@/domain/model/paint/tic80-background.model'
import { Tic80Maps } from '@/domain/model/paint/tic80-map.model'
import { Tilemaps } from '@/domain/model/paint/tilemap.model'
import type { MapPlace } from '@/domain/model/paint/tic80-map.model'
import type { Tilemap } from '@/domain/model/paint/tilemap.model'
import { FilePath } from '@/domain/model/shared/path.model'
import type { C64Colors } from '@/domain/model/paint/c64-encoder.model'
import type { AsepriteFile } from '@/domain/model/paint/aseprite-reader.model'
import type { ExportSpec } from '@/domain/model/paint/export-spec.model'
import type { ColorFamily, PaintSettings } from '@/domain/model/paint/paint-settings.model'
import type { PaintExportEntry } from '@/domain/model/paint/paint-export-entry.model'
import type { Sprite } from '@/domain/model/paint/sprite.model'
import type { Tic80Place } from '@/domain/model/paint/tic80-cart.model'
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

/** Exports sprites. */
export class SpriteExportService {
  /**
   * Creates the service.
   *
   * @param files - Reads and writes the project's files.
   * @param compression - The zlib of the PNG and Aseprite files.
   */
  public constructor(private readonly files: FileSystemRepository, private readonly compression: CompressionRepository) {}

  /**
   * Reads the project's Paint settings: `we.paint.json`, else the older `.warpengine/paint.json`.
   *
   * @param folder - The project folder.
   * @returns The settings (none when neither file is there).
   */
  public async settings(folder: string): Promise<PaintSettings> {
    const text: string | null = await this.files.readText(FilePath.join(folder, PaintSettingsFiles.PATH))
    return PaintSettingsFiles.parse(text ?? await this.files.readText(FilePath.join(folder, PaintSettingsFiles.LEGACY_PATH)))
  }

  /**
   * Tells whether the project has its `we.paint.json`, or the older `.warpengine/paint.json`.
   *
   * @param folder - The project folder.
   * @param legacy - `true` asks about the older file.
   * @returns `true` when the file is there.
   */
  public async hasSettingsFile(folder: string, legacy: boolean = false): Promise<boolean> {
    return this.files.exists(FilePath.join(folder, legacy ? PaintSettingsFiles.LEGACY_PATH : PaintSettingsFiles.PATH))
  }

  /**
   * Writes the project's `we.paint.json` when its text changes (or the file is not there yet); the older
   * `.warpengine/paint.json` is never written.
   *
   * @param folder - The project folder.
   * @param settings - The settings.
   * @returns `true` when the file was written.
   */
  public async saveSettings(folder: string, settings: PaintSettings): Promise<boolean> {
    const path: string = FilePath.join(folder, PaintSettingsFiles.PATH)
    const text: string = PaintSettingsFiles.serialize(settings)
    if ((await this.files.readText(path)) === text) return false
    await this.files.writeText(path, text)
    return true
  }

  /**
   * Saves a shared color set into the project's `we.paint.json`.
   *
   * @param folder - The project folder.
   * @param family - The machine (`c64` or `plus4`).
   * @param name - The set's name.
   * @param colors - The colors.
   */
  public async saveColors(folder: string, family: ColorFamily, name: string, colors: C64Colors): Promise<void> {
    await this.saveSettings(folder, PaintSettingsFiles.withSet(await this.settings(folder), family, name, colors))
  }

  /**
   * Saves one sprite's export settings into the project's `we.paint.json`.
   *
   * @param folder - The project folder.
   * @param source - The source's key ({@link domain/model/paint/paint-export-entry.model!PaintExportEntries.key}).
   * @param entry - The export settings; an empty entry removes the source.
   */
  public async saveExport(folder: string, source: string, entry: PaintExportEntry): Promise<void> {
    await this.saveSettings(folder, PaintSettingsFiles.withExport(await this.settings(folder), source, entry))
  }

  /**
   * Moves the export settings of a renamed or moved source, or of every source under a renamed or moved folder, to
   * the new key in the project's `we.paint.json`; writes only when an entry moved.
   *
   * @param folder - The project folder.
   * @param from - The old key: a source or a folder relative to the project (`/` separators).
   * @param to - The new key.
   * @returns `true` when the file was written.
   */
  public async moveSource(folder: string, from: string, to: string): Promise<boolean> {
    const settings: PaintSettings = await this.settings(folder)
    const moved: PaintSettings = PaintSettingsFiles.renamed(settings, from, to)
    return moved !== settings && this.saveSettings(folder, moved)
  }

  /**
   * Removes the export settings of a deleted source, or of every source under a deleted folder, from the project's
   * `we.paint.json`; writes only when an entry was removed.
   *
   * @param folder - The project folder.
   * @param key - The deleted source or folder relative to the project (`/` separators).
   * @returns `true` when the file was written.
   */
  public async removeSource(folder: string, key: string): Promise<boolean> {
    const settings: PaintSettings = await this.settings(folder)
    const kept: PaintSettings = PaintSettingsFiles.removed(settings, key)
    return kept !== settings && this.saveSettings(folder, kept)
  }

  /**
   * Tells whether a file of the project exists.
   *
   * @param path - The absolute path.
   * @returns `true` when it is there.
   */
  public async exists(path: string): Promise<boolean> {
    return this.files.exists(path)
  }

  /**
   * Deletes a file of the project (an export's old target).
   *
   * @param path - The absolute path.
   */
  public async delete(path: string): Promise<void> {
    await this.files.delete(path)
  }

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
   * The sprite files of a project.
   *
   * @param folder - The project folder.
   * @returns Their absolute paths.
   */
  public async sprites(folder: string): Promise<string[]> {
    return this.files.find({ folder, include: '**/*.{aseprite,ase}', exclude: null, limit: 500 })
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

  /**
   * Writes the data of a sprite for a C64, a Plus/4 or DOS: sprite frames, a character set, a bitmap or linear 8-bit
   * pixels, as an ACME source, a C source or binary; for DOS also the palette as a `.pal` next to it.
   *
   * @param sprite - The sprite.
   * @param job - The export's parameters, the shared colors, the form (`acme`, `c`, `bin`), the target file and how
   * many tiles of a tile layout to write.
   * @returns The written files.
   * @throws {@link domain/model/shared/message.model!DomainError} When a frame or a cell has too many colors.
   */
  public async writeC64(sprite: Sprite, job: C64Job): Promise<string[]> {
    const content: string | Uint8Array = ExportBlocks.render(ExportBlocks.of(sprite, job, ExportWrappers.label(FilePath.basename(job.path))), job.wrapper)
    if (typeof content === 'string') await this.files.writeText(job.path, content)
    else await this.files.writeBytes(job.path, content)
    if (job.spec.encoder !== 'vga_linear') return [job.path]
    const pal: string = job.path.replace(/\.[^./]+$/, '.pal')
    await this.files.writeBytes(pal, VgaEncoder.palette(sprite))
    return [job.path, pal]
  }

  /**
   * Writes the first frame as a PNG: indexed, or RGBA for an RGB sprite.
   *
   * @param sprite - The sprite.
   * @param path - The absolute path.
   */
  public async writePng(sprite: Sprite, path: string): Promise<void> {
    const pixels: Uint32Array = Composite.values(sprite, 0)
    await this.files.writeBytes(path, PngWriter.of(sprite, { width: sprite.width, height: sprite.height, pixels }, (bytes: Uint8Array) => this.compression.deflate(bytes)))
  }

  /**
   * Writes a sprite sheet (indexed PNG, or RGBA for an RGB sprite) — or, with `layers: 'split'`, one sheet per visible
   * layer — and, when the engine has one, its animation data next to the first.
   *
   * @param sprite - The sprite.
   * @param job - The PNG's path, the frames per row, the animation data's format and path.
   * @returns The written files.
   */
  public async writeSheet(sprite: Sprite, job: SheetJob): Promise<string[]> {
    const parts: readonly SheetPart[] = job.layers === 'split' ? Sheets.split(sprite, job.png) : [{ png: job.png, sprite }]
    for (const part of parts) await this.files.writeBytes(part.png, PngWriter.of(sprite, Sheets.of(part.sprite, job).image, (bytes: Uint8Array) => this.compression.deflate(bytes)))
    const written: string[] = parts.map((part: SheetPart) => part.png)
    if (job.meta === null) return written
    const sheet: SpriteSheet = Sheets.of(sprite, job)
    const metaPath: string = job.png.replace(/\.png$/i, `.${EngineMetadata.extension(job.meta)}`)
    const image: string = job.meta === 'godot_tres' ? await this.godotPath(job.png, job.folder) : FilePath.basename(job.png)
    await this.files.writeText(metaPath, EngineMetadata.write(job.meta, { sprite, name: FilePath.basename(job.png).replace(/\.png$/i, ''), image, frames: sheet.frames, size: sheet.image }))
    return [...written, metaPath]
  }

  private async godotPath(png: string, folder: string): Promise<string> {
    for (let dir: string = FilePath.dirname(png); dir.length >= folder.length; dir = FilePath.dirname(dir)) {
      if (await this.files.exists(FilePath.join(dir, 'project.godot'))) return `res://${FilePath.relative(dir, png)}`
      if (dir === FilePath.dirname(dir)) break
    }
    return `res://${FilePath.relative(folder, png)}`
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

/** A sprite sheet export. */
export interface SheetJob {
  /** The project folder (the Godot project is looked for up to it). */
  readonly folder: string
  /** The PNG's absolute path. */
  readonly png: string
  /** Frames per row (0: all in one row). */
  readonly columns: number
  /** Transparent pixels around and between the frames. */
  readonly padding: number
  /** How many times every frame's edge pixels are repeated around it. */
  readonly extrude: number
  /** The animation data the engine reads, or `null` for the PNG alone. */
  readonly meta: EngineMeta | null
  /** `merged`: the layers composited into one sheet; `split`: one sheet per visible layer, laid out alike. */
  readonly layers: 'merged' | 'split'
}

/** A C64 export. */
export interface C64Job {
  /** The export's parameters. */
  readonly spec: ExportSpec
  /** The shared colors. */
  readonly colors: C64Colors
  /** `acme`, `c` or `bin`. */
  readonly wrapper: string
  /** The target file's absolute path. */
  readonly path: string
  /** How many tiles a tile layout (a character set) writes, from the first, or `null` for all of them. */
  readonly count: number | null
  /** A screen set's bands (`rows:first:limit …`), or `null` for one band. */
  readonly bands?: string | null
  /** A screen set's row colors (`background,d022,d023 …`), or `null`. */
  readonly rows?: string | null
}

