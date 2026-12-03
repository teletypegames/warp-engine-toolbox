/**
 * Keeps the `warpengine.paint.available` context key: WarpEngine Paint is there only in a WarpEngine project whose
 * platform the host gave a graphics profile.
 *
 * @module
 */
import type * as vscode from 'vscode'
import type { Project } from '@/domain/model/project/project.model'
import type { ProjectRegistry } from '@/extension/workspace/project/project.registry'
import { Dialogs } from '@/extension/ui/shared/dialogs'

/** Sets `warpengine.paint.available` from the current project, again whenever the projects are detected again. */
export class PaintWatcher implements vscode.Disposable {
  private readonly subscription: vscode.Disposable

  /**
   * Starts watching and sets the context key for the first time.
   *
   * @param projects - The projects of the workspace and the current one.
   */
  public constructor(private readonly projects: ProjectRegistry) {
    this.subscription = projects.onDidChange(() => { void this.publishContext() })
    void this.publishContext()
  }

  /** Stops watching. */
  public dispose(): void {
    this.subscription.dispose()
  }

  private async publishContext(): Promise<void> {
    const project: Project | null = this.projects.current()
    await Dialogs.setContext('warpengine.paint.available', (project?.platform?.graphics ?? null) !== null)
  }
}
