/**
 * What a platform of WarpEngine Paint gives the export and the import: a codec per export of the host's graphics
 * profile — how a sprite becomes the labelled blocks of bytes the game loads, and how those bytes read back into
 * pictures. A platform folder (`platform/<name>`) describes its codecs in a {@link PaintPlatform}; the export and the
 * import choose from the list of platforms, so a new machine is a new folder and one more entry in that list.
 *
 * @module
 */
import type { ExportSpec } from '@/domain/model/paint/format/export-spec.model'
import type { LabeledBytes } from '@/domain/model/paint/format/export-wrapper.model'
import type { C64Colors } from '@/domain/model/paint/format/shared-colors.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** The settings of a screen set as the export entry keeps them (text values, `null` when not set). */
export interface ScreenOptions {
  /** `rows:first:limit …`. */
  readonly bands: string | null
  /** `background,d022,d023 …`. */
  readonly rows: string | null
  /** `sorted` (the default) or `stable`. */
  readonly codes: string | null
  /** `code@frame:column,row …`. */
  readonly fixed: string | null
  /** `char` (the default) or `cell`. */
  readonly colors: string | null
  /** `rle` (the default) or `raw`. */
  readonly map: string | null
  /** The bytes of the export as it is now (the blocks one after the other), for `stable` codes; `null` when there is none. */
  readonly previous: Uint8Array | null
}

/** The settings of a bitmap set as the export entry keeps them (text values, `null` when not set). */
export interface BitmapSetOptions {
  /** `column,row,width,height` in cells. */
  readonly region: string | null
  /** The base frame. */
  readonly base: string | null
  /** `name:frames …`. */
  readonly parts: string | null
  /** `name:frames …`. */
  readonly unions: string | null
  /** `suffix:block,… …`. */
  readonly files: string | null
}

/** What an export's blocks are made with. */
export interface BlocksJob {
  /** The export's parameters. */
  readonly spec: ExportSpec
  /** The shared colors. */
  readonly colors: C64Colors
  /** How many tiles a tile layout (a character set) writes, from the first; `null` or left out for all of them. */
  readonly count?: number | null
  /** A screen set's settings as `we.paint.json` keeps them, with the current export; left out for other exports. */
  readonly screen?: ScreenOptions | null
  /** A bitmap set's settings as `we.paint.json` keeps them; left out for other exports. */
  readonly bitmapSet?: BitmapSetOptions | null
}

/** What a decoder reads. */
export interface DecodeJob {
  /** The data. */
  readonly bytes: Uint8Array
  /** The export's parameters. */
  readonly spec: ExportSpec
  /** The shared colors. */
  readonly colors: C64Colors
  /** The preset's canvas. */
  readonly size: {
    /** The width in pixels. */
    readonly width: number
    /** The height in pixels. */
    readonly height: number
  }
  /** `true` for a multicolor preset (a 2:1 pixel ratio). */
  readonly multicolor: boolean
}

/** One export's way into bytes and back. */
export interface PaintCodec {
  /**
   * The labelled blocks of a sprite's export.
   *
   * @param sprite - The sprite.
   * @param job - The export's parameters and the shared colors.
   * @param label - The label the blocks are named after.
   * @returns The blocks, in file order.
   */
  readonly encode: (sprite: Sprite, job: BlocksJob, label: string) => LabeledBytes[]
  /**
   * The pictures exported data holds; left out when the export has no import yet.
   *
   * @param job - The data, the export, the shared colors and the preset's canvas.
   * @returns The frames.
   */
  readonly decode?: (job: DecodeJob) => PixelImage[]
  /**
   * How many tiles the export of decoded data writes, when fewer than the canvas holds; left out for all of them.
   *
   * @param job - The data, the export and the preset's canvas.
   * @returns The number of tiles, or `null` for all of them.
   */
  readonly count?: (job: DecodeJob) => number | null
  /**
   * The screen set settings that write decoded data back the same; left out for an export without them.
   *
   * @param job - The data and the preset's canvas.
   * @returns The settings.
   */
  readonly screen?: (job: DecodeJob) => ScreenOptions
}

/** A platform's codecs, by the key {@link PaintCodecs.key} gives an export. */
export interface PaintPlatform {
  /** The platform folder's name (`commodore`, `dos`, …). */
  readonly name: string
  /** The codecs, by key. */
  readonly codecs: ReadonlyMap<string, PaintCodec>
}

/** The key that picks an export's codec. */
export class PaintCodecs {
  /** The key of a character set without an encoder of its own: the tiles packed bit by bit. */
  public static readonly CHARSET: string = 'charset'
  /** The key of hardware sprites without an encoder of their own: the frames packed bit by bit. */
  public static readonly SPRITES: string = 'sprites'

  /**
   * The key of an export: its encoder's name, or for a plain bit packing a character set or sprites.
   *
   * @param spec - The export's parameters.
   * @returns The key, or `null` for a file format or a TIC-80 cart, which have no codec.
   */
  public static key(spec: ExportSpec): string | null {
    if (spec.encoder !== null) return spec.encoder
    if (spec.format !== null || spec.wrappers.includes('tic80_lua')) return null
    return spec.layout.kind === 'tiles' ? PaintCodecs.CHARSET : PaintCodecs.SPRITES
  }
}
