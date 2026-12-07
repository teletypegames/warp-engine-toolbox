/**
 * The WarpEngine Paint flows: *New Sprite…* from the current project's graphics profile, and the conversion of a
 * true-color Aseprite file into a new indexed one.
 *
 * @packageDocumentation
 */
import * as vscode from 'vscode'
import { NewSprites } from '@/domain/model/paint/sprite/new-sprite.model'
import { PaintAccess } from '@/domain/model/paint/editor/paint-access.model'
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { FilePath } from '@/domain/model/shared/path.model'
import type { GraphicsDescription, GraphicsPaletteDescription, GraphicsPresetDescription } from '@/domain/model/host/graphics-description.model'
import { ColorConversion } from '@/domain/model/paint/sprite/color-conversion.model'
import type { ConvertedSprite } from '@/domain/model/paint/sprite/color-conversion.model'
import type { Palette } from '@/domain/model/paint/sprite/palette.model'
import { SpriteSheets } from '@/domain/model/paint/file/sprite-sheet.model'
import type { SheetLayout } from '@/domain/model/paint/file/sprite-sheet.model'
import { C64Encoder } from '@/domain/model/paint/platform/commodore/c64-encoder.model'
import { ExportSpecs } from '@/domain/model/paint/format/export-spec.model'
import { PaintSettingsFiles } from '@/domain/model/paint/format/paint-settings.model'
import type { C64Colors } from '@/domain/model/paint/format/shared-colors.model'
import type { CellRule } from '@/domain/model/paint/sprite/cell-check.model'
import type { DitherMode } from '@/domain/model/paint/sprite/dithering.model'
import type { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { Project } from '@/domain/model/project/project.model'
import type { Message } from '@/domain/model/shared/message.model'
import type { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'
import { Dialogs } from '@/extension/ui/shared/dialogs'
import { t } from '@/extension/ui/shared/l10n'
import { SPRITE_EDITOR_VIEW } from '@/extension/view/paint/sprite-editor.provider'
import type { SpriteDocument } from '@/extension/view/paint/sprite.document'
import type { ProjectRegistry } from '@/extension/workspace/project/project.registry'

/** What {@link SpriteController} works with. */
export interface SpriteDependencies {
  /** Reads, writes and converts the sprite files. */
  readonly files: SpriteFileService
  /** The project's Paint settings (the shared colors a cell-based import keeps to). */
  readonly paintProject: PaintProjectService
  /** The current project, and the project of a file. */
  readonly projects: ProjectRegistry
}

/** Serves `warpengine.sprite.new` and the editor's conversion of a true-color file. */
export class SpriteController {
  /**
   * Creates the controller.
   *
   * @param deps - The file service and the project registry.
   */
  public constructor(private readonly deps: SpriteDependencies) {}

  /**
   * `warpengine.sprite.new`: asks for a preset of the current project's graphics profile, a palette when it has more,
   * and where to save; writes the new sprite and opens it in Paint.
   *
   * @throws {@link domain/model/shared/message.model!DomainError} When there is no project, or Paint is off for its platform.
   */
  public async newSprite(): Promise<void> {
    const project: Project | null = this.deps.projects.current()
    const profile: GraphicsDescription = SpriteController.profileOf(project)
    const preset: GraphicsPresetDescription | undefined = await SpriteController.canvas(profile)
    if (preset === undefined || project === null) return
    const palette: GraphicsPaletteDescription | undefined = await this.palette(profile)
    if (palette === undefined) return
    const target: vscode.Uri | undefined = await vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.file(FilePath.join(project.folder, `${preset.key}.aseprite`)), filters: { Aseprite: ['aseprite', 'ase'] }, title: t('New Image')
    })
    if (target === undefined) return
    await this.deps.files.save(target.fsPath, NewSprites.fromPreset({ profile: profile.profile, preset, palette }))
    await vscode.commands.executeCommand('vscode.openWith', target, SPRITE_EDITOR_VIEW)
  }

  /**
   * Converts the RGB file of an editor into a new indexed file next to it, on a palette the user picks (the file's own
   * swatches, the colors it uses, or a palette of the project's profile), after saying how many pixels change color,
   * and opens the new file.
   *
   * @param document - The editor's document.
   */
  public async convert(document: SpriteDocument): Promise<void> {
    const sprite: Sprite = document.sprite
    if (sprite.colorMode !== 'rgb') return
    const choice: NamedPalette | undefined = await Dialogs.pick(this.palettesFor(sprite, document.uri).map((palette: NamedPalette) => ({ label: palette.label, description: t('{0} colors', palette.palette.colors.length - 1), value: palette })), { title: t('Convert to Indexed'), placeHolder: t('The palette of the indexed file') })
    if (choice === undefined) return
    const converted: ConvertedSprite = this.deps.files.convert(sprite, choice.palette)
    const question: string = converted.changedPixels === 0
      ? t('Convert {0} to the {1} palette into a new file?', FilePath.basename(document.uri.fsPath), choice.label)
      : t('{0} pixels have no exact match in the {1} palette and change color. Convert into a new file?', converted.changedPixels, choice.label)
    if (!(await Dialogs.confirm(question, t('Convert')))) return
    const path: string = await this.deps.files.saveConverted(document.uri.fsPath, converted.sprite)
    await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.file(path), SPRITE_EDITOR_VIEW)
  }

  private palettesFor(sprite: Sprite, uri: vscode.Uri): NamedPalette[] {
    const own: NamedPalette[] = sprite.palette.colors.length > 1 ? [{ label: t('The file\'s palette'), palette: sprite.palette }] : []
    const profile: NamedPalette[] = (PaintAccess.profile(this.deps.projects.byFile(uri))?.palettes ?? []).map((palette: GraphicsPaletteDescription) => ({ label: palette.label, palette: NewSprites.palette(palette) }))
    return [...own, { label: t('The colors it uses'), palette: ColorConversion.used(sprite) }, ...profile]
  }

  /**
   * Saves a sprite the editor made (New Sprite from Selection) into a new file the user names, next to the file it
   * came from, and opens it.
   *
   * @param sprite - The sprite.
   * @param near - The file the editor shows.
   */
  public async saveNew(sprite: Sprite, near: vscode.Uri): Promise<void> {
    const target: vscode.Uri | undefined = await vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.file(FilePath.join(FilePath.dirname(near.fsPath), 'selection.aseprite')), filters: { Aseprite: ['aseprite', 'ase'] }, title: t('New Image')
    })
    if (target === undefined) return
    await this.deps.files.save(target.fsPath, sprite)
    await vscode.commands.executeCommand('vscode.openWith', target, SPRITE_EDITOR_VIEW)
  }

  /**
   * `warpengine.sprite.importImage`: a PNG into a new sprite of the current project's default palette — one frame, or
   * one per non-empty cell of a sprite sheet — after saying how many pixels change color; the PNG is not touched.
   *
   * @throws {@link domain/model/shared/message.model!DomainError} When Paint is off here, or the PNG cannot be read.
   */
  public async importImage(): Promise<void> {
    const profile: GraphicsDescription = SpriteController.profileOf(this.deps.projects.current())
    const palette: GraphicsPaletteDescription | undefined = profile.palettes[0]
    const choice: ImportChoice | null = palette === undefined ? null : await SpriteController.choose()
    if (palette === undefined || choice === null) return
    const picked: vscode.Uri = choice.file
    const converted: ConvertedSprite = await this.deps.files.importImage(picked.fsPath, choice.layout, NewSprites.palette(palette), choice.dither)
    const reduced: number = await this.fit(converted.sprite, profile, palette)
    const question: string = t('{0} frames; {1} pixels change color on the {2} palette. Import into a new file?', converted.sprite.frames.length, converted.changedPixels + reduced, palette.label)
    if (!(await Dialogs.confirm(question, t('Import')))) return
    const path: string = await this.deps.files.saveConverted(picked.fsPath, converted.sprite)
    await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.file(path), SPRITE_EDITOR_VIEW)
  }

  private static async choose(): Promise<ImportChoice | null> {
    const [file] = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { PNG: ['png'] }, title: t('Import Image') }) ?? []
    const layout: SheetLayout | null = file === undefined ? null : await SpriteController.layout()
    const dither: DitherMode | undefined = layout === null ? undefined : await SpriteController.dither()
    return file === undefined || layout === null || dither === undefined ? null : { file, layout, dither }
  }

  private async fit(sprite: Sprite, profile: GraphicsDescription, palette: GraphicsPaletteDescription): Promise<number> {
    const preset: GraphicsPresetDescription | undefined = profile.presets.find((item: GraphicsPresetDescription) => item.width === sprite.width && item.height === sprite.height)
    sprite.properties = { [NewSprites.PROFILE]: profile.profile, [NewSprites.PALETTE]: palette.key, ...(preset === undefined ? {} : { [NewSprites.PRESET]: preset.key }) }
    if (preset === undefined) return 0
    sprite.pixelRatio = { width: preset.pixelRatio[0], height: preset.pixelRatio[1] }
    const folder: string = this.deps.projects.current()?.folder ?? ''
    const colors: C64Colors | null = PaintSettingsFiles.colorsOf(await this.deps.paintProject.settings(folder), profile, PaintSettingsFiles.DEFAULT_SET) ?? null
    const rule: CellRule | null = C64Encoder.cellRule(sprite, ExportSpecs.parse(profile.exports[preset.export] ?? {}), preset.cell, colors)
    return rule === null ? 0 : this.deps.files.reduceCells(sprite, rule)
  }

  private static async dither(): Promise<DitherMode | undefined> {
    return Dialogs.pick([
      { label: t('Nearest color'), value: 'none' as const }, { label: t('Ordered dither (Bayer)'), value: 'ordered' as const }, { label: t('Error diffusion (Floyd–Steinberg)'), value: 'diffusion' as const }
    ], { title: t('Import Image'), placeHolder: t('How the colors are mapped to the palette') })
  }

  private static async layout(): Promise<SheetLayout | null> {
    const cell: string | undefined = await Dialogs.input({ title: t('Import Image'), prompt: t('Cell size of a sprite sheet, e.g. 16x16; empty for the whole image as one frame'), value: '' })
    if (cell === undefined) return null
    const layout: SheetLayout = SpriteSheets.cell(cell)
    if (layout.width === 0 || layout.height === 0) return layout
    const rest: string | undefined = await Dialogs.input({ title: t('Import Image'), prompt: t('Offset across, offset down and the gap between cells, in pixels'), value: '0, 0, 0' })
    return rest === undefined ? null : SpriteSheets.offsets(layout, rest)
  }

  private static async canvas(profile: GraphicsDescription): Promise<GraphicsPresetDescription | undefined> {
    const custom: GraphicsPresetDescription | null = profile.freeSize === null ? null : NewSprites.freePreset(0, 0, profile.presets[0]?.export ?? 'sheet')
    const items = [...profile.presets, ...(custom === null ? [] : [custom])].map((item: GraphicsPresetDescription) => ({
      label: item === custom ? t('Custom size…') : item.label, description: item === custom ? '' : `${String(item.width)}×${String(item.height)}`, value: item
    }))
    const picked: GraphicsPresetDescription | undefined = await Dialogs.pick(items, { title: t('New Image'), placeHolder: t('The canvas to start from') })
    return picked !== custom || profile.freeSize === null ? picked : SpriteController.customSize(picked, profile.freeSize)
  }

  private static async customSize(preset: GraphicsPresetDescription, limit: { readonly maxWidth: number, readonly maxHeight: number }): Promise<GraphicsPresetDescription | undefined> {
    const fits = (text: string): SheetLayout | null => {
      const size: SheetLayout = SpriteSheets.cell(text)
      return size.width >= 1 && size.height >= 1 && size.width <= limit.maxWidth && size.height <= limit.maxHeight ? size : null
    }
    const text: string | undefined = await Dialogs.input({ title: t('New Image'), value: '32x32', validateInput: (value: string) => (fits(value) === null ? t('Width x height, at most {0}x{1}', limit.maxWidth, limit.maxHeight) : null) })
    const size: SheetLayout | null = text === undefined ? null : fits(text)
    return size === null ? undefined : NewSprites.freePreset(size.width, size.height, preset.export)
  }

  private async palette(profile: GraphicsDescription): Promise<GraphicsPaletteDescription | undefined> {
    if (profile.palettes.length < 2) return profile.palettes[0]
    return Dialogs.pick(profile.palettes.map((item: GraphicsPaletteDescription) => ({ label: item.label, value: item })), { title: t('New Image'), placeHolder: t('The palette') })
  }

  private static profileOf(project: Project | null): GraphicsDescription {
    const refusal: Message | null = PaintAccess.refusal(project)
    const profile: GraphicsDescription | null = PaintAccess.profile(project)
    if (refusal !== null || profile === null) throw new DomainError(refusal ?? msg('WarpEngine Paint is not available here.'))
    return profile
  }
}

/** What the user chose for an image import. */
interface ImportChoice {
  readonly file: vscode.Uri
  readonly layout: SheetLayout
  readonly dither: DitherMode
}

/** A palette with its name in the picker. */
interface NamedPalette {
  readonly label: string
  readonly palette: Palette
}
