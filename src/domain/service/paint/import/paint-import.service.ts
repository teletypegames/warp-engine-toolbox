/**
 * *Import from File*: an indexed `.aseprite` source made from the graphics data a game already loads — an ACME
 * include (`gfx/*.asm`), a binary, or a TIC-80 text cart's tiles at a place — read back with the inverse of the
 * export the preset's profile describes. The original is never written: a trial export in memory tells whether Paint
 * reproduces it byte for byte, and only then is the pair registered in the project's `we.paint.json`, the original as
 * the export's target (a TIC-80 sprite keeps its cart and place in itself).
 *
 * @module
 */
import { AcmeSources } from '@/domain/model/paint/import/acme-source.model'
import { C64Encoder } from '@/domain/model/paint/platform/commodore/c64-encoder.model'
import { ExportBlocks } from '@/domain/model/paint/export/export-blocks.model'
import { ExportSpecs } from '@/domain/model/paint/format/export-spec.model'
import { ExportWrappers } from '@/domain/model/paint/format/export-wrapper.model'
import { GraphicsDecoders } from '@/domain/model/paint/export/graphics-decoder.model'
import { ImportSources } from '@/domain/model/paint/import/import-source.model'
import { NewSprites } from '@/domain/model/paint/sprite/new-sprite.model'
import { PaintExportEntries } from '@/domain/model/paint/format/paint-export-entry.model'
import { PaintSettingsFiles } from '@/domain/model/paint/format/paint-settings.model'
import { PixelTexts } from '@/domain/model/paint/sprite/pixel-text.model'
import { Tic80Carts } from '@/domain/model/paint/platform/tic80/tic80-cart.model'
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { FilePath } from '@/domain/model/shared/path.model'
import { TIC80_HASH } from '@/domain/service/paint/platform/tic80/tic80-cart.service'
import type { ScreenOptions } from '@/domain/model/paint/format/paint-codec.model'
import type { AcmeItem, AcmeSection } from '@/domain/model/paint/import/acme-source.model'
import type { C64Colors } from '@/domain/model/paint/format/shared-colors.model'
import type { GraphicsPaletteDescription, GraphicsPresetDescription } from '@/domain/model/host/graphics-description.model'
import type { ExportSpec } from '@/domain/model/paint/format/export-spec.model'
import type { ImportChoice, ImportDifference, ResolvedSection } from '@/domain/model/paint/import/import-source.model'
import type { ImportJob, ImportOutcome, ImportRequest, ImportedSprite } from '@/domain/model/paint/import/paint-import.model'
import type { PaintExportEntry } from '@/domain/model/paint/format/paint-export-entry.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite, SpriteFrame } from '@/domain/model/paint/sprite/sprite.model'
import type { Tic80Place } from '@/domain/model/paint/platform/tic80/tic80-cart.model'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'
import type { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import type { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'

/** What {@link PaintImportService} works with. */
export interface PaintImportDependencies {
  /** Reads the original and its `!bin` includes. */
  readonly files: FileSystemRepository
  /** Writes the new sprites. */
  readonly sprites: SpriteFileService
  /** Reads and writes `we.paint.json`. */
  readonly paintProject: PaintProjectService
}

const NO_COLORS: C64Colors = { background: 0, d022: 0, d023: 0, d025: 0, d026: 0 }

const EMPTY_TILE: string = '0'.repeat(64)

/** The pictures decoded from one choice, and how many tiles of them the export keeps. */
interface Decoded {
  readonly images: PixelImage[]
  readonly count: number | null
  /** A screen set's settings for its export entry, or `null`. */
  readonly screen: ScreenOptions | null
}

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
   * @param folder - The project folder (a `!bin` path is read from it first, as ACME run there does).
   * @param file - The source's absolute path.
   * @returns The sections with data, in order (a binary is one section without a label).
   * @throws {@link domain/model/shared/message.model!DomainError} When the file cannot be read or a value cannot be evaluated.
   */
  public async sections(folder: string, file: string): Promise<ResolvedSection[]> {
    return (await this.read({ folder, file }, null)).filter((section: ResolvedSection) => section.bytes.length > 0 || section.error !== null)
  }

  /**
   * Imports a file: one new sprite of the preset for all its data, or one per chosen label; then a trial export of
   * each in memory, and the pair registered in `we.paint.json` when it reproduces the original.
   *
   * With a TIC-80 place it reads the cart's tiles there into one sprite of the preset (its frames side by side), stores
   * the cart and the place in the sprite, and compares the rows its export would write with the cart's.
   *
   * @param request - The file, the profile, the preset, the labels, the new file, the form and the shared colors.
   * @returns The shared colors it needs first, or what it wrote.
   * @throws {@link domain/model/shared/message.model!DomainError} When the file is outside the project folder, the preset is not the profile's, the format has no import, the data does not fit it, a new file would overwrite one, the given shared colors lack one the format needs, are out of range or differ from the ones `we.paint.json` keeps, or a TIC-80 place is no place or its frames do not fit in the bank.
   */
  public async import(request: ImportRequest): Promise<ImportOutcome> {
    if (!FilePath.isInside(request.folder, request.file)) throw new DomainError(msg('{0} is outside the project folder: copy it into the project first, the import registers it by its path in the project.', request.file))
    if (request.place !== undefined && request.place !== null) return this.cart(request, request.place)
    const job: ImportJob | ImportOutcome = await this.job(request)
    if ('kind' in job) return job
    const choices: ImportChoice[] = ImportSources.choose(await this.read(request, job.spec), request.labels)
    if (choices.length > 1 && request.out !== null) throw new DomainError(msg('Several labels make several sprites: leave the new file\'s name out.'))
    const sprites: ImportedSprite[] = []
    for (const choice of choices) sprites.push(await this.one(job, choice))
    return { kind: 'done', sprites }
  }

  private async cart(request: ImportRequest, at: string): Promise<ImportOutcome> {
    const place: Tic80Place | null = Tic80Carts.parsePlace(at)
    if (place === null) throw new DomainError(msg('{0} is no TIC-80 place: write it as SPRITES:<bank 0–7>:<first tile 0–255> or TILES:<bank>:<tile>.', at))
    const label: string = ExportWrappers.label(request.labels?.[0] ?? FilePath.basename(request.file))
    const path: string = request.out ?? FilePath.join(request.folder, 'assets_src', `${label}.aseprite`)
    if (await this.deps.files.exists(path)) throw new DomainError(msg('{0} is already there; the import does not overwrite a file.', FilePath.relative(request.folder, path)))
    const rows: Map<number, string> = Tic80Carts.read((await this.deps.files.readText(request.file)) ?? '', Tic80Carts.section(place))
    const start: Sprite = PaintImportService.blank(request)
    const read: Sprite = Tic80Carts.fromCart(PaintImportService.framed(start, request.frames ?? 1), place, rows)
    const properties = { ...start.properties, 'warpengine.tic80.cart': FilePath.relative(request.folder, request.file), 'warpengine.tic80.place': Tic80Carts.formatPlace(place), [TIC80_HASH]: Tic80Carts.hash(rows, Tic80Carts.ids(read, place)) }
    const sprite: Sprite = { ...read, layers: read.layers.map((layer) => ({ ...layer, name: 'Layer 1' })), properties }
    await this.deps.sprites.save(path, sprite)
    const difference: ImportDifference | null = PaintImportService.tileDifference(Tic80Carts.rows(sprite, place), rows)
    return { kind: 'done', sprites: [{ path, label, frames: sprite.frames.length, skipped: [], difference, registered: difference === null, place: Tic80Carts.formatPlace(place) }] }
  }

  private static framed(sprite: Sprite, count: number): Sprite {
    const frame: SpriteFrame = sprite.frames[0] ?? { duration: 100 }
    return { ...sprite, frames: Array.from({ length: Math.max(1, count) }, () => ({ ...frame })) }
  }

  private static tileDifference(written: ReadonlyMap<number, string>, cart: ReadonlyMap<number, string>): ImportDifference | null {
    const at: number | undefined = [...written.keys()].find((id: number) => written.get(id)?.toLowerCase() !== (cart.get(id) ?? EMPTY_TILE).toLowerCase())
    return at === undefined ? null : { kind: 'tile', at }
  }

  private async job(request: ImportRequest): Promise<ImportJob | ImportOutcome> {
    const blank: Sprite = PaintImportService.blank(request)
    const spec: ExportSpec = ExportSpecs.parse(request.profile.exports[PaintImportService.preset(request).export] ?? {})
    const colors: C64Colors | ImportOutcome = await this.colors(request, C64Encoder.needs(blank, spec))
    if ('kind' in colors) return colors
    return { request, spec, blank, colors, wrapper: request.wrapper ?? ImportSources.formOf(request.file) }
  }

  private async colors(request: ImportRequest, keys: readonly (keyof C64Colors)[]): Promise<C64Colors | ImportOutcome> {
    const { profile, colors: given } = request
    const [family, limit] = [PaintSettingsFiles.family(profile), PaintSettingsFiles.limit(profile)]
    const stored: C64Colors | undefined = PaintSettingsFiles.colorsOf(await this.deps.paintProject.settings(request.folder), profile, PaintSettingsFiles.DEFAULT_SET)
    const checked: C64Colors | null = given === null ? null : ImportSources.colors(given, keys, limit)
    PaintImportService.refuseOther(given, stored)
    if (stored !== undefined || keys.length === 0) return stored ?? checked ?? NO_COLORS
    if (checked === null) return { kind: 'colors', keys, set: PaintSettingsFiles.DEFAULT_SET, family, limit }
    await this.deps.paintProject.saveColors(request.folder, family, PaintSettingsFiles.DEFAULT_SET, checked)
    return checked
  }

  private static refuseOther(given: Partial<C64Colors> | null, stored: C64Colors | undefined): void {
    if (stored === undefined || given === null || !ImportSources.differ(given, stored)) return
    throw new DomainError(msg('we.paint.json already has the shared colors {0}, and every export uses them: change them in we.paint.json to import with {1}.', ImportSources.colorText(stored), ImportSources.colorText(given)))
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
    const decoded: Decoded = PaintImportService.decode(job, choice)
    const sprite: Sprite = PixelTexts.fill(job.blank, decoded.images.map((image: PixelImage) => ImportSources.rows(image)), false)
    await this.deps.sprites.save(path, sprite)
    const difference: ImportDifference | null = await this.trial(job, sprite, decoded)
    const { folder, file } = job.request
    const entry: PaintExportEntry = { path: PaintExportEntries.key(folder, file), wrapper: job.wrapper, ...(decoded.count === null ? {} : { count: decoded.count }), ...PaintImportService.screenEntry(decoded.screen) }
    if (difference === null) await this.deps.paintProject.saveExport(folder, PaintExportEntries.key(folder, path), entry)
    return { path, label: choice.label, frames: decoded.images.length, skipped: choice.skipped, difference, registered: difference === null }
  }

  private static decode(job: ImportJob, choice: ImportChoice): Decoded {
    const decode = { bytes: choice.bytes, spec: job.spec, colors: job.colors, size: { width: job.blank.width, height: job.blank.height }, multicolor: job.blank.pixelRatio.width === 2 }
    return { images: GraphicsDecoders.decode(decode), count: GraphicsDecoders.count(decode), screen: GraphicsDecoders.screen(decode) }
  }

  private static screenEntry(screen: ScreenOptions | null): PaintExportEntry {
    if (screen === null) return {}
    const pairs: [string, string | null][] = [['bands', screen.bands], ['rows', screen.rows], ['codes', screen.codes], ['colors', screen.colors], ['map', screen.map]]
    return Object.fromEntries(pairs.filter((pair): pair is [string, string] => pair[1] !== null))
  }

  private async trial(job: ImportJob, sprite: Sprite, decoded: Decoded): Promise<ImportedSprite['difference']> {
    const target: string = ExportWrappers.target(job.request.file, job.wrapper)
    if (target !== job.request.file) return { kind: 'extension', path: FilePath.relative(job.request.folder, target) }
    const content: string | Uint8Array = ExportBlocks.render(ExportBlocks.of(sprite, { ...job, count: decoded.count, screen: decoded.screen }, ExportWrappers.label(FilePath.basename(target))), job.wrapper)
    return ImportSources.difference(await this.deps.files.readBytes(job.request.file), content)
  }

  private async read(where: Where, spec: ExportSpec | null): Promise<ResolvedSection[]> {
    const file: string = where.file
    const form: string = ImportSources.formOf(file)
    if (form === 'c') throw new DomainError(msg('Reading C sources is not supported yet: import the ACME source or the binary.'))
    if (form === 'bin') {
      const bytes: Uint8Array = await this.deps.files.readBytes(file)
      const prg: boolean = /\.prg$/i.test(file) && spec?.loadAddress === null
      return [{ label: null, bytes: Array.from(prg ? bytes.subarray(2) : bytes), code: [], error: null }]
    }
    const sections: AcmeSection[] = AcmeSources.parse((await this.deps.files.readText(file)) ?? '')
    const resolved: ResolvedSection[] = []
    for (const section of sections) resolved.push(await this.resolve(where, section))
    return resolved
  }

  private async resolve(where: Where, section: AcmeSection): Promise<ResolvedSection> {
    try {
      return { label: section.label, bytes: await this.bytes(where, section.items), code: section.code, error: null }
    } catch (error: unknown) {
      if (error instanceof DomainError) return { label: section.label, bytes: [], code: section.code, error: error.detail }
      throw error
    }
  }

  private async bytes(where: Where, items: readonly AcmeItem[]): Promise<number[]> {
    const out: number[] = []
    for (const item of items) {
      if (item.kind === 'error') throw new DomainError(item.detail)
      if (item.kind === 'bytes') out.push(...item.bytes)
      else {
        const included: Uint8Array = await this.included(where, item.path).catch(() => { throw new DomainError(msg('Line {0}: the import cannot read {1}.', item.line, item.path)) })
        out.push(...Array.from(included.subarray(item.skip, item.size === null ? undefined : item.skip + item.size)))
      }
    }
    return out
  }

  private async included(where: Where, path: string): Promise<Uint8Array> {
    const fromProject: string = FilePath.join(where.folder, path)
    return this.deps.files.readBytes(await this.deps.files.exists(fromProject) ? fromProject : FilePath.join(FilePath.dirname(where.file), path))
  }
}

/** The project folder and the file an import reads. */
interface Where {
  readonly folder: string
  readonly file: string
}
