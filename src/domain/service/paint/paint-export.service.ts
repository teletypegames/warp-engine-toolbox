/**
 * Exports a WarpEngine Paint sprite with the answers it keeps, asking nothing: the editor and the command line run the
 * same export. A missing answer comes back as a question, a changed target as a conflict.
 *
 * @module
 */
import { C64Encoder } from '../../model/paint/c64-encoder.model'
import { ColorConversion } from '../../model/paint/color-conversion.model'
import { ExportSpecs } from '../../model/paint/export-spec.model'
import { NewSprites } from '../../model/paint/new-sprite.model'
import { PaintAccess } from '../../model/paint/paint-access.model'
import { PaintSettingsFiles } from '../../model/paint/paint-settings.model'
import { FilePath } from '../../model/shared/path.model'
import { Tic80ExportService } from './tic80-export.service'
import type { GraphicsPresetDescription } from '../../model/host/graphics-description.model'
import type { C64Colors } from '../../model/paint/c64-encoder.model'
import type { ConvertedSprite } from '../../model/paint/color-conversion.model'
import type { EngineMeta } from '../../model/paint/engine-metadata.model'
import type { ExportJob, ExportOutcome, ExportRequest } from '../../model/paint/paint-export.model'
import type { ColorFamily } from '../../model/paint/paint-settings.model'
import type { SpriteProperty } from '../../model/paint/sprite.model'
import type { SpriteExportService } from './sprite-export.service'

const METAS: readonly EngineMeta[] = ['aseprite_json', 'godot_tres', 'love_lua']
const NO_COLORS: C64Colors = { background: 0, d022: 0, d023: 0, d025: 0, d026: 0 }

/** Runs the export of a sprite as its platform's profile says. */
export class PaintExportService {
  private readonly tic80: Tic80ExportService

  /**
   * Creates the service.
   *
   * @param exports - The writers of every format.
   */
  public constructor(private readonly exports: SpriteExportService) {
    this.tic80 = new Tic80ExportService(exports)
  }

  /**
   * Exports a sprite with its stored answers (its properties and the project's `.warpengine/paint.json`). Writes the
   * export's files or the TIC-80 cart; the sprite's file is not touched, its new properties come back in the outcome.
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
    const properties: Record<string, SpriteProperty> = { ...request.sprite.properties, [NewSprites.PRESET]: chosen.key }
    return this.run({ request, indexed: indexed.sprite, changedPixels: indexed.changedPixels, spec, meta, properties })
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
    const path: string = PaintExportService.target(job, { acme: 'asm', c: 'c', bin: 'bin' }[stored] ?? 'asm')
    const files: string[] = await this.exports.writeC64(job.indexed, { spec: job.spec, colors, wrapper: stored, path })
    return PaintExportService.done(job, files)
  }

  private async colors(job: ExportJob): Promise<C64Colors | ExportOutcome> {
    const keys: (keyof C64Colors)[] = C64Encoder.needs(job.indexed, job.spec)
    const set: string = PaintSettingsFiles.setOf(job.properties)
    const family: ColorFamily = PaintSettingsFiles.family(job.request.profile.profile)
    const known: C64Colors | undefined = (await this.exports.settings(job.request.folder))[family][set]
    if (keys.length === 0 || known !== undefined) return known ?? NO_COLORS
    return { kind: 'question', question: { kind: 'colors', keys, set, family } }
  }

  private async sheet(job: ExportJob): Promise<ExportOutcome> {
    const number = (key: string): number => { const value: SpriteProperty | undefined = job.properties[`warpengine.export.${key}`]; return typeof value === 'number' ? value : 0 }
    const png: string = PaintExportService.target(job, 'png')
    const files: string[] = await this.exports.writeSheet(job.request.sprite, { folder: job.request.folder, png, columns: number('columns'), padding: number('padding'), extrude: number('extrude'), meta: job.meta })
    return PaintExportService.done(job, files)
  }

  private async png(job: ExportJob): Promise<ExportOutcome> {
    const path: string = PaintExportService.target(job, 'png')
    await this.exports.writePng(job.indexed, path)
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

  private static target(job: ExportJob, extension: string): string {
    const named: SpriteProperty | undefined = job.properties['warpengine.export.path']
    const relative: string = typeof named === 'string' && named !== '' ? named.replace(/\.[^.]+$/, `.${extension}`) : `${job.spec.dir ?? 'gfx'}/${FilePath.basename(job.request.path).replace(/\.[^.]+$/, '')}.${extension}`
    job.properties['warpengine.export.path'] = relative
    return FilePath.join(job.request.folder, relative)
  }

  private static done(job: ExportJob, files: readonly string[]): ExportOutcome {
    return { kind: 'done', result: { kind: 'files', files }, properties: job.properties, changedPixels: job.changedPixels }
  }
}
