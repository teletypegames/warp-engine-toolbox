/**
 * The block export of a sprite: the data of a C64, a Plus/4 or DOS (an ACME source, a C source or a binary), with the
 * current export read first when a screen set keeps its character codes.
 *
 * @module
 */
import { AcmeSources } from '@/domain/model/paint/import/acme-source.model'
import { ExportBlocks } from '@/domain/model/paint/export/export-blocks.model'
import { ExportWrappers } from '@/domain/model/paint/format/export-wrapper.model'
import { VgaEncoder } from '@/domain/model/paint/platform/dos/vga-encoder.model'
import { FilePath } from '@/domain/model/shared/path.model'
import type { AcmeItem, AcmeSection } from '@/domain/model/paint/import/acme-source.model'
import type { C64Colors } from '@/domain/model/paint/format/shared-colors.model'
import type { BitmapSetOptions, ScreenOptions } from '@/domain/model/paint/format/paint-codec.model'
import type { ExportSpec } from '@/domain/model/paint/format/export-spec.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'

/** A block export (C64, Plus/4, DOS). */
export interface BlockJob {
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
  /** A screen set's settings (the current export is read here when its codes are stable), or `null`. */
  readonly screen?: ScreenOptions | null
  /** A bitmap set's settings, or `null`. */
  readonly bitmapSet?: BitmapSetOptions | null
}

/** Writes the data of a block export: C64, Plus/4 and DOS. */
export class BlockExportService {
  /**
   * Creates the service.
   *
   * @param files - Reads and writes the project's files.
   */
  public constructor(private readonly files: FileSystemRepository) {}

  /**
   * Writes the data of a sprite: sprite frames, a character set, a bitmap, cells, a screen set or linear 8-bit
   * pixels, as an ACME source, a C source or binary; for DOS also the palette as a `.pal` next to it.
   *
   * @param sprite - The sprite.
   * @param job - The export's parameters, the shared colors, the form, the target file and the format's settings.
   * @returns The written files.
   * @throws {@link domain/model/shared/message.model!DomainError} When the sprite does not fit the format.
   */
  public async write(sprite: Sprite, job: BlockJob): Promise<string[]> {
    const screen: ScreenOptions | null = job.screen?.codes === 'stable' ? { ...job.screen, previous: await this.current(job.path, job.wrapper) } : job.screen ?? null
    const files: string[] = []
    for (const [suffix, blocks] of ExportBlocks.byFile(ExportBlocks.of(sprite, { ...job, screen }, ExportWrappers.label(FilePath.basename(job.path))))) {
      const path: string = suffix === '' ? job.path : job.path.replace(/(\.[^./]+)?$/, `_${suffix}$1`)
      await this.save(path, ExportBlocks.render(blocks, job.wrapper))
      files.push(path)
    }
    if (job.spec.encoder !== 'vga_linear') return files
    const pal: string = job.path.replace(/\.[^./]+$/, '.pal')
    await this.files.writeBytes(pal, VgaEncoder.palette(sprite))
    return [...files, pal]
  }

  private async save(path: string, content: string | Uint8Array): Promise<void> {
    if (typeof content === 'string') await this.files.writeText(path, content)
    else await this.files.writeBytes(path, content)
  }

  /**
   * The bytes of an export as it is now: a binary's bytes, or the `!byte` data of an ACME source one block after the
   * other.
   *
   * @param path - The export's absolute path.
   * @param wrapper - Its form.
   * @returns The bytes, or `null` when the file is not there or is a C source.
   */
  public async current(path: string, wrapper: string): Promise<Uint8Array | null> {
    if (wrapper === 'c' || !(await this.files.exists(path))) return null
    if (wrapper === 'bin') return this.files.readBytes(path)
    const sections: AcmeSection[] = AcmeSources.parse((await this.files.readText(path)) ?? '')
    return Uint8Array.from(sections.flatMap((section: AcmeSection) => section.items.flatMap((item: AcmeItem) => (item.kind === 'bytes' ? [...item.bytes] : []))))
  }
}
