/**
 * The Paint flows over several sprites or around the export: *Export All Sprites* (every sprite of the project that
 * was exported once, with the answers it keeps), the export on save (`warpengine.sprite.exportOnSave`), and
 * *Canvas Size…* for the platforms that allow any size.
 *
 * @packageDocumentation
 */
import * as vscode from 'vscode'
import { PaintAccess } from '../../../domain/model/paint/paint-access.model'
import { SpriteOps } from '../../../domain/model/paint/sprite-ops.model'
import { SpriteSheets } from '../../../domain/model/paint/sprite-sheet.model'
import type { Sprite } from '../../../domain/model/paint/sprite.model'
import { DomainError, msg } from '../../../domain/model/shared/message.model'
import { FilePath } from '../../../domain/model/shared/path.model'
import type { GraphicsDescription } from '../../../domain/model/host/graphics-description.model'
import type { AsepriteFile } from '../../../domain/model/paint/aseprite-reader.model'
import type { Project } from '../../../domain/model/project/project.model'
import type { SpriteExportService } from '../../../domain/service/paint/sprite-export.service'
import type { SpriteFileService } from '../../../domain/service/paint/sprite-file.service'
import { Dialogs } from '../../ui/shared/dialogs'
import { errorText, t } from '../../ui/shared/l10n'
import type { SpriteEditorProvider } from '../../view/paint/sprite-editor.provider'
import type { SpriteDocument } from '../../view/paint/sprite.document'
import type { ProjectRegistry } from '../../workspace/project/project.registry'
import type { SpriteExportController } from './sprite-export.controller'

/** What {@link SpriteBatchController} works with. */
export interface SpriteBatchDependencies {
  /** Exports one sprite. */
  readonly exporter: SpriteExportController
  /** Lists the project's sprites. */
  readonly exports: SpriteExportService
  /** Reads the sprites no editor has open. */
  readonly files: SpriteFileService
  /** The current project. */
  readonly projects: ProjectRegistry
}

const ANCHORS: readonly (readonly [string, number, number])[] = [
  ['Top left', 0, 0], ['Top', 0.5, 0], ['Top right', 1, 0], ['Left', 0, 0.5], ['Center', 0.5, 0.5], ['Right', 1, 0.5], ['Bottom left', 0, 1], ['Bottom', 0.5, 1], ['Bottom right', 1, 1]
]

/** Serves `warpengine.sprite.exportAll`, `warpengine.sprite.canvasSize` and the export on save. */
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
    for (const path of await this.deps.exports.sprites(project.folder)) {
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
    if (document.sprite === null || vscode.workspace.getConfiguration('warpengine.sprite').get<boolean>('exportOnSave') !== true) return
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

  private resizeTarget(): ResizeTarget {
    const document: SpriteDocument | null = this.editor?.activeDocument() ?? null
    const sprite: Sprite | null = document?.sprite ?? null
    const limit: GraphicsDescription['freeSize'] = this.limit(document)
    if (document === null || sprite === null || limit === null) throw new DomainError(msg('The canvas size can be changed on a platform that allows any size, in a sprite open in WarpEngine Paint.'))
    return { document, sprite, limit }
  }

  private limit(document: SpriteDocument | null): GraphicsDescription['freeSize'] {
    return document === null ? null : PaintAccess.profile(this.deps.projects.byFile(document.uri))?.freeSize ?? null
  }

  private async exportFile(path: string): Promise<string | null> {
    const uri: vscode.Uri = vscode.Uri.file(path)
    const document: SpriteDocument | null = this.editor?.documentFor(uri) ?? null
    if (document !== null) return document.sprite === null ? null : this.deps.exporter.exportSprite({ sprite: document.sprite, uri, document, depth: document.depth }, true)
    const file: AsepriteFile = await this.deps.files.open(path)
    return file.kind === 'indexed' ? this.deps.exporter.exportSprite({ sprite: file.sprite, uri, document, depth: file.depth }, true) : null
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
