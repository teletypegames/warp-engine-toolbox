/**
 * Exports a WarpEngine Paint sprite with the answers it keeps, asking nothing: the editor and the command line run the
 * same export. A missing answer comes back as a question, a changed target as a conflict.
 *
 * @module
 */
import { C64Encoder } from '@/domain/model/paint/platform/commodore/c64-encoder.model'
import { ColorConversion } from '@/domain/model/paint/sprite/color-conversion.model'
import { EngineMetadata } from '@/domain/model/paint/platform/sheet/engine-metadata.model'
import { ExportSpecs } from '@/domain/model/paint/format/export-spec.model'
import { ExportWrappers } from '@/domain/model/paint/format/export-wrapper.model'
import { NewSprites } from '@/domain/model/paint/sprite/new-sprite.model'
import { PaintAccess } from '@/domain/model/paint/editor/paint-access.model'
import { PaintExportEntries } from '@/domain/model/paint/format/paint-export-entry.model'
import { PaintSettingsFiles } from '@/domain/model/paint/format/paint-settings.model'
import { FilePath } from '@/domain/model/shared/path.model'
import { Tic80ExportService } from '@/domain/service/paint/platform/tic80/tic80-export.service'
import type { GraphicsPresetDescription } from '@/domain/model/host/graphics-description.model'
import type { C64Colors } from '@/domain/model/paint/format/shared-colors.model'
import type { ConvertedSprite } from '@/domain/model/paint/sprite/color-conversion.model'
import type { EngineMeta } from '@/domain/model/paint/platform/sheet/engine-metadata.model'
import type { ExportJob, ExportOutcome, ExportRequest, ExportSettings } from '@/domain/model/paint/export/paint-export.model'
import type { ExportSpec } from '@/domain/model/paint/format/export-spec.model'
import type { PaintExportEntry } from '@/domain/model/paint/format/paint-export-entry.model'
import type { SpriteProperty } from '@/domain/model/paint/sprite/sprite.model'
import { BlockExportService } from '@/domain/service/paint/export/block-export.service'
import type { BlockJob } from '@/domain/service/paint/export/block-export.service'
import { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import { SheetExportService } from '@/domain/service/paint/platform/sheet/sheet-export.service'
import { Tic80CartService } from '@/domain/service/paint/platform/tic80/tic80-cart.service'
import type { CompressionRepository } from '@/domain/repository/paint/compression.repository'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'

const METAS: readonly EngineMeta[] = ['aseprite_json', 'godot_tres', 'love_lua']
const NO_COLORS: C64Colors = { background: 0, d022: 0, d023: 0, d025: 0, d026: 0 }

/** Runs the export of a sprite as its platform's profile says. */
export class PaintExportService {
  private readonly project: PaintProjectService
  private readonly blocks: BlockExportService
  private readonly sheets: SheetExportService
  private readonly tic80: Tic80ExportService

  /**
   * Creates the service and the writers of every format over the same files.
   *
   * @param files - Reads and writes the project's files.
   * @param compression - The zlib of the PNG and Aseprite files.
   */
  public constructor(files: FileSystemRepository, compression: CompressionRepository) {
    this.project = new PaintProjectService(files)
    this.blocks = new BlockExportService(files)
    this.sheets = new SheetExportService(files, compression)
    this.tic80 = new Tic80ExportService(new Tic80CartService(files, compression))
  }

  /**
   * Exports a sprite with its stored answers: its properties, and the project's `we.paint.json` (the shared colors,
   * and the sprite's export settings, which win over `warpengine.export.*` properties still in the sprite). Writes
   * the export's files or the TIC-80 cart and the sprite's export settings into `we.paint.json`; the sprite's file
   * is not touched, its new properties — without any `warpengine.export.*` key — come back in the outcome.
   *
   * @param request - The sprite, its file, the project and the profile.
   * @returns What it wrote, or the question or conflict it stopped at.
   * @throws {@link domain/model/shared/message.model!DomainError} When the sprite does not fit the format.
   */
  public async export(request: ExportRequest): Promise<ExportOutcome> {
    const preset: GraphicsPresetDescription | readonly GraphicsPresetDescription[] = PaintExportService.preset(request)
    if (Array.isArray(preset)) return { kind: 'question', question: { kind: 'preset', presets: preset } }
    const chosen: GraphicsPresetDescription = preset as GraphicsPresetDescription
    const spec = ExportSpecs.parse(request.profile.exports[chosen.export] ?? {})
    const indexed: ConvertedSprite = spec.format === 'png_sheet' ? { sprite: request.sprite, changedPixels: 0 } : ColorConversion.indexed(request.sprite, PaintAccess.hardwarePalette(request.profile, request.sprite))
    const meta: EngineMeta | null = METAS.find((item: EngineMeta) => item === request.profile.meta) ?? null
    const source: string = PaintExportEntries.key(request.folder, request.path)
    const stored: PaintExportEntry = (await this.project.settings(request.folder)).exports[source] ?? {}
    const properties: Record<string, SpriteProperty> = { ...request.sprite.properties, ...PaintExportEntries.properties(stored), [NewSprites.PRESET]: chosen.key }
    const outcome: ExportOutcome = await this.run({ request, indexed: indexed.sprite, changedPixels: indexed.changedPixels, spec, meta, properties })
    return outcome.kind === 'done' ? this.keep(request, { source, stored, outcome }) : outcome
  }

  /**
   * A sprite's export settings as the next export would take them, for the Info panel's *Change export…*.
   *
   * @param request - The sprite, its file, the project and the profile.
   * @returns The settings, the target path and the forms to choose from; `null` when the sprite's preset is not
   * known yet or its export goes into a TIC-80 cart.
   */
  public async settingsOf(request: ExportRequest): Promise<ExportSettings | null> {
    const preset: GraphicsPresetDescription | readonly GraphicsPresetDescription[] = PaintExportService.preset(request)
    if (Array.isArray(preset)) return null
    const spec: ExportSpec = ExportSpecs.parse(request.profile.exports[(preset as GraphicsPresetDescription).export] ?? {})
    if (spec.wrappers.includes('tic80_lua')) return null
    const source: string = PaintExportEntries.key(request.folder, request.path)
    const entry: PaintExportEntry = { ...PaintExportEntries.of(request.sprite.properties), ...(await this.project.settings(request.folder)).exports[source] }
    return PaintExportService.settings(spec, { source, entry, path: request.path, meta: request.profile.meta })
  }

  /**
   * The files an export wrote at its old target that a changed target leaves behind: the main file and the files it
   * writes next to it (a DOS `.pal`, a sheet's animation data).
   *
   * @param folder - The project folder.
   * @param before - The settings before the change ({@link PaintExportService.settingsOf}).
   * @param path - The new target, relative to the project folder.
   * @returns The absolute paths of those files that exist; none when the target did not change.
   */
  public async leftBehind(folder: string, before: ExportSettings, path: string): Promise<string[]> {
    if (path === before.path) return []
    const old: string[] = [before.path, ...before.siblings.map((extension: string) => ExportWrappers.withExtension(before.path, extension))]
    const found: string[] = []
    for (const file of old.map((relative: string) => FilePath.join(folder, relative))) if (await this.project.exists(file)) found.push(file)
    return found
  }

  /**
   * Deletes files an export wrote.
   *
   * @param paths - Their absolute paths.
   */
  public async remove(paths: readonly string[]): Promise<void> {
    for (const path of paths) await this.project.delete(path)
  }

  private static settings(spec: ExportSpec, of: { readonly source: string, readonly entry: PaintExportEntry, readonly path: string, readonly meta: string | null }): ExportSettings {
    const png: boolean = spec.format === 'png_sheet' || spec.format === 'png_indexed'
    const wrappers: readonly string[] = png ? [] : spec.wrappers.length > 0 ? spec.wrappers : ['acme']
    const named: string | number | undefined = of.entry['path']
    const path: string = typeof named === 'string' && named !== '' ? named : PaintExportService.defaultPath(spec, of.path, png ? 'png' : PaintExportService.extension(of.entry['wrapper']))
    return { source: of.source, entry: of.entry, path, wrappers, siblings: PaintExportService.siblings(spec, of.meta) }
  }

  private static siblings(spec: ExportSpec, meta: string | null): string[] {
    const engine: EngineMeta | undefined = METAS.find((item: EngineMeta) => item === meta)
    if (spec.encoder === 'vga_linear') return ['pal']
    return spec.format === 'png_sheet' && engine !== undefined ? [EngineMetadata.extension(engine)] : []
  }

  /**
   * Saves a sprite's export settings into the project's `we.paint.json`.
   *
   * @param folder - The project folder.
   * @param source - The source's key ({@link ExportSettings.source}).
   * @param entry - The settings.
   */
  public async saveSettings(folder: string, source: string, entry: PaintExportEntry): Promise<void> {
    await this.project.saveExport(folder, source, entry)
  }

  private async keep(request: ExportRequest, done: { readonly source: string, readonly stored: PaintExportEntry, readonly outcome: ExportOutcome & { readonly kind: 'done' } }): Promise<ExportOutcome> {
    if (request.check === true && !(await this.project.hasSettingsFile(request.folder))) return done.outcome
    const entry: PaintExportEntry = PaintExportEntries.of(done.outcome.properties)
    if (!PaintExportEntries.same(entry, done.stored)) await this.project.saveExport(request.folder, done.source, entry)
    return { ...done.outcome, properties: PaintExportEntries.without(done.outcome.properties) }
  }

  private async run(job: ExportJob): Promise<ExportOutcome> {
    if (job.spec.wrappers.includes('tic80_lua')) return job.spec.encoder === 'tilemap' ? this.tic80.map(job) : this.tic80.tiles(job)
    if (job.spec.format === 'png_sheet') return this.sheet(job)
    return job.spec.format === 'png_indexed' ? this.png(job) : this.c64(job)
  }

  private async c64(job: ExportJob): Promise<ExportOutcome> {
    const stored: SpriteProperty | undefined = job.properties['warpengine.export.wrapper']
    if (typeof stored !== 'string') return { kind: 'question', question: { kind: 'wrapper', wrappers: job.spec.wrappers.length > 0 ? job.spec.wrappers : ['acme'] } }
    const colors: C64Colors | ExportOutcome = await this.colors(job)
    if ('kind' in colors) return colors
    const path: string = PaintExportService.target(job, (named: string) => ExportWrappers.target(named, stored), PaintExportService.extension(stored))
    const files: string[] = await this.blocks.write(job.indexed, { spec: job.spec, colors, wrapper: stored, path, ...PaintExportService.options(job) })
    return PaintExportService.done(job, files)
  }

  private static options(job: ExportJob): Pick<BlockJob, 'count' | 'screen' | 'bitmapSet'> {
    const count: SpriteProperty | undefined = job.properties['warpengine.export.count']
    const text = (key: string): string | null => {
      const value: SpriteProperty | undefined = job.properties[`warpengine.export.${key}`]
      return typeof value === 'string' ? value : null
    }
    const base: SpriteProperty | undefined = job.properties['warpengine.export.base']
    return {
      count: typeof count === 'number' ? count : null,
      screen: job.spec.encoder === 'screen_set' ? { bands: text('bands'), rows: text('rows'), codes: text('codes'), fixed: text('fixed'), colors: text('colors'), map: text('map'), previous: null } : null,
      bitmapSet: job.spec.encoder === 'bitmap_set' ? { region: text('region'), base: typeof base === 'number' ? String(base) : text('base'), parts: text('parts'), unions: text('unions'), files: text('files') } : null
    }
  }

  private async colors(job: ExportJob): Promise<C64Colors | ExportOutcome> {
    const keys: (keyof C64Colors)[] = C64Encoder.needs(job.indexed, job.spec)
    const set: string = PaintSettingsFiles.setOf(job.properties)
    const profile = job.request.profile
    const known: C64Colors | undefined = PaintSettingsFiles.colorsOf(await this.project.settings(job.request.folder), profile, set)
    if (keys.length === 0 || known !== undefined) return known ?? NO_COLORS
    return { kind: 'question', question: { kind: 'colors', keys, set, family: PaintSettingsFiles.family(profile), limit: PaintSettingsFiles.limit(profile) } }
  }

  private async sheet(job: ExportJob): Promise<ExportOutcome> {
    const number = (key: string): number => { const value: SpriteProperty | undefined = job.properties[`warpengine.export.${key}`]; return typeof value === 'number' ? value : 0 }
    const png: string = PaintExportService.target(job, (named: string) => ExportWrappers.withExtension(named, 'png'), 'png')
    const layers: 'merged' | 'split' = job.properties['warpengine.export.layers'] === 'split' ? 'split' : 'merged'
    const files: string[] = await this.sheets.writeSheet(job.request.sprite, { folder: job.request.folder, png, columns: number('columns'), padding: number('padding'), extrude: number('extrude'), meta: job.meta, layers })
    return PaintExportService.done(job, files)
  }

  private async png(job: ExportJob): Promise<ExportOutcome> {
    const path: string = PaintExportService.target(job, (named: string) => ExportWrappers.withExtension(named, 'png'), 'png')
    await this.sheets.writePng(job.indexed, path)
    return PaintExportService.done(job, [path])
  }

  private static preset(request: ExportRequest): GraphicsPresetDescription | readonly GraphicsPresetDescription[] {
    const { sprite, profile } = request
    const named: GraphicsPresetDescription | undefined = profile.presets.find((preset: GraphicsPresetDescription) => preset.key === sprite.properties[NewSprites.PRESET])
    if (named !== undefined) return named
    if (profile.freeSize !== null) return NewSprites.freePreset(sprite.width, sprite.height, profile.presets[0]?.export ?? 'sheet')
    const fitting: GraphicsPresetDescription[] = profile.presets.filter((preset: GraphicsPresetDescription) => preset.width === sprite.width && preset.height === sprite.height)
    const [only] = fitting
    return fitting.length === 1 && only !== undefined ? only : fitting.length > 0 ? fitting : profile.presets
  }

  private static extension(wrapper: SpriteProperty | undefined): string {
    return { acme: 'asm', c: 'c', bin: 'bin' }[typeof wrapper === 'string' ? wrapper : 'acme'] ?? 'asm'
  }

  private static defaultPath(spec: ExportSpec, source: string, extension: string): string {
    return `${spec.dir ?? 'gfx'}/${FilePath.basename(source).replace(/\.[^.]+$/, '')}.${extension}`
  }

  private static target(job: ExportJob, shape: (path: string) => string, extension: string): string {
    const named: SpriteProperty | undefined = job.properties['warpengine.export.path']
    const relative: string = typeof named === 'string' && named !== '' ? shape(named) : PaintExportService.defaultPath(job.spec, job.request.path, extension)
    job.properties['warpengine.export.path'] = relative
    return FilePath.join(job.request.folder, relative)
  }

  private static done(job: ExportJob, files: readonly string[]): ExportOutcome {
    return { kind: 'done', result: { kind: 'files', files }, properties: job.properties, changedPixels: job.changedPixels }
  }
}
