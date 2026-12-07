/**
 * The Paint flows over several sprites or around the export: *Export All Sprites* (every sprite of the project that
 * was exported once, with the answers it keeps), the export on save (`warpengine.sprite.exportOnSave`), and
 * *Canvas Size…* and *Sprite Size…* for the platforms that allow any size, and *Remove Background…*.
 *
 * @packageDocumentation
 */
import * as vscode from 'vscode'
import { PaintAccess } from '@/domain/model/paint/editor/paint-access.model'
import { SpriteOps } from '@/domain/model/paint/editor/sprite-ops.model'
import { SpriteReshape } from '@/domain/model/paint/editor/sprite-reshape.model'
import { SpriteSheets } from '@/domain/model/paint/file/sprite-sheet.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { FilePath } from '@/domain/model/shared/path.model'
import type { GraphicsDescription } from '@/domain/model/host/graphics-description.model'
import type { AsepriteFile } from '@/domain/model/paint/file/aseprite-reader.model'
import type { BatchEdit } from '@/domain/model/paint/sprite/sprite-edit.model'
import type { Project } from '@/domain/model/project/project.model'
import type { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import type { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'
import { Dialogs } from '@/extension/ui/shared/dialogs'
import { errorText, t } from '@/extension/ui/shared/l10n'
import type { SpriteEditorProvider } from '@/extension/view/paint/sprite-editor.provider'
import type { SpriteDocument } from '@/extension/view/paint/sprite.document'
import type { ProjectRegistry } from '@/extension/workspace/project/project.registry'
import type { SpriteExportController } from '@/extension/controller/paint/sprite-export.controller'
import type { PaintPreferencesService } from '@/domain/service/paint/editor/paint-preferences.service'

/** What {@link SpriteBatchController} works with. */
export interface SpriteBatchDependencies {
  /** Exports one sprite. */
  readonly exporter: SpriteExportController
  /** Lists the project's sprites. */
  readonly paintProject: PaintProjectService
  /** Reads the sprites no editor has open. */
  readonly files: SpriteFileService
  /** The current project. */
  readonly projects: ProjectRegistry
  /** Tells whether a sprite is exported on every save. */
  readonly preferences: PaintPreferencesService
}

const ANCHORS: readonly (readonly [string, number, number])[] = [
  ['Top left', 0, 0], ['Top', 0.5, 0], ['Top right', 1, 0], ['Left', 0, 0.5], ['Center', 0.5, 0.5], ['Right', 1, 0.5], ['Bottom left', 0, 1], ['Bottom', 0.5, 1], ['Bottom right', 1, 1]
]

/** Serves `warpengine.sprite.exportAll`, `.canvasSize`, `.spriteSize`, `.removeBackground` and the export on save. */
export class SpriteBatchController {
  private editor: SpriteEditorProvider | null = null

  /**
   * Creates the controller.
   *
   * @param deps - The exporter, the services and the project registry.
   */
  public constructor(private readonly deps: SpriteBatchDependencies) {}

  /**
   * Tells the controller the Paint editor, whose open documents it exports through.
   *
   * @param editor - The editor provider.
   */
  public attach(editor: SpriteEditorProvider): void {
    this.editor = editor
  }

  /**
   * `warpengine.sprite.exportAll`: exports every sprite of the current project with the answers it keeps; a sprite
   * that was never exported (it would ask something) is skipped and named.
   *
   * @throws {@link domain/model/shared/message.model!DomainError} When there is no project, or Paint is off for it.
   */
  public async exportAll(): Promise<void> {
    const project: Project = this.deps.projects.require()
    if (PaintAccess.profile(project) === null) throw new DomainError(PaintAccess.refusal(project) ?? msg('WarpEngine Paint is not available here.'))
    const [done, skipped, failed] = [[] as string[], [] as string[], [] as string[]]
    for (const path of await this.deps.paintProject.sprites(project.folder)) {
      const name: string = FilePath.relative(project.folder, path)
      try {
        ;((await this.exportFile(path)) === null ? skipped : done).push(name)
      } catch (error: unknown) {
        failed.push(`${name}: ${errorText(error)}`)
      }
    }
    Dialogs.info(t('Exported {0} sprites. Skipped (export them once by hand): {1}. Failed: {2}', done.length, skipped.join(', ') || '—', failed.join('; ') || '—'))
  }

  /**
   * Exports a sprite after its save, when `warpengine.sprite.exportOnSave` is on; asks nothing, and says why it did
   * not export.
   *
   * @param document - The saved document.
   */
  public async saved(document: SpriteDocument): Promise<void> {
    if (!this.deps.preferences.exportOnSave()) return
    try {
      const done: string | null = await this.deps.exporter.exportSprite({ sprite: document.sprite, uri: document.uri, document, depth: document.depth }, true)
      vscode.window.setStatusBarMessage(done ?? t('Not exported: export the sprite once by hand.'), 4000)
    } catch (error: unknown) {
      Dialogs.error(errorText(error))
    }
  }

  /**
   * `warpengine.sprite.canvasSize`: resizes the active sprite's canvas around an anchor; only on a platform that
   * allows any size.
   *
   * @throws {@link domain/model/shared/message.model!DomainError} When no Paint sprite is active, or its platform keeps preset sizes.
   */
  public async canvasSize(): Promise<void> {
    const target: ResizeTarget = this.resizeTarget()
    const { maxWidth, maxHeight } = target.limit
    const fits = (value: string): Size | null => SpriteBatchController.size(value, target.limit)
    const size: string | undefined = await Dialogs.input({ title: t('Canvas Size'), value: `${String(target.sprite.width)}x${String(target.sprite.height)}`, validateInput: (value: string) => (fits(value) === null ? t('Width x height, at most {0}x{1}', maxWidth, maxHeight) : null) })
    const parsed: Size | null = size === undefined ? null : fits(size)
    const anchor: { x: number, y: number } | undefined = parsed === null ? undefined : await Dialogs.pick(ANCHORS.map(([label, x, y]) => ({ label: t(label), value: { x, y } })), { title: t('Canvas Size'), placeHolder: t('Where the picture stays') })
    if (anchor !== undefined && parsed !== null) this.editor?.applyHostEdit(target.document, SpriteOps.resize(target.sprite, parsed, anchor))
  }

  /**
   * `warpengine.sprite.spriteSize`: resizes the whole active sprite — every layer and frame — by the nearest pixel, to
   * a width and height or a percentage; only on a platform that allows any size.
   *
   * @throws {@link domain/model/shared/message.model!DomainError} When no Paint sprite is active, or its platform keeps preset sizes.
   */
  public async spriteSize(): Promise<void> {
    const target: ResizeTarget = this.resizeTarget()
    const fits = (value: string): Size | null => SpriteBatchController.scaled(value, target)
    const size: string | undefined = await Dialogs.input({
      title: t('Sprite Size'), value: `${String(target.sprite.width)}x${String(target.sprite.height)}`, prompt: t('Width x height, or a percentage such as 50%'),
      validateInput: (value: string) => (fits(value) === null ? t('Width x height or a percentage, at most {0}x{1}', target.limit.maxWidth, target.limit.maxHeight) : null)
    })
    const parsed: Size | null = size === undefined ? null : fits(size)
    if (parsed !== null) this.editor?.applyHostEdit(target.document, SpriteReshape.scale(target.sprite, parsed))
  }

  /**
   * `warpengine.sprite.removeBackground`: makes the background of the active sprite transparent — in every cel, the
   * pixels joined to the edge through pixels of about the top-left pixel's color — after asking the tolerance.
   *
   * @throws {@link domain/model/shared/message.model!DomainError} When no Paint sprite is active.
   */
  public async removeBackground(): Promise<void> {
    const document: SpriteDocument | null = this.editor?.activeDocument() ?? null
    if (document === null) throw new DomainError(msg('Open a sprite in WarpEngine Paint first.'))
    const text: string | undefined = await Dialogs.input({
      title: t('Remove Background'), value: String(SpriteReshape.TOLERANCE), prompt: t('How far a color may be from the top-left pixel\'s and still count as the background (0-255)'),
      validateInput: (value: string) => (/^\d+$/.test(value.trim()) && Number(value) <= 255 ? null : t('A number from 0 to 255'))
    })
    if (text === undefined) return
    const edit: BatchEdit | null = SpriteReshape.removeBackground(document.sprite, Number(text))
    if (edit === null) Dialogs.info(t('No background found: the top-left pixel is transparent or nothing joins it to the edge.'))
    else this.editor?.applyHostEdit(document, edit)
  }

  private resizeTarget(): ResizeTarget {
    const document: SpriteDocument | null = this.editor?.activeDocument() ?? null
    const limit: GraphicsDescription['freeSize'] = this.limit(document)
    if (document === null || limit === null) throw new DomainError(msg('The canvas size can be changed on a platform that allows any size, in a sprite open in WarpEngine Paint.'))
    return { document, sprite: document.sprite, limit }
  }

  private limit(document: SpriteDocument | null): GraphicsDescription['freeSize'] {
    return document === null ? null : PaintAccess.profile(this.deps.projects.byFile(document.uri))?.freeSize ?? null
  }

  private async exportFile(path: string): Promise<string | null> {
    const uri: vscode.Uri = vscode.Uri.file(path)
    const document: SpriteDocument | null = this.editor?.documentFor(uri) ?? null
    if (document !== null) return this.deps.exporter.exportSprite({ sprite: document.sprite, uri, document, depth: document.depth }, true)
    const file: AsepriteFile = await this.deps.files.open(path)
    return this.deps.exporter.exportSprite({ sprite: file.sprite, uri, document, depth: file.depth }, true)
  }

  private static scaled(text: string, target: ResizeTarget): Size | null {
    const percent: RegExpExecArray | null = /^\s*(\d+(?:\.\d+)?)\s*%\s*$/.exec(text)
    if (percent === null) return SpriteBatchController.size(text, target.limit)
    const factor: number = Number(percent[1]) / 100
    return SpriteBatchController.size(`${String(Math.round(target.sprite.width * factor))}x${String(Math.round(target.sprite.height * factor))}`, target.limit)
  }

  private static size(text: string, limit: { readonly maxWidth: number, readonly maxHeight: number }): Size | null {
    const { width, height } = SpriteSheets.cell(text)
    const fits: boolean = width >= 1 && height >= 1
    return fits && width <= limit.maxWidth && height <= limit.maxHeight ? { width, height } : null
  }
}

/** A canvas size. */
interface Size {
  readonly width: number
  readonly height: number
}

/** The sprite Canvas Size resizes. */
interface ResizeTarget {
  readonly document: SpriteDocument
  readonly sprite: Sprite
  readonly limit: { readonly maxWidth: number, readonly maxHeight: number }
}
