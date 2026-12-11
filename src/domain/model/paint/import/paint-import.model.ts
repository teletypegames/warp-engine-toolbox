/**
 * What *Import from File* needs and gives back: the request, the job it runs, the shared colors it stops at when the
 * project does not know them yet, and what it wrote.
 *
 * @module
 */
import type { GraphicsDescription } from '@/domain/model/host/graphics-description.model'
import type { C64Colors, ColorFamily } from '@/domain/model/paint/format/shared-colors.model'
import type { ExportSpec } from '@/domain/model/paint/format/export-spec.model'
import type { ImportDifference } from '@/domain/model/paint/import/import-source.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** One import to run. */
export interface ImportRequest {
  /** The project folder. */
  readonly folder: string
  /** The original file's absolute path. */
  readonly file: string
  /** The platform's graphics profile. */
  readonly profile: GraphicsDescription
  /** The preset's key: what the data is. */
  readonly preset: string
  /** The palette's key, or `null` for the profile's first. */
  readonly palette: string | null
  /** The labels to import, one sprite each, or `null` for all the data of the file as one sprite. */
  readonly labels: readonly string[] | null
  /** The new `.aseprite` file (one sprite), or `null` for `assets_src/<label or name>.aseprite`. */
  readonly out: string | null
  /** The export's form to register (`acme`, `c`, `bin`), or `null` for the original's own. */
  readonly wrapper: string | null
  /**
   * The shared colors to use (and keep when the project has none), or `null` for the project's; every color the
   * format needs must be given, and when `we.paint.json` already has the set the given ones must be the same.
   */
  readonly colors: Partial<C64Colors> | null
  /**
   * A TIC-80 text cart's place to read (`SPRITES:<bank>:<first tile>`, `TILES:…`): the sprite is read back from the
   * cart's rows there; left out or `null` for graphics data read with the preset's export.
   */
  readonly place?: string | null
  /** How many frames a TIC-80 sprite has side by side from its place; left out or `null` for one. */
  readonly frames?: number | null
}

/** An import in progress. */
export interface ImportJob {
  /** What was asked. */
  readonly request: ImportRequest
  /** The preset's export. */
  readonly spec: ExportSpec
  /** An empty sprite of the preset, its properties set. */
  readonly blank: Sprite
  /** The shared colors. */
  readonly colors: C64Colors
  /** The export's form. */
  readonly wrapper: string
}

/** One sprite an import wrote. */
export interface ImportedSprite {
  /** The new `.aseprite` file. */
  readonly path: string
  /** The label it was made of, or `null` for all the data. */
  readonly label: string | null
  /** How many frames it has. */
  readonly frames: number
  /** The lines of code skipped in its data. */
  readonly skipped: readonly number[]
  /** Where the trial export first differs from the original, or `null` when it is the same. */
  readonly difference: ImportDifference | null
  /** `true` when the pair was registered in `we.paint.json` (the trial export was the same). */
  readonly registered: boolean
  /** A TIC-80 sprite's place, stored in the sprite with its cart (nothing goes into `we.paint.json`). */
  readonly place?: string
}

/** The end of an import. */
export type ImportOutcome =
  | {
    /** The project does not know the shared colors the format needs. */
    readonly kind: 'colors'
    /** The colors to know. */
    readonly keys: readonly (keyof C64Colors)[]
    /** The color set. */
    readonly set: string
    /** The profile's name the colors are kept under (`c64`, `plus4`). */
    readonly family: ColorFamily
    /** The highest color number (the first palette's size less one). */
    readonly limit: number
  }
  | {
    /** It wrote. */
    readonly kind: 'done'
    /** The new sprites. */
    readonly sprites: readonly ImportedSprite[]
  }
