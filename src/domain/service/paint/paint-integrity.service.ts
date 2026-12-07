/**
 * The Paint state of a project for the Dashboard: every `.aseprite` source exported into a dry run, as
 * `warpengine-paint check` does, and its files compared with the ones on disk.
 *
 * @module
 */
import { PaintExportEntries } from '@/domain/model/paint/format/paint-export-entry.model'
import { PaintSettingsFiles } from '@/domain/model/paint/format/paint-settings.model'
import { NewSprites } from '@/domain/model/paint/sprite/new-sprite.model'
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { FilePath } from '@/domain/model/shared/path.model'
import type { GraphicsDescription } from '@/domain/model/host/graphics-description.model'
import type { AsepriteFile } from '@/domain/model/paint/file/aseprite-reader.model'
import type { ExportOutcome, ExportResult } from '@/domain/model/paint/export/paint-export.model'
import type { PaintExportEntry } from '@/domain/model/paint/format/paint-export-entry.model'
import type { PaintIntegrity, PaintOutput, PaintSettingsPlace, PaintSource } from '@/domain/model/paint/export/paint-integrity.model'
import type { PaintSettings } from '@/domain/model/paint/format/paint-settings.model'
import type { Message } from '@/domain/model/shared/message.model'
import type { CompressionRepository } from '@/domain/repository/paint/compression.repository'
import type { DryRunChange, DryRunFileSystemRepository, FileSystemRepository } from '@/domain/repository/project/file-system.repository'
import { PaintExportService } from '@/domain/service/paint/paint-export.service'
import { SpriteExportService } from '@/domain/service/paint/sprite-export.service'
import { SpriteFileService } from '@/domain/service/paint/sprite-file.service'

/** What {@link PaintIntegrityService} works with. */
export interface PaintIntegrityDependencies {
  /** The project's files. */
  readonly files: FileSystemRepository
  /** The zlib of the Aseprite and PNG files. */
  readonly compression: CompressionRepository
  /**
   * Makes a new dry run over {@link PaintIntegrityDependencies.files}.
   *
   * @returns The dry-run file system.
   */
  readonly dryRun: () => DryRunFileSystemRepository
}

interface Checked {
  readonly file: AsepriteFile
  readonly outcome: ExportOutcome
  readonly changes: readonly DryRunChange[]
}

/** Reads a project's Paint state without writing anything. */
export class PaintIntegrityService {
  private readonly exports: SpriteExportService

  /**
   * Creates the service.
   *
   * @param deps - The files, the zlib and the dry run.
   */
  public constructor(private readonly deps: PaintIntegrityDependencies) {
    this.exports = new SpriteExportService(deps.files, deps.compression)
  }

  /**
   * Exports every source of the project into its own dry run and compares what it would write with the files: the
   * export settings, the generated files and their times, and the `we.paint.json` entries whose source is gone.
   *
   * @param folder - The project folder.
   * @param profile - The platform's graphics profile.
   * @returns The project's Paint state, sources by path.
   */
  public async integrity(folder: string, profile: GraphicsDescription): Promise<PaintIntegrity> {
    const settings: PaintSettings = await this.exports.settings(folder)
    const sources: PaintSource[] = []
    for (const path of (await this.exports.sprites(folder)).sort()) sources.push(await this.source(folder, profile, path, settings))
    const orphans: string[] = []
    for (const key of Object.keys(settings.exports).sort()) if (!(await this.deps.files.exists(FilePath.join(folder, key)))) orphans.push(key)
    return { sources, orphans, settingsModifiedAt: await this.modified(FilePath.join(folder, PaintSettingsFiles.PATH)) }
  }

  private async source(folder: string, profile: GraphicsDescription, path: string, settings: PaintSettings): Promise<PaintSource> {
    const key: string = PaintExportEntries.key(folder, path)
    const base = { path: key, modifiedAt: await this.modified(path) }
    const stored: PaintExportEntry | undefined = settings.exports[key]
    const checked: Checked | Message = await this.check(folder, profile, path).catch((error: unknown): Message => PaintIntegrityService.failure(error))
    if (!('outcome' in checked)) return { ...base, preset: null, settings: stored ? 'project' : 'none', entry: stored ?? {}, state: 'error', detail: checked, outputs: [] }
    const own: PaintExportEntry = PaintExportEntries.of(checked.file.sprite.properties)
    const place: PaintSettingsPlace = stored ? 'project' : Object.keys(own).length > 0 ? 'sprite' : 'none'
    const preset: unknown = checked.file.sprite.properties[NewSprites.PRESET]
    return { ...base, preset: typeof preset === 'string' ? preset : null, settings: place, entry: { ...own, ...stored }, ...(await this.judge(folder, path, checked)) }
  }

  private static failure(error: unknown): Message {
    if (error instanceof DomainError) return error.detail
    return msg('It cannot be read: {0}', error instanceof Error ? error.message : String(error))
  }

  private async check(folder: string, profile: GraphicsDescription, path: string): Promise<Checked> {
    const dry: DryRunFileSystemRepository = this.deps.dryRun()
    const file: AsepriteFile = await new SpriteFileService(dry, this.deps.compression).open(path)
    const outcome: ExportOutcome = await new PaintExportService(new SpriteExportService(dry, this.deps.compression)).export({ sprite: file.sprite, path, folder, profile, force: false, check: true })
    return { file, outcome, changes: await dry.changes() }
  }

  private async judge(folder: string, path: string, checked: Checked): Promise<Pick<PaintSource, 'state' | 'detail' | 'outputs'>> {
    const { outcome } = checked
    if (outcome.kind === 'question') return { state: 'unset', detail: msg('Never exported: export it once in Paint to answer its questions.'), outputs: [] }
    if (outcome.kind === 'conflict') return { state: 'conflict', detail: msg('Its target was changed outside Paint since the last export.'), outputs: [] }
    const changed: Map<string, DryRunChange['kind']> = new Map<string, DryRunChange['kind']>(checked.changes.map((change: DryRunChange) => [change.path, change.kind]))
    const outputs: PaintOutput[] = []
    for (const file of PaintIntegrityService.written(outcome.result)) outputs.push(await this.output(folder, file, changed.get(file)))
    if (outputs.some((output: PaintOutput) => output.state === 'missing')) return { state: 'missing', detail: msg('A generated file is missing.'), outputs }
    if (outputs.some((output: PaintOutput) => output.state === 'changed')) return { state: 'stale', detail: msg('A generated file is not what Paint writes from the source now.'), outputs }
    const answers: boolean = JSON.stringify(outcome.properties) !== JSON.stringify(checked.file.sprite.properties) || checked.changes.some((change: DryRunChange) => change.path !== path && !outputs.some((output: PaintOutput) => FilePath.join(folder, output.path) === change.path))
    return answers ? { state: 'stale', detail: msg('Its stored export answers would change.'), outputs } : { state: 'ok', detail: null, outputs }
  }

  private async output(folder: string, file: string, change: DryRunChange['kind'] | undefined): Promise<PaintOutput> {
    const state: PaintOutput['state'] = change === 'new' ? 'missing' : change === 'changed' ? 'changed' : 'ok'
    return { path: PaintExportEntries.key(folder, file), state, modifiedAt: state === 'missing' ? null : await this.modified(file) }
  }

  private async modified(path: string): Promise<string | null> {
    if (!(await this.deps.files.exists(path))) return null
    const time: number = await this.deps.files.modifiedAt(path)
    return time > 0 ? new Date(time).toISOString() : null
  }

  private static written(result: ExportResult): readonly string[] {
    return result.kind === 'files' ? result.files : [result.cart]
  }
}
