/**
 * The content of a C64, Plus/4 or DOS export: the labelled blocks of bytes every encoder writes (sprite frames, a
 * character set, a bitmap with its tables, a character background, cells, a screen set, linear pixels) and the file they make in
 * a form (an ACME source, a C source or binary). The export writes it; the import renders it in memory to compare it
 * with the original.
 *
 * @module
 */
import { C64Cells } from '@/domain/model/paint/platform/commodore/c64-cells.model'
import { C64Encoder } from '@/domain/model/paint/platform/commodore/c64-encoder.model'
import { ScreenSets } from '@/domain/model/paint/platform/commodore/c64-screen-set.model'
import { C64Screens } from '@/domain/model/paint/platform/commodore/c64-screens.model'
import { ExportWrappers } from '@/domain/model/paint/format/export-wrapper.model'
import { Plus4Encoder } from '@/domain/model/paint/platform/commodore/plus4-encoder.model'
import { VgaEncoder } from '@/domain/model/paint/platform/dos/vga-encoder.model'
import type { C64Colors } from '@/domain/model/paint/format/shared-colors.model'
import type { ScreenOptions } from '@/domain/model/paint/platform/commodore/c64-screen-set.model'
import type { ExportSpec } from '@/domain/model/paint/format/export-spec.model'
import type { LabeledBytes } from '@/domain/model/paint/format/export-wrapper.model'
import type { TedBitmap } from '@/domain/model/paint/platform/commodore/plus4-encoder.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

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
}

const TILE_BYTES = 8

/** Makes the blocks of one encoder's export. */
type Encoder = (sprite: Sprite, job: BlocksJob, label: string) => LabeledBytes[]

const ENCODERS: ReadonlyMap<string, Encoder> = new Map<string, Encoder>([
  ['tilemap', (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => {
    const background = C64Encoder.charscreen(sprite, job.colors)
    return [{ label: `${label}_chars`, bytes: background.chars }, { label: `${label}_screen`, bytes: background.screen }, { label: `${label}_colors`, bytes: background.colors }]
  }],
  ['vga_linear', (sprite: Sprite, _job: BlocksJob, label: string): LabeledBytes[] => [{ label, bytes: VgaEncoder.pixels(sprite) }]],
  ['ted_attributes', (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => {
    const ted: TedBitmap = Plus4Encoder.bitmap(sprite, job.spec, job.colors)
    return [{ label: `${label}_bitmap`, bytes: ted.bitmap }, { label: `${label}_screen`, bytes: ted.screen }, { label: `${label}_attributes`, bytes: ted.attributes }]
  }],
  ['cell_attributes', (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => [{ label, bytes: C64Encoder.bitmap(sprite, job.spec, job.colors) }]],
  ['cell_dictionary', (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => [{ label, bytes: C64Cells.packed(sprite, job.colors) }]],
  ['cell_figure', (sprite: Sprite, _job: BlocksJob, label: string): LabeledBytes[] => [{ label, bytes: C64Cells.figure(sprite) }]],
  ['screen_set', (sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] => C64Screens.encode(sprite, ScreenSets.setup(job.screen ?? ScreenSets.NONE), label)]
])

/** Makes the blocks and the file of an export. */
export class ExportBlocks {
  /**
   * The labelled blocks of a sprite's export.
   *
   * @param sprite - The sprite.
   * @param job - The export's parameters and the shared colors.
   * @param label - The label the blocks are named after (the target file's name).
   * @returns The blocks, in file order.
   * @throws {@link domain/model/shared/message.model!DomainError} When a frame or a cell has too many colors.
   */
  public static of(sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] {
    const { spec, colors } = job
    const encoder: Encoder | undefined = ENCODERS.get(spec.encoder ?? '')
    if (encoder !== undefined) return encoder(sprite, job, label)
    if (spec.layout.kind === 'tiles') return [{ label, bytes: ExportBlocks.first(C64Encoder.charset(sprite, spec, colors), job.count) }]
    return C64Encoder.sprites(sprite, spec, colors).map((bytes: Uint8Array, frame: number) => ({ label: `${label}${String(frame)}`, bytes }))
  }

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
   * The file of an export's blocks.
   *
   * @param blocks - The blocks.
   * @param wrapper - The form: `acme`, `c` or `bin`.
   * @returns The text of a source, or the bytes of a binary (the blocks one after the other).
   */
  public static render(blocks: readonly LabeledBytes[], wrapper: string): string | Uint8Array {
    if (wrapper === 'bin') return Uint8Array.from(blocks.flatMap((block: LabeledBytes) => Array.from(block.bytes)))
    return wrapper === 'c' ? ExportWrappers.c(blocks) : ExportWrappers.acme(blocks)
  }
}
