/**
 * Upload Build…: publishes a local build of the current project with an application key.
 *
 * @packageDocumentation
 */

import { FilePath } from '@/domain/model/shared/path.model'
import { HostError } from '@/domain/model/shared/host-error.model'
import type { Project } from '@/domain/model/project/project.model'
import type { BuildUploadService } from '@/domain/service/release/build-upload.service'
import type { ReleaseService } from '@/domain/service/release/release.service'
import { Dialogs, type PickItem } from '@/extension/ui/shared/dialogs'
import { t } from '@/extension/ui/shared/l10n'
import type { ProjectRegistry } from '@/extension/workspace/project/project.registry'

const VERSION = /^\d+(\.\d+){0,3}(-[0-9A-Za-z.-]+)?$/

/** Serves `warpengine.uploadBuild`. */
export class BuildUploadController {
  /**
   * Creates the controller.
   *
   * @param buildUploadService - Finds the builds, keeps the key and uploads.
   * @param releaseService - Reads the project's version.
   * @param projects - The current project.
   */
  public constructor(private readonly buildUploadService: BuildUploadService, private readonly releaseService: ReleaseService, private readonly projects: ProjectRegistry) {}

  /**
   * `warpengine.uploadBuild`: uploads a built file of the current project and publishes it on the current host.
   *
   * Asks for the file when there are several, for the version, and for the application key when none is stored; a key
   * the host refuses is forgotten and asked for again.
   *
   * @throws {@link "domain/model/shared/message.model".DomainError} When there is no current project, or the host does not know its platform.
   */
  public async run(): Promise<void> {
    const project: Project = this.projects.require()
    const path: string | undefined = await this.askBuild(project)
    if (path === undefined) return
    const version: string | undefined = await this.askVersion(project)
    if (version === undefined) return
    if (!(await this.buildUploadService.hasKey(project)) && !(await this.askKey(project, t('The host gives it on the page of your game')))) return
    if (await this.sent(project, version, path)) Dialogs.info(t('{0} {1} is uploaded.', project.name, version))
  }

  private async sent(project: Project, version: string, path: string): Promise<boolean> {
    for (;;) {
      try {
        await Dialogs.progress(t('WarpEngine: uploading {0} {1}', project.name, version), async () => { await this.buildUploadService.upload({ project, version, path }) })
        return true
      } catch (error: unknown) {
        if (!HostError.isUnauthorized(error)) throw error
        if (!(await this.askKey(project, t('The host refused the stored key; enter another one')))) return false
      }
    }
  }

  private async askBuild(project: Project): Promise<string | undefined> {
    const builds: string[] = await this.buildUploadService.builds(project)
    if (builds.length === 0) Dialogs.error(t('{0} has no built file yet. Build it first.', project.name))
    if (builds.length < 2) return builds[0]
    const items: PickItem<string>[] = builds.map((path: string) => ({ label: FilePath.basename(path), description: FilePath.relative(project.folder, path), value: path }))
    return Dialogs.pick(items, { title: t('Upload {0}', project.name), placeHolder: t('The built file to upload, the newest first') })
  }

  private async askVersion(project: Project): Promise<string | undefined> {
    const version: string | undefined = await Dialogs.input({
      title: t('Version'), value: await this.releaseService.currentVersion(project), ignoreFocusOut: true,
      validateInput: (text: string) => VERSION.test(text.trim()) ? null : t('A version such as 1.0 or 1.0.2')
    })
    return version?.trim()
  }

  private async askKey(project: Project, prompt: string): Promise<boolean> {
    const key: string | undefined = await Dialogs.input({ title: t('Application key of {0}', project.name), prompt, password: true, ignoreFocusOut: true })
    if (!key?.trim()) return false
    await this.buildUploadService.saveKey(project, key)
    return true
  }
}
