/**
 * Keeps the export settings of the projects' `we.paint.json` with their sources: a renamed or moved `.aseprite`
 * (or a folder of them) takes its entries to the new path, a deleted one drops them.
 *
 * @module
 */
import * as vscode from 'vscode'
import { PaintExportEntries } from '@/domain/model/paint/format/paint-export-entry.model'
import type { Project } from '@/domain/model/project/project.model'
import type { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import { RemedyDialog } from '@/extension/ui/shared/remedy.dialog'
import type { ProjectRegistry } from '@/extension/workspace/project/project.registry'

/** Follows the renames and deletes of the workspace into the projects' `we.paint.json`. */
export class PaintSourcesWatcher implements vscode.Disposable {
  private readonly subscriptions: vscode.Disposable[]

  /**
   * Starts following `vscode.workspace.onDidRenameFiles` and `onDidDeleteFiles`.
   *
   * @param projects - The projects of the workspace (the project of a file).
   * @param paintProject - A project's Paint settings, whose entries follow the sources.
   */
  public constructor(private readonly projects: ProjectRegistry, private readonly paintProject: PaintProjectService) {
    this.subscriptions = [
      vscode.workspace.onDidRenameFiles((event: vscode.FileRenameEvent) => { void RemedyDialog.guard(async () => this.renamed(event.files)) }),
      vscode.workspace.onDidDeleteFiles((event: vscode.FileDeleteEvent) => { void RemedyDialog.guard(async () => this.deleted(event.files)) })
    ]
  }

  /** Stops following. */
  public dispose(): void {
    for (const subscription of this.subscriptions) subscription.dispose()
  }

  private async renamed(files: readonly { readonly oldUri: vscode.Uri, readonly newUri: vscode.Uri }[]): Promise<void> {
    for (const { oldUri, newUri } of files) {
      const [before, after] = [this.projects.byFile(oldUri), this.projects.byFile(newUri)]
      if (before === null) continue
      if (after?.folder === before.folder) await this.paintProject.moveSource(before.folder, PaintSourcesWatcher.key(before, oldUri), PaintSourcesWatcher.key(before, newUri))
      else await this.paintProject.removeSource(before.folder, PaintSourcesWatcher.key(before, oldUri))
    }
  }

  private async deleted(files: readonly vscode.Uri[]): Promise<void> {
    for (const uri of files) {
      const project: Project | null = this.projects.byFile(uri)
      if (project !== null) await this.paintProject.removeSource(project.folder, PaintSourcesWatcher.key(project, uri))
    }
  }

  private static key(project: Project, uri: vscode.Uri): string {
    return PaintExportEntries.key(project.folder, uri.fsPath)
  }
}
