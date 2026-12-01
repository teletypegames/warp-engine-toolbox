/**
 * The Info panel of WarpEngine Paint: what it shows of a sprite (its profile, preset, palette, shared color set and
 * the export settings the project's `we.paint.json` keeps for it) and *Change export…*, which asks the target path
 * and the file form and saves them into `we.paint.json`.
 *
 * @packageDocumentation
 */
import type * as vscode from 'vscode'
import { PaintAccess } from '../../../domain/model/paint/paint-access.model'
import { SpriteInfos } from '../../../domain/model/paint/sprite-info.model'
import { DomainError, msg } from '../../../domain/model/shared/message.model'
import type { GraphicsDescription } from '../../../domain/model/host/graphics-description.model'
import type { ExportRequest, ExportSettings } from '../../../domain/model/paint/paint-export.model'
import type { InfoMessage } from '../../../domain/model/paint/sprite-message.model'
import type { Sprite } from '../../../domain/model/paint/sprite.model'
import type { Project } from '../../../domain/model/project/project.model'
import type { PaintExportService } from '../../../domain/service/paint/paint-export.service'
import { ExportDialogs } from '../../ui/paint/export.dialogs'
import { Dialogs } from '../../ui/shared/dialogs'
import { t } from '../../ui/shared/l10n'
import type { ProjectRegistry } from '../../workspace/project/project.registry'

/** What {@link SpriteInfoController} works with. */
export interface SpriteInfoDependencies {
  /** Reads and saves the export settings. */
  readonly paint: PaintExportService
  /** The projects of the workspace. */
  readonly projects: ProjectRegistry
}

/** Serves the Info panel of the Paint editor. */
export class SpriteInfoController {
  /**
   * Creates the controller.
   *
   * @param deps - The export service and the projects.
   */
  public constructor(private readonly deps: SpriteInfoDependencies) {}

  /**
   * What the Info panel shows of a sprite.
   *
   * @param sprite - The sprite.
   * @param near - The sprite's file.
   * @returns The message; only the names the sprite keeps outside a Paint project.
   */
  public async info(sprite: Sprite, near: vscode.Uri): Promise<InfoMessage> {
    const request: ExportRequest | null = this.request(sprite, near)
    return SpriteInfos.of(sprite, request?.profile ?? null, request === null ? null : await this.deps.paint.settingsOf(request))
  }

  /**
   * *Change export…*: asks the target path (prefilled) and, when the format has forms, the form, then saves them
   * into the project's `we.paint.json`.
   *
   * @param sprite - The sprite.
   * @param near - The sprite's file.
   * @throws {@link domain/model/shared/message.model!DomainError} When the sprite is outside a Paint project, its preset is not known yet, or its export goes into a TIC-80 cart.
   */
  public async changeExport(sprite: Sprite, near: vscode.Uri): Promise<void> {
    const request: ExportRequest | null = this.request(sprite, near)
    const settings: ExportSettings | null = request === null ? null : await this.deps.paint.settingsOf(request)
    if (request === null || settings === null) throw new DomainError(msg('This sprite has no export settings to change here: export it once first.'))
    const path: string | undefined = await Dialogs.input({ title: t('Change export'), prompt: t('The target file, relative to the project folder'), value: settings.path, validateInput: (value: string) => (value.trim() === '' ? t('A path relative to the project folder') : null) })
    const wrapper: string | null | undefined = path === undefined ? undefined : await SpriteInfoController.wrapper(settings.wrappers)
    if (path === undefined || wrapper === undefined) return
    await this.deps.paint.saveSettings(request.folder, settings.source, { ...settings.entry, path: path.trim(), ...(wrapper === null ? {} : { wrapper }) })
  }

  private static async wrapper(wrappers: readonly string[]): Promise<string | null | undefined> {
    return wrappers.length === 0 ? null : ExportDialogs.wrapper(wrappers)
  }

  private request(sprite: Sprite, near: vscode.Uri): ExportRequest | null {
    const project: Project | null = this.deps.projects.byFile(near)
    const profile: GraphicsDescription | null = PaintAccess.profile(project)
    return project === null || profile === null ? null : { sprite, path: near.fsPath, folder: project.folder, profile, force: false }
  }
}
