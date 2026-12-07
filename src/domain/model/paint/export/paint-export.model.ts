/**
 * What an export of a WarpEngine Paint sprite needs and gives back: the request, the question it stops at when an
 * answer is missing, the conflict it stops at when the target changed under it, and the result with the answers to
 * keep in the sprite (the export settings are kept in the project's `we.paint.json`).
 *
 * @module
 */
import type { GraphicsDescription, GraphicsPresetDescription } from '@/domain/model/host/graphics-description.model'
import type { C64Colors, ColorFamily } from '@/domain/model/paint/format/shared-colors.model'
import type { EngineMeta } from '@/domain/model/paint/platform/sheet/engine-metadata.model'
import type { ExportSpec } from '@/domain/model/paint/format/export-spec.model'
import type { PaintExportEntry } from '@/domain/model/paint/format/paint-export-entry.model'
import type { Sprite, SpriteProperty } from '@/domain/model/paint/sprite/sprite.model'
import type { BackgroundCheck, MapArea } from '@/domain/model/paint/platform/tic80/tic80-background.model'
import type { Tic80Place } from '@/domain/model/paint/platform/tic80/tic80-cart.model'
import type { MapPlace } from '@/domain/model/paint/platform/tic80/tic80-map.model'

/** One export to run. */
export interface ExportRequest {
  /** The sprite, its answers in its properties. */
  readonly sprite: Sprite
  /** The sprite's file. */
  readonly path: string
  /** The project folder: the export paths are relative to it. */
  readonly folder: string
  /** The platform's graphics profile. */
  readonly profile: GraphicsDescription
  /** `true` overwrites what was changed in the target since the last export (a TIC-80 cart edited in TIC-80). */
  readonly force: boolean
  /**
   * `true` for a check (`warpengine-paint check`): a project without `we.paint.json` keeps its export settings in the
   * sprites, so a project not migrated yet checks as it did.
   */
  readonly check?: boolean
}

/** One export in progress, shared by the export services. */
export interface ExportJob {
  /** What was asked. */
  readonly request: ExportRequest
  /** The sprite as the hardware takes it: the sprite itself, or an RGB one indexed on the target palette. */
  readonly indexed: Sprite
  /** How many pixels of an RGB sprite took the nearest palette color. */
  readonly changedPixels: number
  /** The export's parameters. */
  readonly spec: ExportSpec
  /** The engine's animation data, or `null`. */
  readonly meta: EngineMeta | null
  /** The sprite's properties, the answers and hashes of this export added. */
  readonly properties: Record<string, SpriteProperty>
}

/** An answer the export needs and the sprite does not keep yet. */
export type ExportQuestion =
  | {
    /** Which canvas the sprite is: it fits several presets, or none. */
    readonly kind: 'preset'
    /** The presets to choose from. */
    readonly presets: readonly GraphicsPresetDescription[]
  }
  | {
    /** Where the TIC-80 tiles go (`warpengine.tic80.place`), or where the map goes (`warpengine.tic80.map`). */
    readonly kind: 'place' | 'map'
  }
  | {
    /** Which TIC-80 text cart (`warpengine.tic80.cart`). */
    readonly kind: 'cart'
    /** The project's carts. */
    readonly carts: readonly string[]
  }
  | {
    /** Which file form (`warpengine.export.wrapper`). */
    readonly kind: 'wrapper'
    /** The forms the profile offers. */
    readonly wrappers: readonly string[]
  }
  | {
    /** The project's shared C64 or Plus/4 colors (`we.paint.json`). */
    readonly kind: 'colors'
    /** The colors to know. */
    readonly keys: readonly (keyof C64Colors)[]
    /** The color set the sprite uses. */
    readonly set: string
    /** The profile's name the colors are kept under (`c64`, `plus4`). */
    readonly family: ColorFamily
    /** The highest color number (the first palette's size less one). */
    readonly limit: number
  }

/** Something in the target changed since the last export: the export overwrites it only when forced. */
export type ExportConflict =
  | {
    /** A sprite's TIC-80 tiles were edited in the cart. */
    readonly kind: 'cart'
    /** Where the sprite's tiles are. */
    readonly place: Tic80Place
    /** The cart's rows of the section, to keep the cart's version. */
    readonly rows: ReadonlyMap<number, string>
  }
  | {
    /** A background would overwrite tiles or map cells it does not own, or ones edited in TIC-80. */
    readonly kind: 'background'
    /** What the check found. */
    readonly check: BackgroundCheck
  }

/** What an export wrote. */
export type ExportResult =
  | {
    /** Files written. */
    readonly kind: 'files'
    /** Their absolute paths. */
    readonly files: readonly string[]
  }
  | {
    /** A sprite's tiles written into a TIC-80 cart. */
    readonly kind: 'tiles'
    /** The cart. */
    readonly cart: string
    /** What the `spr()` call takes. */
    readonly spr: {
      /** The first sprite id. */
      readonly id: number
      /** The id step from one frame to the next. */
      readonly step: number
      /** The width in tiles. */
      readonly width: number
      /** The height in tiles. */
      readonly height: number
    }
  }
  | {
    /** A background's tiles and map written into a TIC-80 cart. */
    readonly kind: 'map'
    /** The cart. */
    readonly cart: string
    /** How many tiles, from which tile. */
    readonly tiles: number
    /** The first tile. */
    readonly tile: number
    /** The map area written. */
    readonly area: MapArea & MapPlace
    /** The area of the last export, left on the map, or `null`. */
    readonly leftBehind: MapArea | null
  }

/** The end of an export run. */
export type ExportOutcome =
  | {
    /** It stopped at a missing answer. */
    readonly kind: 'question'
    /** The question. */
    readonly question: ExportQuestion
  }
  | {
    /** It stopped at a changed target. */
    readonly kind: 'conflict'
    /** The conflict. */
    readonly conflict: ExportConflict
  }
  | {
    /** It wrote. */
    readonly kind: 'done'
    /** What it wrote. */
    readonly result: ExportResult
    /** The sprite's properties with the answers and hashes to keep; the export settings are in `we.paint.json`, not here. */
    readonly properties: Readonly<Record<string, SpriteProperty>>
    /** How many pixels of an RGB sprite took the nearest palette color. */
    readonly changedPixels: number
  }

/** A sprite's export settings as the next export would take them, for changing them. */
export interface ExportSettings {
  /** The source's key in `we.paint.json`. */
  readonly source: string
  /** The stored settings: `we.paint.json` over the sprite's own `warpengine.export.*` properties. */
  readonly entry: PaintExportEntry
  /** The target path relative to the project folder: the stored one, else the default. */
  readonly path: string
  /** The file forms the format offers (`acme`, `c`, `bin`), empty for a PNG. */
  readonly wrappers: readonly string[]
  /** The extensions of the files the export writes next to its target (`pal`, a sheet's `json`), without the dot. */
  readonly siblings: readonly string[]
}
