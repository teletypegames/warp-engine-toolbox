/**
 * The Info panel of WarpEngine Paint: what it shows of a sprite (its profile, preset, palette, shared color set and
 * the export settings the project's `we.paint.json` keeps for it) and *Change export…*, which asks the file form and
 * the target path, saves them into `we.paint.json` and offers to delete what the export left at the old target.
 *
 * @packageDocumentation
 */
import type * as vscode from 'vscode'
import { PaintAccess } from '../../../domain/model/paint/paint-access.model'
import { ExportWrappers } from '../../../domain/model/paint/export-wrapper.model'
import { SpriteInfos } from '../../../domain/model/paint/sprite-info.model'
import { DomainError, msg } from '../../../domain/model/shared/message.model'
import { FilePath } from '../../../domain/model/shared/path.model'
import type { GraphicsDescription } from '../../../domain/model/host/graphics-description.model'
import type { ExportRequest, ExportSettings } from '../../../domain/model/paint/paint-export.model'
import type { InfoMessage } from '../../../domain/model/paint/sprite-message.model'
import type { PaintExportEntry } from '../../../domain/model/paint/paint-export-entry.model'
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
   * *Change export…*: asks the form when the format has forms, then the target path (prefilled with the form's
   * extension, refused when the export would write another file), saves them into the project's `we.paint.json`,
   * and when the old target's files are there asks (a modal) whether to delete them.
   *
   * @param sprite - The sprite.
   * @param near - The sprite's file.
   * @throws {@link domain/model/shared/message.model!DomainError} When the sprite is outside a Paint project, its preset is not known yet, or its export goes into a TIC-80 cart.
   */
  public async changeExport(sprite: Sprite, near: vscode.Uri): Promise<void> {
    const request: ExportRequest | null = this.request(sprite, near)
    const settings: ExportSettings | null = request === null ? null : await this.deps.paint.settingsOf(request)
    if (request === null || settings === null) throw new DomainError(msg('This sprite has no export settings to change here: export it once first.'))
    const entry: PaintExportEntry | undefined = await SpriteInfoController.ask(sprite, settings)
    if (entry === undefined) return
    await this.deps.paint.saveSettings(request.folder, settings.source, entry)
    await this.offerDelete(request.folder, settings, String(entry['path']))
  }

  private static async ask(sprite: Sprite, settings: ExportSettings): Promise<PaintExportEntry | undefined> {
    const wrapper: string | null | undefined = await SpriteInfoController.wrapper(settings.wrappers)
    const path: string | undefined = wrapper === undefined ? undefined : await SpriteInfoController.path(settings.path, wrapper)
    if (wrapper === undefined || path === undefined) return undefined
    const layers: string | null | undefined = wrapper === null ? await SpriteInfoController.layers(sprite, settings.entry['layers']) : null
    if (layers === undefined) return undefined
    return { ...settings.entry, path, ...(wrapper === null ? {} : { wrapper }), ...(layers === null ? {} : { layers }) }
  }

  private async offerDelete(folder: string, before: ExportSettings, path: string): Promise<void> {
    const old: string[] = await this.deps.paint.leftBehind(folder, before, path)
    if (old.length === 0) return
    const names: string = old.map((file: string) => FilePath.relative(folder, file)).join(', ')
    if (await Dialogs.confirm(t('The export now writes {0}. Delete what it wrote at the old target ({1})?', path, names), t('Delete'))) await this.deps.paint.remove(old)
  }

  private static async layers(sprite: Sprite, current: string | number | undefined): Promise<string | null | undefined> {
    if (sprite.layers.length < 2) return null
    const choices: { label: string, description: string, value: string }[] = [
      { label: t('Merged'), description: t('the layers composited into one sheet'), value: 'merged' },
      { label: t('Split'), description: t('one sheet per visible layer, the others beside it as <name>_<layer>.png'), value: 'split' }
    ]
    const sorted = current === 'split' ? [...choices].reverse() : choices
    return Dialogs.pick(sorted, { title: t('Change export'), placeHolder: t('The layers of the sheet') })
  }

  private static async wrapper(wrappers: readonly string[]): Promise<string | null | undefined> {
    return wrappers.length === 0 ? null : ExportDialogs.wrapper(wrappers)
  }

  private static async path(current: string, wrapper: string | null): Promise<string | undefined> {
    const value: string = wrapper === null ? ExportWrappers.withExtension(current, 'png') : ExportWrappers.target(current, wrapper)
    const path: string | undefined = await Dialogs.input({ title: t('Change export'), prompt: t('The target file, relative to the project folder'), value, validateInput: (text: string) => SpriteInfoController.invalid(text, wrapper) })
    return path?.trim()
  }

  private static invalid(text: string, wrapper: string | null): string | null {
    if (text.trim() === '') return t('A path relative to the project folder')
    return ExportWrappers.accepts(text.trim(), wrapper) ? null : t('This form writes a file ending in {0}.', ExportWrappers.extensions(wrapper).join(', '))
  }

  private request(sprite: Sprite, near: vscode.Uri): ExportRequest | null {
    const project: Project | null = this.deps.projects.byFile(near)
    const profile: GraphicsDescription | null = PaintAccess.profile(project)
    return project === null || profile === null ? null : { sprite, path: near.fsPath, folder: project.folder, profile, force: false }
  }
}
