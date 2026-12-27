/**
 * The Commodore platform of WarpEngine Paint: the C64's sprites, character sets, bitmaps, Koala pictures, character
 * backgrounds, packed pictures, cell figures and screen sets, and the Plus/4's TED bitmaps and packed pictures, each with its import.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { C64BitmapSet } from '@/domain/model/paint/platform/commodore/c64-bitmap-set.model'
import { BitmapSetups } from '@/domain/model/paint/platform/commodore/c64-bitmap-set-setup.model'
import { C64Cells } from '@/domain/model/paint/platform/commodore/c64-cells.model'
import { C64CellsDecoder } from '@/domain/model/paint/platform/commodore/c64-cells-decoder.model'
import { C64Decoder } from '@/domain/model/paint/platform/commodore/c64-decoder.model'
import { C64Encoder } from '@/domain/model/paint/platform/commodore/c64-encoder.model'
import { ScreenSets } from '@/domain/model/paint/platform/commodore/c64-screen-set.model'
import { C64Screens } from '@/domain/model/paint/platform/commodore/c64-screens.model'
import { C64ScreensDecoder } from '@/domain/model/paint/platform/commodore/c64-screens-decoder.model'
import { Plus4Cells } from '@/domain/model/paint/platform/commodore/plus4-cells.model'
import { Plus4Decoder } from '@/domain/model/paint/platform/commodore/plus4-decoder.model'
import { Plus4Encoder } from '@/domain/model/paint/platform/commodore/plus4-encoder.model'
import { PaintCodecs } from '@/domain/model/paint/format/paint-codec.model'
import type { BlocksJob, DecodeJob, PaintCodec, PaintPlatform } from '@/domain/model/paint/format/paint-codec.model'
import type { LabeledBytes } from '@/domain/model/paint/format/export-wrapper.model'
import type { TedBitmap } from '@/domain/model/paint/platform/commodore/plus4-encoder.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

const TILE_BYTES = 8

/** The Commodore codecs. */
class CommodoreCodecs {
  /**
   * The first tiles of a character set's bytes.
   *
   * @param bytes - Every tile of the canvas, 8 bytes each.
   * @param count - How many tiles to keep, or `null` (or nothing) for all.
   * @returns The bytes of the first `count` tiles (all of them when the canvas holds fewer).
   */
  public static first(bytes: Uint8Array, count: number | null | undefined): Uint8Array {
    return count === null || count === undefined || count < 0 ? bytes : bytes.subarray(0, count * TILE_BYTES)
  }

  /**
   * The C64 character background: a character set, a screen and a color map.
   *
   * @param sprite - The sprite.
   * @param job - The export's parameters and the shared colors.
   * @param label - The label the blocks are named after.
   * @returns The three blocks.
   */
  public static charscreen(sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] {
    const background = C64Encoder.charscreen(sprite, job.colors)
    return [{ label: `${label}_chars`, bytes: background.chars }, { label: `${label}_screen`, bytes: background.screen }, { label: `${label}_colors`, bytes: background.colors }]
  }

  /**
   * The Plus/4 bitmap with the TED's screen and attribute tables.
   *
   * @param sprite - The sprite.
   * @param job - The export's parameters and the shared colors.
   * @param label - The label the blocks are named after.
   * @returns The three blocks.
   */
  public static ted(sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] {
    const ted: TedBitmap = Plus4Encoder.bitmap(sprite, job.spec, job.colors)
    return [{ label: `${label}_bitmap`, bytes: ted.bitmap }, { label: `${label}_screen`, bytes: ted.screen }, { label: `${label}_attributes`, bytes: ted.attributes }]
  }

  /**
   * Hardware sprites read back.
   *
   * @param job - The data, the export and the preset's canvas.
   * @returns The frames.
   * @throws {@link domain/model/shared/message.model!DomainError} When the export is no hardware sprite.
   */
  public static sprites(job: DecodeJob): PixelImage[] {
    if (!C64Encoder.isSprite(job.spec)) throw new DomainError(msg('Importing this format is not supported yet.'))
    return C64Decoder.sprites(job)
  }
}

const CODECS: readonly (readonly [string, PaintCodec])[] = [
  ['tilemap', { encode: (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => CommodoreCodecs.charscreen(sprite, job, label), decode: (job: DecodeJob): PixelImage[] => [C64Decoder.charscreen(job)] }],
  ['ted_attributes', { encode: (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => CommodoreCodecs.ted(sprite, job, label), decode: (job: DecodeJob): PixelImage[] => [Plus4Decoder.bitmap(job)] }],
  ['ted_dictionary', {
    encode: (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => [{ label, bytes: Plus4Cells.packed(sprite, job.colors) }],
    decode: (job: DecodeJob): PixelImage[] => [Plus4Cells.unpacked(job)]
  }],
  ['cell_attributes', {
    encode: (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => [{ label, bytes: C64Encoder.bitmap(sprite, job.spec, job.colors) }],
    decode: (job: DecodeJob): PixelImage[] => [C64Decoder.bitmap(job)]
  }],
  ['cell_dictionary', {
    encode: (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => [{ label, bytes: C64Cells.packed(sprite, job.colors) }],
    decode: (job: DecodeJob): PixelImage[] => [C64CellsDecoder.packed(job)]
  }],
  ['cell_figure', {
    encode: (sprite: Sprite, _job: BlocksJob, label: string): LabeledBytes[] => [{ label, bytes: C64Cells.figure(sprite) }],
    decode: (job: DecodeJob): PixelImage[] => [C64CellsDecoder.figure(job)]
  }],
  ['bitmap_set', {
    encode: (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => C64BitmapSet.encode(sprite, { options: job.bitmapSet ?? BitmapSetups.NONE, background: job.colors.background }, label)
  }],
  ['screen_set', {
    encode: (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => C64Screens.encode(sprite, ScreenSets.setup(job.screen ?? ScreenSets.NONE), label),
    decode: (job: DecodeJob): PixelImage[] => C64ScreensDecoder.decode(job),
    screen: (job: DecodeJob) => C64ScreensDecoder.options(job.bytes, job.size.width / 4)
  }],
  [PaintCodecs.CHARSET, {
    encode: (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => [{ label, bytes: CommodoreCodecs.first(C64Encoder.charset(sprite, job.spec, job.colors), job.count) }],
    decode: (job: DecodeJob): PixelImage[] => [C64Decoder.charset(job)],
    count: (job: DecodeJob): number | null => C64Decoder.charCount(job)
  }],
  [PaintCodecs.SPRITES, {
    encode: (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => C64Encoder.sprites(sprite, job.spec, job.colors).map((bytes: Uint8Array, frame: number) => ({ label: `${label}${String(frame)}`, bytes })),
    decode: (job: DecodeJob): PixelImage[] => CommodoreCodecs.sprites(job)
  }]
]

/** The Commodore platform's codecs. */
export const COMMODORE: PaintPlatform = { name: 'commodore', codecs: new Map<string, PaintCodec>(CODECS) }
