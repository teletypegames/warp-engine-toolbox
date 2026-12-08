/**
 * The content of a block export (C64, Plus/4, DOS): the labelled blocks of bytes the platform's codec writes
 * (sprite frames, a character set, a bitmap with its tables, a character background, cells, a screen set, linear
 * pixels) and the file they make in a form (an ACME source, a C source or binary). The export writes it; the import
 * renders it in memory to compare it with the original.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { ExportWrappers } from '@/domain/model/paint/format/export-wrapper.model'
import { PaintPlatforms } from '@/domain/model/paint/export/paint-platforms.model'
import type { BlocksJob, PaintCodec } from '@/domain/model/paint/format/paint-codec.model'
import type { LabeledBytes } from '@/domain/model/paint/format/export-wrapper.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** Makes the blocks and the file of an export. */
export class ExportBlocks {
  /**
   * The labelled blocks of a sprite's export.
   *
   * @param sprite - The sprite.
   * @param job - The export's parameters and the shared colors.
   * @param label - The label the blocks are named after (the target file's name).
   * @returns The blocks, in file order.
   * @throws {@link domain/model/shared/message.model!DomainError} When a frame or a cell has too many colors, or no platform
   *   has a codec for the export.
   */
  public static of(sprite: Sprite, job: BlocksJob, label: string): LabeledBytes[] {
    const codec: PaintCodec | null = PaintPlatforms.codec(job.spec)
    if (codec === null) throw new DomainError(msg('Paint has no block export for this format.'))
    return codec.encode(sprite, job, label)
  }

  /**
   * The blocks by the file they go to.
   *
   * @param blocks - The blocks.
   * @returns The file suffixes (`''` for the main file, first) with their blocks.
   */
  public static byFile(blocks: readonly LabeledBytes[]): [string, LabeledBytes[]][] {
    const suffixes: string[] = [...new Set(['', ...blocks.map((block: LabeledBytes) => block.file ?? '')])]
    return suffixes.map((suffix: string): [string, LabeledBytes[]] => [suffix, blocks.filter((block: LabeledBytes) => (block.file ?? '') === suffix)])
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
