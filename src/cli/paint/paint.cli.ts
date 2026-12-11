/**
 * The commands of `warpengine-paint`: export the project's sprites, check that the committed exports are what Paint
 * writes, make a sprite from a preset, import a game's graphics data, list the presets, move a project onto
 * `we.paint.json`. Each command reports in plain lines and returns the exit
 * code.
 *
 * @module
 */
import { FilePath } from '@/domain/model/shared/path.model'
import type { GraphicsDescription, GraphicsPresetDescription } from '@/domain/model/host/graphics-description.model'
import type { ExportOutcome, ExportResult } from '@/domain/model/paint/export/paint-export.model'
import type { BatchItem, NewSpriteRequest, PaintBatchService } from '@/domain/service/paint/export/paint-batch.service'
import type { PaintMigration, PaintMigrationService } from '@/domain/service/paint/import/paint-migration.service'
import type { ImportOutcome, ImportRequest, ImportedSprite } from '@/domain/model/paint/import/paint-import.model'
import type { PaintImportService } from '@/domain/service/paint/import/paint-import.service'
import type { OverlayChange } from '@/infrastructure/node/project/overlay.file-system-repository'

/** What a command works with. */
export interface PaintCliContext {
  /** The project folder. */
  readonly folder: string
  /** The platform's graphics profile. */
  readonly profile: GraphicsDescription
  /** Writes one line of the report. */
  readonly out: (line: string) => void
}

/** The exit codes: done, something to fix in the project, a wrong call or a failure. */
export const EXIT = {
  /** Done: everything is what Paint writes. */
  ok: 0,
  /** An export differs, is missing, or needs an answer. */
  differs: 1,
  /** A wrong call, an unreadable file or an unreachable host. */
  error: 2
} as const

/** Runs the commands on Paint's services. */
export class PaintCli {
  /**
   * Creates the commands.
   *
   * @param context - The project, its profile and the report's output.
   */
  public constructor(private readonly context: PaintCliContext) {}

  /**
   * `export [sprite…]`: exports the given sprites, or every sprite of the project, with their stored answers.
   *
   * @param batch - The batch service on the real file system.
   * @param paths - The sprites, or none for all.
   * @returns {@link EXIT.ok}, or {@link EXIT.differs} when a sprite needs an answer or its target changed.
   */
  public async export(batch: PaintBatchService, paths: readonly string[]): Promise<number> {
    const items: BatchItem[] = await batch.exportAll(this.context.folder, this.context.profile, paths.length > 0 ? paths.map((path: string) => FilePath.join(this.context.folder, path)) : null)
    return this.report(items, true) ? EXIT.ok : EXIT.differs
  }

  /**
   * `check`: exports every sprite into memory and compares the result with the files: a committed export Paint would
   * write differently, a missing one, a sprite whose stored answers would change, one that needs an answer, or an
   * entry of `we.paint.json` whose source is not there (`orphan entry: <key>`) fails.
   *
   * @param batch - The batch service on the overlay file system.
   * @param changes - Reads the overlay's differences after the run.
   * @returns {@link EXIT.ok} when everything is what Paint writes, else {@link EXIT.differs}.
   */
  public async check(batch: PaintBatchService, changes: () => Promise<OverlayChange[]>): Promise<number> {
    const orphans: string[] = await batch.orphans(this.context.folder)
    const complete: boolean = this.report(await batch.exportAll(this.context.folder, this.context.profile, null, true), false)
    const exported: boolean = this.differences(await changes()) && complete
    if (!exported) this.context.out('Export again from the .aseprite sources (WarpEngine: Export All Sprites, or warpengine-paint export) and commit the result.')
    this.orphans(orphans)
    if (exported && orphans.length === 0) this.context.out('Every export is what Paint writes from its source.')
    return exported && orphans.length === 0 ? EXIT.ok : EXIT.differs
  }

  /**
   * `new <sprite>`: makes a sprite from a preset of the profile.
   *
   * @param batch - The batch service on the real file system.
   * @param request - The sprite to make.
   * @returns {@link EXIT.ok}.
   */
  public async create(batch: PaintBatchService, request: NewSpriteRequest): Promise<number> {
    await batch.create(request)
    this.context.out(`Wrote ${FilePath.relative(this.context.folder, request.path)}.`)
    return EXIT.ok
  }

  /**
   * `import <file>`: makes new sprites from a game's graphics data and says, for each, whether Paint's export
   * reproduces the original (then it is registered in `we.paint.json`) or where it differs.
   *
   * @param imports - The import service on the real file system.
   * @param request - The import.
   * @returns {@link EXIT.ok} when every sprite reproduces the original, else {@link EXIT.differs}.
   */
  public async import(imports: PaintImportService, request: ImportRequest): Promise<number> {
    const outcome: ImportOutcome = await imports.import(request)
    if (outcome.kind === 'colors') {
      this.context.out(`The format needs the project's shared colors (${outcome.keys.join(', ')}): give them with --colors ${outcome.keys.map((key: string) => `${key}=<0-${String(outcome.limit)}>`).join(',')}.`)
      return EXIT.differs
    }
    for (const made of outcome.sprites) this.imported(made)
    return outcome.sprites.every((made: ImportedSprite) => made.registered) ? EXIT.ok : EXIT.differs
  }

  /**
   * `presets`: lists the profile's presets and palettes.
   *
   * @returns {@link EXIT.ok}.
   */
  public presets(): number {
    const { profile } = this.context
    for (const preset of profile.presets) this.context.out(`${preset.key}\t${String(preset.width)}x${String(preset.height)}\t${preset.label}\t(${PaintCli.ratio(preset)})`)
    if (profile.freeSize !== null) this.context.out(`free\tany size up to ${String(profile.freeSize.maxWidth)}x${String(profile.freeSize.maxHeight)}`)
    this.context.out(`palettes: ${profile.palettes.map((palette) => `${palette.key}${palette.fixed ? ' (fixed)' : ''}`).join(', ')}`)
    return EXIT.ok
  }

  /**
   * `migrate [folder]`: moves the project onto `we.paint.json` (the older `.warpengine/paint.json` colors and the
   * sprites' in-file export settings) and says what it did; the older file is left for the caller to delete.
   *
   * @param migration - The migration service on the real file system.
   * @param folder - The project folder.
   * @param out - Writes one line of the report.
   * @returns {@link EXIT.ok}, or {@link EXIT.differs} when a sprite was skipped.
   */
  public static async migrate(migration: PaintMigrationService, folder: string, out: (line: string) => void): Promise<number> {
    const done: PaintMigration = await migration.migrate(folder)
    for (const key of done.moved) out(`moved the export settings of ${key} into we.paint.json`)
    for (const key of done.skipped) out(`skipped ${key}: a save would lose something of it (group layers, tilemaps, …); move its warpengine.export.* settings by hand`)
    out(done.written ? 'Wrote we.paint.json.' : 'we.paint.json is up to date.')
    if (done.legacy) out('Delete .warpengine/paint.json now (git rm .warpengine/paint.json): its colors are in we.paint.json.')
    return done.skipped.length === 0 ? EXIT.ok : EXIT.differs
  }

  private differences(changes: readonly OverlayChange[]): boolean {
    for (const change of changes) this.context.out(`${change.kind === 'new' ? 'missing' : 'differs'}: ${FilePath.relative(this.context.folder, change.path)}`)
    return changes.length === 0
  }

  private orphans(keys: readonly string[]): void {
    for (const key of keys) this.context.out(`orphan entry: ${key}`)
    if (keys.length > 0) this.context.out('Move each orphan entry of we.paint.json to its source\'s new path, or remove it.')
  }

  private imported(made: ImportedSprite): void {
    const name: string = FilePath.relative(this.context.folder, made.path)
    this.context.out(`wrote ${name} (${String(made.frames)} frames)`)
    if (made.skipped.length > 0) this.context.out(`  skipped code on lines ${made.skipped.join(', ')}`)
    if (made.difference === null && made.place !== undefined) this.context.out(`  the export writes the cart's rows back unchanged: its cart and place ${made.place} are stored in the sprite`)
    else if (made.difference === null) this.context.out('  the export reproduces the original byte for byte: registered in we.paint.json')
    else if (made.difference.kind === 'tile') this.context.out(`  the export differs from the cart at tile ${String(made.difference.at)}`)
    else if (made.difference.kind === 'extension') this.context.out(`  not registered: the export would write ${made.difference.path}, not the original`)
    else this.context.out(`  not registered: the export differs from the original ${made.difference.kind === 'line' ? 'from line' : 'at byte'} ${String(made.difference.at)}`)
  }

  private report(items: readonly BatchItem[], all: boolean): boolean {
    for (const item of items.filter((entry: BatchItem) => all || entry.outcome.kind !== 'done')) this.context.out(`${FilePath.relative(this.context.folder, item.path)}: ${this.line(item.outcome)}`)
    return items.every((item: BatchItem) => item.outcome.kind === 'done')
  }

  private line(outcome: ExportOutcome): string {
    if (outcome.kind === 'done') return this.written(outcome.result)
    if (outcome.kind === 'question') return `needs an answer (${outcome.question.kind}): give it once in Paint, or store it with warpengine-paint new --set`
    return outcome.conflict.kind === 'cart' ? 'its tiles were changed in the cart since the last export: export it in Paint to choose' : 'the background would overwrite cart tiles or map cells it does not own: export it in Paint to choose'
  }

  private written(result: ExportResult): string {
    if (result.kind === 'files') return `wrote ${result.files.map((file: string) => FilePath.relative(this.context.folder, file)).join(', ')}`
    if (result.kind === 'tiles') return `wrote its tiles into ${FilePath.basename(result.cart)} (spr ${String(result.spr.id)})`
    return `wrote ${String(result.tiles)} tiles and the map at ${String(result.area.x)},${String(result.area.y)} into ${FilePath.basename(result.cart)}`
  }

  private static ratio(preset: GraphicsPresetDescription): string {
    return `${String(preset.pixelRatio[0])}:${String(preset.pixelRatio[1])}`
  }
}
