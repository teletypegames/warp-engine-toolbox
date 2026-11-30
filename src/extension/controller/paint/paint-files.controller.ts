/**
 * The file flows of WarpEngine Paint besides the sprites: palette files imported (also by the *Import Palette…*
 * command into the active editor) and exported, and the reference image picked and read back.
 *
 * @packageDocumentation
 */
import * as vscode from 'vscode'
import { DomainError, msg } from '../../../domain/model/shared/message.model'
import { FilePath } from '../../../domain/model/shared/path.model'
import type { PaletteColor } from '../../../domain/model/paint/palette.model'
import type { ReferenceMessage } from '../../../domain/model/paint/sprite-message.model'
import type { GifJob } from '../../../domain/model/paint/gif-writer.model'
import type { Sprite, SpriteProperty } from '../../../domain/model/paint/sprite.model'
import type { SpriteFileService } from '../../../domain/service/paint/sprite-file.service'
import { t } from '../../ui/shared/l10n'

/** The sprite property holding the reference image's path, relative to the sprite file. */
export const REFERENCE_PROPERTY = 'warpengine.reference'

const MEDIA_TYPES: Readonly<Record<string, string>> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }

/** Where an imported palette goes: the active Paint editor. */
export interface PaletteTarget {
  /**
   * Sends colors to the active editor.
   *
   * @param colors - The colors.
   * @returns `false` when no Paint editor is active.
   */
  paletteToActive(colors: readonly PaletteColor[]): boolean
}

/** Serves `warpengine.sprite.importPalette` and the editor's palette and reference requests. */
export class PaintFilesController {
  private target: PaletteTarget | null = null

  /**
   * Creates the controller.
   *
   * @param files - Reads and writes the files.
   */
  public constructor(private readonly files: SpriteFileService) {}

  /**
   * Tells the controller where the Import Palette… command sends the colors.
   *
   * @param target - The Paint editor provider.
   */
  public attach(target: PaletteTarget): void {
    this.target = target
  }

  /**
   * `warpengine.sprite.importPalette`: asks for a palette file and gives it to the active Paint editor.
   *
   * @throws {@link domain/model/shared/message.model!DomainError} When no Paint editor is active.
   */
  public async importPaletteCommand(): Promise<void> {
    const colors: PaletteColor[] | null = await this.importPalette()
    if (colors !== null && this.target?.paletteToActive(colors) !== true) throw new DomainError(msg('Open a sprite in WarpEngine Paint first.'))
  }

  /**
   * Asks for a palette file (`.pal`, `.gpl`, `.hex`) and reads it.
   *
   * @returns The colors, or `null` when cancelled.
   */
  public async importPalette(): Promise<PaletteColor[] | null> {
    const [picked] = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { [t('Palette')]: ['pal', 'gpl', 'hex'] }, title: t('Import Palette') }) ?? []
    return picked === undefined ? null : this.files.readPalette(picked.fsPath)
  }

  /**
   * Asks where to save the palette (the format by the extension) and writes it.
   *
   * @param colors - The colors.
   * @param near - The editor's file.
   */
  public async exportPalette(colors: readonly PaletteColor[], near: vscode.Uri): Promise<void> {
    const target: vscode.Uri | undefined = await vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.file(FilePath.join(FilePath.dirname(near.fsPath), 'palette.gpl')), filters: { [t('Palette')]: ['gpl', 'pal', 'hex'] }, title: t('Export Palette')
    })
    if (target !== undefined) await this.files.writePalette(target.fsPath, colors)
  }

  /**
   * Asks where to save an animated GIF of the sprite and writes it.
   *
   * @param sprite - The sprite.
   * @param job - The frames in playing order and the zoom.
   * @param near - The editor's file.
   */
  public async exportGif(sprite: Sprite, job: GifJob, near: vscode.Uri): Promise<void> {
    const stem: string = FilePath.basename(near.fsPath).replace(/\.[^.]+$/, '')
    const target: vscode.Uri | undefined = await vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.file(FilePath.join(FilePath.dirname(near.fsPath), `${stem}.gif`)), filters: { GIF: ['gif'] }, title: t('Save as GIF')
    })
    if (target !== undefined) await this.files.writeGif(target.fsPath, sprite, job)
  }

  /**
   * Asks for a reference image and reads it.
   *
   * @param near - The editor's file.
   * @returns The image and its path relative to the file, or `null` when cancelled.
   */
  public async pickReference(near: vscode.Uri): Promise<ReferenceMessage | null> {
    const [picked] = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { [t('Image')]: Object.keys(MEDIA_TYPES) }, title: t('Reference image') }) ?? []
    if (picked === undefined) return null
    return { kind: 'reference', path: FilePath.relative(FilePath.dirname(near.fsPath), picked.fsPath), bytes: await this.files.readImage(picked.fsPath), mediaType: PaintFilesController.mediaType(picked.fsPath) }
  }

  /**
   * Reads the reference image a sprite names.
   *
   * @param sprite - The sprite.
   * @param near - The editor's file.
   * @returns The image, or `null` when the sprite names none or it cannot be read.
   */
  public async reference(sprite: Sprite, near: vscode.Uri): Promise<ReferenceMessage | null> {
    const path: SpriteProperty | undefined = sprite.properties[REFERENCE_PROPERTY]
    if (typeof path !== 'string' || path === '') return null
    const absolute: string = /^([a-zA-Z]:)?[\\/]/.test(path) ? path : FilePath.join(FilePath.dirname(near.fsPath), path)
    return this.files.readImage(absolute).then(
      (bytes: Uint8Array): ReferenceMessage => ({ kind: 'reference', path: null, bytes, mediaType: PaintFilesController.mediaType(absolute) }),
      () => null
    )
  }

  private static mediaType(path: string): string {
    return MEDIA_TYPES[path.slice(path.lastIndexOf('.') + 1).toLowerCase()] ?? 'image/png'
  }
}
