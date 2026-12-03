/**
 * The CI Settings flow: the form of the current project's CI marker, its Save and its Check.
 *
 * @packageDocumentation
 */

import type { CiProblem } from '@/domain/model/ci/ci-field.model'
import type { Project } from '@/domain/model/project/project.model'
import type { CiCheck, CiSettings, CiSettingsService } from '@/domain/service/ci/ci-settings.service'
import { t } from '@/extension/ui/shared/l10n'
import { RemedyDialog } from '@/extension/ui/shared/remedy.dialog'
import type { CiDiagnostics } from '@/extension/view/ci/ci.diagnostics'
import type { CiReply, CiSettingsPanel } from '@/extension/view/ci/ci-settings.panel'
import type { ProjectRegistry } from '@/extension/workspace/project/project.registry'

/** What {@link CiSettingsController} works with. */
export interface CiSettingsDependencies {
  /** Reads, checks and writes the marker. */
  readonly service: CiSettingsService
  /** The current project. */
  readonly projects: ProjectRegistry
  /** The form's tab. */
  readonly panel: CiSettingsPanel
  /** The problems on the marker file. */
  readonly diagnostics: CiDiagnostics
}

/** Serves `warpengine.ciSettings`: opens the form, saves it into the marker and asks the host about it. */
export class CiSettingsController {
  /**
   * Creates the controller.
   *
   * @param deps - The service, the project registry, the panel and the diagnostics.
   */
  public constructor(private readonly deps: CiSettingsDependencies) {}

  /**
   * `warpengine.ciSettings`: opens the CI settings form of the current project and puts the problems of its marker as
   * written on the marker file.
   *
   * @throws {@link domain/model/shared/message.model!DomainError} When there is no current project, no host, or the host
   * cannot describe the marker's platform.
   */
  public async open(): Promise<void> {
    const project: Project = this.deps.projects.require()
    const settings: CiSettings = await this.deps.service.load(project)
    this.deps.panel.show(t('CI Settings: {0}', project.name), settings, {
      check: async (values: Readonly<Record<string, string>>): Promise<CiReply> => this.check(project, values),
      save: async (values: Readonly<Record<string, string>>): Promise<CiReply> => this.save(project, values)
    })
    await this.deps.diagnostics.show(project.markerPath, settings.problems)
  }

  private async check(project: Project, values: Readonly<Record<string, string>>): Promise<CiReply> {
    const result: CiCheck = await this.deps.service.check(project, values)
    return { saved: false, checked: result.byHost, problems: result.problems }
  }

  private async save(project: Project, values: Readonly<Record<string, string>>): Promise<CiReply> {
    const local: CiProblem[] = await this.deps.service.save(project, values)
    if (local.length > 0) return { saved: false, checked: false, problems: local }
    const result: CiCheck | null = await this.deps.service.check(project, values).catch((error: unknown) => {
      void RemedyDialog.report(error, `${t('WarpEngine check')}: `)
      return null
    })
    const problems: CiProblem[] = result?.problems ?? []
    await this.deps.diagnostics.show(project.markerPath, problems)
    return { saved: true, checked: result?.byHost ?? false, problems }
  }
}
