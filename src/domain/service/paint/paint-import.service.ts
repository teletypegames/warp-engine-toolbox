/**
 * *Import from File*: an indexed `.aseprite` source made from the graphics data a game already loads — an ACME
 * include (`gfx/*.asm`) or a binary — read back with the inverse of the export the preset's profile describes. The
 * original is never written: a trial export in memory tells whether Paint reproduces it byte for byte, and only then
 * is the pair registered in the project's `we.paint.json`, the original as the export's target.
 *
 * @module
 */
import { AcmeSources } from '../../model/paint/acme-source.model'
import { C64Encoder } from '../../model/paint/c64-encoder.model'
import { ExportBlocks } from '../../model/paint/export-blocks.model'
import { ExportSpecs } from '../../model/paint/export-spec.model'
import { ExportWrappers } from '../../model/paint/export-wrapper.model'
import { GraphicsDecoders } from '../../model/paint/graphics-decoder.model'
import { ImportSources } from '../../model/paint/import-source.model'
import { NewSprites } from '../../model/paint/new-sprite.model'
import { PaintExportEntries } from '../../model/paint/paint-export-entry.model'
import { PaintSettingsFiles } from '../../model/paint/paint-settings.model'
import { PixelTexts } from '../../model/paint/pixel-text.model'
import { DomainError, msg } from '../../model/shared/message.model'
import { FilePath } from '../../model/shared/path.model'
import type { AcmeItem, AcmeSection } from '../../model/paint/acme-source.model'
import type { C64Colors } from '../../model/paint/c64-encoder.model'
import type { GraphicsPaletteDescription, GraphicsPresetDescription } from '../../model/host/graphics-description.model'
import type { ColorFamily } from '../../model/paint/paint-settings.model'
import type { ExportSpec } from '../../model/paint/export-spec.model'
import type { ImportChoice, ImportDifference, ResolvedSection } from '../../model/paint/import-source.model'
import type { ImportJob, ImportOutcome, ImportRequest, ImportedSprite } from '../../model/paint/paint-import.model'
import type { PixelImage } from '../../model/paint/pixel-image.model'
import type { Sprite } from '../../model/paint/sprite.model'
import type { FileSystemRepository } from '../../repository/project/file-system.repository'
import type { SpriteExportService } from './sprite-export.service'
import type { SpriteFileService } from './sprite-file.service'

/** What {@link PaintImportService} works with. */
export interface PaintImportDependencies {
  /** Reads the original and its `!bin` includes. */
  readonly files: FileSystemRepository
  /** Writes the new sprites. */
  readonly sprites: SpriteFileService
  /** Reads and writes `we.paint.json`. */
  readonly exports: SpriteExportService
}

const EXTENSIONS: Readonly<Record<string, string>> = { acme: 'asm', c: 'c', bin: 'bin' }
const NO_COLORS: C64Colors = { background: 0, d022: 0, d023: 0, d025: 0, d026: 0 }

/** Imports graphics data into new sprites. */
export class PaintImportService {
  /**
   * Creates the service.
   *
   * @param deps - The files, the sprite files and the settings.
   */
  public constructor(private readonly deps: PaintImportDependencies) {}

  /**
   * The labelled sections of a source and how many bytes each holds, for choosing what to import.
   *
   * @param file - The source's absolute path.
   * @returns The sections with data, in order (a binary is one section without a label).
   * @throws {@link domain/model/shared/message.model!DomainError} When the file cannot be read or a value cannot be evaluated.
   */
  public async sections(file: string): Promise<ResolvedSection[]> {
    return (await this.read(file, null)).filter((section: ResolvedSection) => section.bytes.length > 0 || section.error !== null)
  }

  /**
   * Imports a file: one new sprite of the preset for all its data, or one per chosen label; then a trial export of
   * each in memory, and the pair registered in `we.paint.json` when it reproduces the original.
   *
   * @param request - The file, the profile, the preset, the labels, the new file, the form and the shared colors.
   * @returns The shared colors it needs first, or what it wrote.
   * @throws {@link domain/model/shared/message.model!DomainError} When the preset is not the profile's, the format has no import, the data does not fit it, or a new file would overwrite one.
   */
  public async import(request: ImportRequest): Promise<ImportOutcome> {
    const job: ImportJob | ImportOutcome = await this.job(request)
    if ('kind' in job) return job
    const choices: ImportChoice[] = ImportSources.choose(await this.read(request.file, job.spec), request.labels)
    if (choices.length > 1 && request.out !== null) throw new DomainError(msg('Several labels make several sprites: leave the new file\'s name out.'))
    const sprites: ImportedSprite[] = []
    for (const choice of choices) sprites.push(await this.one(job, choice))
    return { kind: 'done', sprites }
  }

  private async job(request: ImportRequest): Promise<ImportJob | ImportOutcome> {
    const blank: Sprite = PaintImportService.blank(request)
    const spec: ExportSpec = ExportSpecs.parse(request.profile.exports[PaintImportService.preset(request).export] ?? {})
    const colors: C64Colors | ImportOutcome = await this.colors(request, C64Encoder.needs(blank, spec))
    if ('kind' in colors) return colors
    return { request, spec, blank, colors, wrapper: request.wrapper ?? ImportSources.formOf(request.file) }
  }

  private async colors(request: ImportRequest, keys: readonly (keyof C64Colors)[]): Promise<C64Colors | ImportOutcome> {
    const family: ColorFamily = PaintSettingsFiles.family(request.profile.profile)
    const stored: C64Colors | undefined = (await this.deps.exports.settings(request.folder))[family][PaintSettingsFiles.DEFAULT_SET]
    if (keys.length === 0) return request.colors ?? stored ?? NO_COLORS
    const colors: C64Colors | null = request.colors ?? stored ?? null
    if (colors === null) return { kind: 'colors', keys, set: PaintSettingsFiles.DEFAULT_SET, family }
    if (stored === undefined) await this.deps.exports.saveColors(request.folder, family, PaintSettingsFiles.DEFAULT_SET, colors)
    return colors
  }

  private static preset(request: ImportRequest): GraphicsPresetDescription {
    const preset: GraphicsPresetDescription | undefined = request.profile.presets.find((item: GraphicsPresetDescription) => item.key === request.preset)
    if (preset !== undefined) return preset
    throw new DomainError(msg('The {0} profile has no preset {1} (it has {2}).', request.profile.profile, request.preset, request.profile.presets.map((item: GraphicsPresetDescription) => item.key).join(', ')))
  }

  private static blank(request: ImportRequest): Sprite {
    const wanted: string = request.palette ?? request.profile.palettes[0]?.key ?? ''
    const palette: GraphicsPaletteDescription | undefined = request.profile.palettes.find((item: GraphicsPaletteDescription) => item.key === wanted)
    if (palette === undefined) throw new DomainError(msg('The {0} profile has no palette {1}.', request.profile.profile, wanted))
    return NewSprites.fromPreset({ profile: request.profile.profile, preset: PaintImportService.preset(request), palette })
  }

  private async one(job: ImportJob, choice: ImportChoice): Promise<ImportedSprite> {
    const path: string = job.request.out ?? FilePath.join(job.request.folder, 'assets_src', `${ExportWrappers.label(choice.label ?? FilePath.basename(job.request.file))}.aseprite`)
    if (await this.deps.files.exists(path)) throw new DomainError(msg('{0} is already there; the import does not overwrite a file.', FilePath.relative(job.request.folder, path)))
    const multicolor: boolean = job.blank.pixelRatio.width === 2
    const images: PixelImage[] = GraphicsDecoders.decode({ bytes: choice.bytes, spec: job.spec, colors: job.colors, size: { width: job.blank.width, height: job.blank.height }, multicolor })
    const sprite: Sprite = PixelTexts.fill(job.blank, images.map((image: PixelImage) => ImportSources.rows(image)), false)
    await this.deps.sprites.save(path, sprite)
    const difference: ImportDifference | null = await this.trial(job, sprite)
    if (difference === null) await this.deps.exports.saveExport(job.request.folder, PaintExportEntries.key(job.request.folder, path), { path: PaintExportEntries.key(job.request.folder, job.request.file), wrapper: job.wrapper })
    return { path, label: choice.label, frames: images.length, skipped: choice.skipped, difference, registered: difference === null }
  }

  private async trial(job: ImportJob, sprite: Sprite): Promise<ImportedSprite['difference']> {
    const target: string = job.request.file.replace(/\.[^./\\]+$/, `.${EXTENSIONS[job.wrapper] ?? 'bin'}`)
    if (target !== job.request.file) return { kind: 'extension', path: FilePath.relative(job.request.folder, target) }
    const content: string | Uint8Array = ExportBlocks.render(ExportBlocks.of(sprite, job, ExportWrappers.label(FilePath.basename(target))), job.wrapper)
    return ImportSources.difference(await this.deps.files.readBytes(job.request.file), content)
  }

  private async read(file: string, spec: ExportSpec | null): Promise<ResolvedSection[]> {
    const form: string = ImportSources.formOf(file)
    if (form === 'c') throw new DomainError(msg('Reading C sources is not supported yet: import the ACME source or the binary.'))
    if (form === 'bin') {
      const bytes: Uint8Array = await this.deps.files.readBytes(file)
      const prg: boolean = /\.prg$/i.test(file) && spec?.loadAddress === null
      return [{ label: null, bytes: Array.from(prg ? bytes.subarray(2) : bytes), code: [], error: null }]
    }
    const sections: AcmeSection[] = AcmeSources.parse((await this.deps.files.readText(file)) ?? '')
    const resolved: ResolvedSection[] = []
    for (const section of sections) resolved.push(await this.resolve(file, section))
    return resolved
  }

  private async resolve(file: string, section: AcmeSection): Promise<ResolvedSection> {
    try {
      return { label: section.label, bytes: await this.bytes(file, section.items), code: section.code, error: null }
    } catch (error: unknown) {
      if (error instanceof DomainError) return { label: section.label, bytes: [], code: section.code, error: error.detail }
      throw error
    }
  }

  private async bytes(file: string, items: readonly AcmeItem[]): Promise<number[]> {
    const out: number[] = []
    for (const item of items) {
      if (item.kind === 'error') throw new DomainError(item.detail)
      if (item.kind === 'bytes') out.push(...item.bytes)
      else {
        const included: Uint8Array = await this.deps.files.readBytes(FilePath.join(FilePath.dirname(file), item.path)).catch(() => { throw new DomainError(msg('Line {0}: the import cannot read {1}.', item.line, item.path)) })
        out.push(...Array.from(included.subarray(item.skip, item.size === null ? undefined : item.skip + item.size)))
      }
    }
    return out
  }
}
