/**
 * `WarpEngine: Export Sprite`: the active Paint sprite into the game's own format, as the platform's graphics
 * profile says — TIC-80 tiles into a text cart, C64 data into a generated include file, an indexed PNG — asking once
 * for what it needs and keeping the answers in the sprite (undoable) or the project's `.warpengine/paint.json`.
 *
 * @packageDocumentation
 */
import * as vscode from 'vscode'
import type { AsepriteDepth } from '../../../domain/model/paint/aseprite-header.model'
import { C64Encoder } from '../../../domain/model/paint/c64-encoder.model'
import { ColorConversion } from '../../../domain/model/paint/color-conversion.model'
import type { ConvertedSprite } from '../../../domain/model/paint/color-conversion.model'
import { ExportSpecs } from '../../../domain/model/paint/export-spec.model'
import { NewSprites } from '../../../domain/model/paint/new-sprite.model'
import { PaintAccess } from '../../../domain/model/paint/paint-access.model'
import { PaintSettingsFiles } from '../../../domain/model/paint/paint-settings.model'
import { Tic80Carts } from '../../../domain/model/paint/tic80-cart.model'
import { Tic80Maps } from '../../../domain/model/paint/tic80-map.model'
import type { MapPlace } from '../../../domain/model/paint/tic80-map.model'
import { DomainError, msg } from '../../../domain/model/shared/message.model'
import { FilePath } from '../../../domain/model/shared/path.model'
import { TIC80_HASH } from '../../../domain/service/paint/sprite-export.service'
import type { GraphicsDescription, GraphicsPresetDescription } from '../../../domain/model/host/graphics-description.model'
import type { C64Colors } from '../../../domain/model/paint/c64-encoder.model'
import type { EngineMeta } from '../../../domain/model/paint/engine-metadata.model'
import type { CellRule } from '../../../domain/model/paint/cell-check.model'
import type { ExportSpec } from '../../../domain/model/paint/export-spec.model'
import type { Sprite, SpriteProperty } from '../../../domain/model/paint/sprite.model'
import type { Tic80Place } from '../../../domain/model/paint/tic80-cart.model'
import type { Project } from '../../../domain/model/project/project.model'
import type { CartState, SpriteExportService } from '../../../domain/service/paint/sprite-export.service'
import type { SpriteFileService } from '../../../domain/service/paint/sprite-file.service'
import { Dialogs } from '../../ui/shared/dialogs'
import { t } from '../../ui/shared/l10n'
import { ExportDialogs } from '../../ui/paint/export.dialogs'
import type { SpriteEditorProvider } from '../../view/paint/sprite-editor.provider'
import type { SpriteDocument } from '../../view/paint/sprite.document'
import type { ProjectRegistry } from '../../workspace/project/project.registry'

/** What {@link SpriteExportController} works with. */
export interface SpriteExportDependencies {
  /** Writes the exports. */
  readonly exports: SpriteExportService
  /** Writes the cart's version of a sprite. */
  readonly files: SpriteFileService
  /** The project of the sprite. */
  readonly projects: ProjectRegistry
}

/** A sprite to export: from an editor, or a file no editor has open. */
export interface ExportTarget {
  /** The sprite. */
  readonly sprite: Sprite
  /** Its file. */
  readonly uri: vscode.Uri
  /** Its editor's document, or `null` when it is not open. */
  readonly document: SpriteDocument | null
  /** The file's color depth, kept when the answers are written into the file. */
  readonly depth: AsepriteDepth
}

/** One export in progress. */
interface Job extends ExportTarget {
  /** The sprite as the hardware takes it: the sprite itself, or an RGB one indexed on the target palette. */
  readonly indexed: Sprite
  /** How many pixels of an RGB sprite took the nearest palette color. */
  readonly changed: number
  readonly project: Project
  readonly spec: ExportSpec
  readonly meta: EngineMeta | null
  readonly quiet: boolean
  readonly properties: Record<string, SpriteProperty>
}

const METAS: readonly EngineMeta[] = ['aseprite_json', 'godot_tres', 'love_lua']

/** Serves `warpengine.sprite.export`. */
export class SpriteExportController {
  private editor: SpriteEditorProvider | null = null

  /**
   * Creates the controller.
   *
   * @param deps - The export and file services and the project registry.
   */
  public constructor(private readonly deps: SpriteExportDependencies) {}

  /**
   * Tells the controller the Paint editor, whose active sprite it exports.
   *
   * @param editor - The editor provider.
   */
  public attach(editor: SpriteEditorProvider): void {
    this.editor = editor
  }

  /**
   * `warpengine.sprite.export`: exports the active Paint sprite, then says what was written.
   *
   * @throws {@link domain/model/shared/message.model!DomainError} When no Paint sprite is active, Paint is off, or the sprite does not fit the format.
   */
  public async export(): Promise<void> {
    const document: SpriteDocument = this.active()
    const done: string | null = await this.exportSprite({ sprite: document.sprite, uri: document.uri, document, depth: document.depth }, false)
    if (done !== null) Dialogs.info(done)
  }

  /**
   * Exports a sprite; the answers it needs are kept in the sprite (through its editor when it is open, else in its
   * file).
   *
   * @param target - The sprite, its file and its editor's document.
   * @param quiet - `true` asks nothing: a sprite that needs an answer is skipped (Export All, export on save).
   * @returns What was written, or `null` when it was cancelled or skipped.
   * @throws {@link domain/model/shared/message.model!DomainError} When Paint is off for the sprite's project, or the sprite does not fit the format.
   */
  public async exportSprite(target: ExportTarget, quiet: boolean): Promise<string | null> {
    const job: Job | null = await this.job(target, quiet)
    if (job === null) return null
    const done: string | null = await this.run(job)
    await this.remember(job)
    return done !== null && job.changed > 0 ? `${done} ${t('{0} pixels took the nearest palette color.', job.changed)}` : done
  }

  private async job(target: ExportTarget, quiet: boolean): Promise<Job | null> {
    const project: Project | null = this.deps.projects.byFile(target.uri)
    const profile: GraphicsDescription | null = PaintAccess.profile(project)
    if (project === null || profile === null) throw new DomainError(PaintAccess.refusal(project) ?? msg('WarpEngine Paint is not available here.'))
    const preset: GraphicsPresetDescription | undefined = await this.preset(target.sprite, profile, quiet)
    if (preset === undefined) return null
    const meta: EngineMeta | null = METAS.find((item: EngineMeta) => item === profile.meta) ?? null
    const spec: ExportSpec = ExportSpecs.parse(profile.exports[preset.export] ?? {})
    const indexed: ConvertedSprite = spec.format === 'png_sheet' ? { sprite: target.sprite, changedPixels: 0 } : ColorConversion.indexed(target.sprite, PaintAccess.hardwarePalette(profile, target.sprite))
    return { ...target, indexed: indexed.sprite, changed: indexed.changedPixels, project, meta, quiet, spec, properties: { ...target.sprite.properties, [NewSprites.PRESET]: preset.key } }
  }


  private active(): SpriteDocument {
    return this.editor?.activeDocument() ?? this.refuse()
  }

  private refuse(): never {
    throw new DomainError(msg('Open a sprite in WarpEngine Paint first.'))
  }

  private async run(job: Job): Promise<string | null> {
    if (job.spec.wrappers.includes('tic80_lua')) return job.spec.encoder === 'tilemap' ? this.tic80Map(job) : this.tic80(job)
    if (job.spec.format === 'png_sheet') return this.sheet(job)
    return job.spec.format === 'png_indexed' ? this.png(job) : this.c64(job)
  }

  private async sheet(job: Job): Promise<string> {
    const columns: SpriteProperty | undefined = job.properties['warpengine.export.columns']
    const files: string[] = await this.deps.exports.writeSheet(job.sprite, { folder: job.project.folder, png: this.target(job, 'png'), columns: typeof columns === 'number' ? columns : 0, meta: job.meta })
    return t('Wrote {0}.', files.map((file: string) => FilePath.relative(job.project.folder, file)).join(', '))
  }

  /**
   * The cell rule of a sprite's export: its preset's cell and the project's shared colors.
   *
   * @param sprite - The sprite.
   * @param near - The sprite's file.
   * @returns The rule, or `null` for a sprite without cells or outside a Paint project.
   */
  public async cellRule(sprite: Sprite, near: vscode.Uri): Promise<CellRule | null> {
    const project: Project | null = this.deps.projects.byFile(near)
    const profile: GraphicsDescription | null = PaintAccess.profile(project)
    const preset: GraphicsPresetDescription | undefined = profile?.presets.find((item: GraphicsPresetDescription) => item.key === sprite.properties[NewSprites.PRESET])
    if (project === null || profile === null || preset === undefined) return null
    const colors: C64Colors | null = (await this.deps.exports.settings(project.folder)).c64[SpriteExportController.setOf(sprite)] ?? null
    return C64Encoder.cellRule(sprite, ExportSpecs.parse(profile.exports[preset.export] ?? {}), preset.cell, colors)
  }

  private static setOf(sprite: Sprite): string {
    const set: SpriteProperty | undefined = sprite.properties[PaintSettingsFiles.SET_PROPERTY]
    return typeof set === 'string' ? set : PaintSettingsFiles.DEFAULT_SET
  }

  private async preset(sprite: Sprite, profile: GraphicsDescription, quiet: boolean): Promise<GraphicsPresetDescription | undefined> {
    const named: GraphicsPresetDescription | undefined = profile.presets.find((preset: GraphicsPresetDescription) => preset.key === sprite.properties[NewSprites.PRESET])
    if (named !== undefined) return named
    if (profile.freeSize !== null) return NewSprites.freePreset(sprite.width, sprite.height, profile.presets[0]?.export ?? 'sheet')
    const fitting: GraphicsPresetDescription[] = profile.presets.filter((preset: GraphicsPresetDescription) => preset.width === sprite.width && preset.height === sprite.height)
    return fitting.length === 1 ? fitting[0] : SpriteExportController.ask(quiet, async () => ExportDialogs.preset(fitting.length > 0 ? fitting : profile.presets))
  }

  private async tic80(job: Job): Promise<string | null> {
    const place: Tic80Place | undefined = Tic80Carts.parsePlace(job.properties['warpengine.tic80.place']) ?? await SpriteExportController.ask(job.quiet, async () => ExportDialogs.place())
    const cart: string | undefined = place === undefined ? undefined : await this.cart(job)
    if (place === undefined || cart === undefined) return null
    job.properties['warpengine.tic80.place'] = Tic80Carts.formatPlace(place)
    const overlaps: string[] = await this.deps.exports.overlaps(job.project.folder, { ...job.indexed, properties: job.properties }, job.uri.fsPath)
    if (overlaps.length > 0) throw new DomainError(msg('The tiles of this sprite overlap those of {0}: pick another first tile.', overlaps.join(', ')))
    const state: CartState = await this.deps.exports.cartState({ ...job.indexed, properties: job.properties }, place, cart)
    if (state.changed && !(await this.overwrite(job, place, state))) return null
    job.properties[TIC80_HASH] = await this.deps.exports.writeTic80(job.indexed, place, cart)
    const spr: { id: number, step: number } = Tic80Carts.sprId(job.indexed, place)
    return t('Wrote the tiles into {0}. In the code: spr({1} + frame * {2}, x, y, 0, 1, 0, 0, {3}, {4})', FilePath.basename(cart), spr.id, spr.step, job.indexed.width / 8, job.indexed.height / 8)
  }

  private async tic80Map(job: Job): Promise<string | null> {
    const place: Tic80Place | undefined = Tic80Carts.parsePlace(job.properties['warpengine.tic80.place']) ?? await SpriteExportController.ask(job.quiet, async () => ExportDialogs.place())
    const map: MapPlace | undefined = Tic80Maps.parsePlace(job.properties['warpengine.tic80.map']) ?? await SpriteExportController.ask(job.quiet, async () => ExportDialogs.mapPlace())
    const cart: string | undefined = place === undefined || map === undefined ? undefined : await this.cart(job)
    if (place === undefined || map === undefined || cart === undefined) return null
    const tiles: Tic80Place = { ...place, section: 'TILES' }
    Object.assign(job.properties, { 'warpengine.tic80.place': Tic80Carts.formatPlace(tiles), 'warpengine.tic80.map': `${String(map.x)},${String(map.y)}` })
    const written: { tiles: number, hash: string } = await this.deps.exports.writeTic80Map(job.indexed, { ...tiles, map }, cart)
    job.properties[TIC80_HASH] = written.hash
    return t('Wrote {0} tiles from tile {1} and the map at {2},{3} into {4}. In the code: map({2}, {3}, {5}, {6})', written.tiles, tiles.tile, map.x, map.y, FilePath.basename(cart), job.indexed.width / 8, job.indexed.height / 8)
  }

  private async cart(job: Job): Promise<string | undefined> {
    const named: SpriteProperty | undefined = job.properties['warpengine.tic80.cart']
    if (typeof named === 'string' && named !== '') return FilePath.join(job.project.folder, named)
    const carts: string[] = await this.deps.exports.carts(job.project.folder)
    if (carts.length === 0) throw new DomainError(msg('The project has no TIC-80 text cart (a .lua with -- <TILES> or -- <PALETTE>).'))
    const cart: string | undefined = carts.length === 1 ? carts[0] : job.quiet ? undefined : await ExportDialogs.cart(job.project.folder, carts)
    if (cart !== undefined) job.properties['warpengine.tic80.cart'] = FilePath.relative(job.project.folder, cart)
    return cart
  }

  private async overwrite(job: Job, place: Tic80Place, state: CartState): Promise<boolean> {
    if (job.quiet) return false
    const [overwrite, keep] = [t('Overwrite'), t('Save the cart\'s version')]
    const answer: string | undefined = await Dialogs.choose(t('The cart\'s tiles of this sprite changed since the last export (edited in TIC-80?).'), t('Overwrite them, or save the cart\'s version as a new file next to this one to compare.'), overwrite, keep)
    if (answer !== keep) return answer === overwrite
    const path: string = await this.deps.files.saveConverted(job.uri.fsPath.replace(/\.[^.]+$/, '.cart.aseprite'), Tic80Carts.fromCart(job.indexed, place, state.rows))
    await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.file(path), 'warpengine.spriteEditor')
    return false
  }

  private async c64(job: Job): Promise<string | null> {
    const wrapper: string | undefined = typeof job.properties['warpengine.export.wrapper'] === 'string' ? job.properties['warpengine.export.wrapper'] : job.quiet ? undefined : await ExportDialogs.wrapper(job.spec.wrappers.length > 0 ? job.spec.wrappers : ['acme'])
    const colors: C64Colors | undefined = wrapper === undefined ? undefined : await this.colors(job)
    if (wrapper === undefined || colors === undefined) return null
    job.properties['warpengine.export.wrapper'] = wrapper
    const path: string = this.target(job, { acme: 'asm', c: 'c', bin: 'bin' }[wrapper] ?? 'asm')
    await this.deps.exports.writeC64(job.indexed, { spec: job.spec, colors, wrapper, path })
    return t('Wrote {0}.', FilePath.relative(job.project.folder, path))
  }

  private async colors(job: Job): Promise<C64Colors | undefined> {
    const keys = C64Encoder.needs(job.indexed, job.spec)
    const set: string = typeof job.properties[PaintSettingsFiles.SET_PROPERTY] === 'string' ? String(job.properties[PaintSettingsFiles.SET_PROPERTY]) : PaintSettingsFiles.DEFAULT_SET
    const known: C64Colors | undefined = (await this.deps.exports.settings(job.project.folder)).c64[set]
    if (keys.length === 0 || known !== undefined) return known ?? { background: 0, d022: 0, d023: 0, d025: 0, d026: 0 }
    if (job.quiet) return undefined
    const asked: C64Colors | undefined = await ExportDialogs.colors(keys, set)
    if (asked !== undefined) await this.deps.exports.saveColors(job.project.folder, set, asked)
    return asked
  }

  private async png(job: Job): Promise<string> {
    const path: string = this.target(job, 'png')
    await this.deps.exports.writePng(job.indexed, path)
    return t('Wrote {0}.', FilePath.relative(job.project.folder, path))
  }

  private target(job: Job, extension: string): string {
    const named: SpriteProperty | undefined = job.properties['warpengine.export.path']
    const relative: string = typeof named === 'string' && named !== '' ? named.replace(/\.[^.]+$/, `.${extension}`) : `${job.spec.dir ?? 'gfx'}/${FilePath.basename(job.uri.fsPath).replace(/\.[^.]+$/, '')}.${extension}`
    job.properties['warpengine.export.path'] = relative
    return FilePath.join(job.project.folder, relative)
  }

  private static async ask<T>(quiet: boolean, question: () => Promise<T | undefined>): Promise<T | undefined> {
    return quiet ? undefined : question()
  }

  private async remember(job: Job): Promise<void> {
    if (JSON.stringify(job.properties) === JSON.stringify(job.sprite.properties)) return
    if (job.document !== null) this.editor?.applyHostEdit(job.document, { kind: 'properties', before: { ...job.sprite.properties }, after: job.properties })
    else await this.deps.files.save(job.uri.fsPath, { ...job.sprite, properties: job.properties }, job.depth)
  }
}
