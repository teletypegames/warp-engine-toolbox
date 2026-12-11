/**
 * `WarpEngine: Import from File…`: a new indexed sprite made from the graphics data a game already loads (an ACME
 * include such as `gfx/*.asm`, or a binary). It asks for the file, the preset and — when the source has several
 * labels — which of them, the shared colors when the project does not know them yet, then opens the new sprite and
 * says whether Paint's export reproduces the original (and was registered in `we.paint.json`).
 *
 * @packageDocumentation
 */
import * as vscode from 'vscode'
import { PaintAccess } from '@/domain/model/paint/editor/paint-access.model'
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { FilePath } from '@/domain/model/shared/path.model'
import type { GraphicsDescription, GraphicsPresetDescription } from '@/domain/model/host/graphics-description.model'
import type { ImportDifference, ResolvedSection } from '@/domain/model/paint/import/import-source.model'
import type { ImportOutcome, ImportRequest, ImportedSprite } from '@/domain/model/paint/import/paint-import.model'
import type { Project } from '@/domain/model/project/project.model'
import type { PaintImportService } from '@/domain/service/paint/import/paint-import.service'
import { ExportDialogs } from '@/extension/ui/paint/export.dialogs'
import { Dialogs } from '@/extension/ui/shared/dialogs'
import { t } from '@/extension/ui/shared/l10n'
import { SPRITE_EDITOR_VIEW } from '@/extension/view/paint/sprite-editor.provider'
import type { ProjectRegistry } from '@/extension/workspace/project/project.registry'

/** What {@link SpriteImportController} works with. */
export interface SpriteImportDependencies {
  /** Runs the import. */
  readonly imports: PaintImportService
  /** The current project. */
  readonly projects: ProjectRegistry
}

const ALL = '\u0000all'

/** What the user chose. */
interface Asked {
  readonly file: string
  readonly preset: string
  readonly labels: readonly string[] | null
}

/** Serves `warpengine.sprite.importFile`. */
export class SpriteImportController {
  /**
   * Creates the controller.
   *
   * @param deps - The import service and the projects.
   */
  public constructor(private readonly deps: SpriteImportDependencies) {}

  /**
   * `warpengine.sprite.importFile`: asks the file, the preset and the labels, imports, opens the first new sprite
   * and reports; a trial export that does not reproduce the original is a warning naming where it differs.
   *
   * @throws {@link domain/model/shared/message.model!DomainError} When there is no Paint project, or the data does not fit the preset.
   */
  public async importFile(): Promise<void> {
    const project: Project = this.deps.projects.require()
    const profile: GraphicsDescription | null = PaintAccess.profile(project)
    if (profile === null) throw new DomainError(PaintAccess.refusal(project) ?? msg('WarpEngine Paint is not available here.'))
    const asked: Asked | null = await this.ask(project, profile)
    if (asked === null) return
    const request: ImportRequest = { folder: project.folder, file: asked.file, profile, preset: asked.preset, palette: null, labels: asked.labels, out: null, wrapper: null, colors: null }
    const outcome: ImportOutcome | null = await this.run(request)
    if (outcome?.kind === 'done') await this.report(outcome.sprites, project.folder)
  }

  private async ask(project: Project, profile: GraphicsDescription): Promise<Asked | null> {
    const [file] = await vscode.window.showOpenDialog({ canSelectMany: false, defaultUri: vscode.Uri.file(project.folder), title: t('Import from File'), filters: { [t('Graphics data')]: ['asm', 's', 'a', 'inc', 'bin', 'prg', 'kla'] } }) ?? []
    if (file === undefined) return null
    const preset: GraphicsPresetDescription | undefined = await Dialogs.pick(profile.presets.map((item: GraphicsPresetDescription) => ({ label: item.label, description: `${String(item.width)}×${String(item.height)}`, value: item })), { title: t('Import from File'), placeHolder: t('What the data is') })
    const labels: readonly string[] | null | undefined = preset === undefined ? undefined : await this.labels(project.folder, file.fsPath)
    return preset === undefined || labels === undefined ? null : { file: file.fsPath, preset: preset.key, labels }
  }

  private async labels(folder: string, file: string): Promise<readonly string[] | null | undefined> {
    const sections: ResolvedSection[] = await this.deps.imports.sections(folder, file)
    const named: ResolvedSection[] = sections.filter((section: ResolvedSection) => section.label !== null)
    if (named.length <= 1) return null
    const total: number = sections.reduce((sum: number, section: ResolvedSection) => sum + section.bytes.length, 0)
    const items = [{ label: t('All the data, as one sprite'), description: t('{0} bytes', total), value: ALL }, ...named.map((section: ResolvedSection) => ({ label: section.label ?? '', description: t('{0} bytes', section.bytes.length), value: section.label ?? '' }))]
    const picked: string[] | undefined = await Dialogs.pickMany(items, { title: t('Import from File'), placeHolder: t('The labels to import: one sprite each') })
    if (picked === undefined || picked.length === 0) return undefined
    return picked.includes(ALL) ? null : picked
  }

  private async run(request: ImportRequest): Promise<ImportOutcome | null> {
    const outcome: ImportOutcome = await this.deps.imports.import(request)
    if (outcome.kind === 'done') return outcome
    const colors = await ExportDialogs.colors(outcome)
    return colors === undefined ? null : this.deps.imports.import({ ...request, colors })
  }

  private async report(sprites: readonly ImportedSprite[], folder: string): Promise<void> {
    const [first] = sprites
    if (first !== undefined) await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.file(first.path), SPRITE_EDITOR_VIEW)
    for (const made of sprites) {
      const name: string = FilePath.relative(folder, made.path)
      const skipped: string = made.skipped.length === 0 ? '' : ` ${t('Code skipped on lines {0}.', made.skipped.join(', '))}`
      if (made.difference === null) Dialogs.info(`${t('Imported {0} ({1} frames): the export reproduces the original byte for byte and is registered in we.paint.json.', name, made.frames)}${skipped}`)
      else void Dialogs.alert(`${t('Imported {0} ({1} frames), not registered: {2}', name, made.frames, SpriteImportController.difference(made.difference))}${skipped}`)
    }
  }

  private static difference(difference: ImportDifference): string {
    if (difference.kind === 'line') return t('the export differs from the original from line {0}.', difference.at)
    if (difference.kind === 'offset') return t('the export differs from the original at byte {0}.', difference.at)
    if (difference.kind === 'tile') return t('the export differs from the cart at tile {0}.', difference.at)
    return t('the export would write {0} instead of the original.', difference.path)
  }
}
