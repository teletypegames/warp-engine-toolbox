/**
 * The WarpEngine files (`we.*.json`) at a project's root that the toolbox does not know, as warnings in the Problems
 * view.
 *
 * @module
 */
import * as vscode from 'vscode'
import { WeFiles } from '../../../domain/model/schema/we-file.model'
import { translate } from '../../ui/shared/l10n'
import type { Project } from '../../../domain/model/project/project.model'
import type { ProjectRegistry } from '../../workspace/project/project.registry'

/**
 * Shows one warning at the start of every unknown `we.*.json` at the root of a workspace project, naming the known
 * files; the registered ones are validated by the JSON language service against their schemas.
 */
export class WeFileDiagnostics implements vscode.Disposable {
  private readonly collection: vscode.DiagnosticCollection = vscode.languages.createDiagnosticCollection('warpengine-files')
  private readonly watcher: vscode.FileSystemWatcher = vscode.workspace.createFileSystemWatcher('**/we.*.json', false, true, false)
  private readonly subscriptions: vscode.Disposable[]

  /**
   * Creates the diagnostics and starts watching for created and deleted `we.*.json` files.
   *
   * @param projects - The projects of the workspace.
   */
  public constructor(private readonly projects: ProjectRegistry) {
    this.subscriptions = [this.watcher.onDidCreate(() => { void this.refresh() }), this.watcher.onDidDelete(() => { void this.refresh() })]
  }

  /** Looks at the root of every project again and replaces the warnings. */
  public async refresh(): Promise<void> {
    const found: vscode.Uri[][] = await Promise.all(this.projects.all().map(async (project: Project) => vscode.workspace.findFiles(new vscode.RelativePattern(project.folder, 'we.*.json'))))
    this.collection.clear()
    for (const uri of found.flat()) {
      const name: string = uri.path.split('/').at(-1) ?? ''
      if (WeFiles.isUnknown(name)) this.collection.set(uri, [WeFileDiagnostics.diagnostic(name)])
    }
  }

  /** Stops watching and clears the warnings. */
  public dispose(): void {
    for (const subscription of this.subscriptions) subscription.dispose()
    this.watcher.dispose()
    this.collection.dispose()
  }

  private static diagnostic(name: string): vscode.Diagnostic {
    const item: vscode.Diagnostic = new vscode.Diagnostic(new vscode.Range(0, 0, 0, 0), translate(WeFiles.unknownMessage(name)), vscode.DiagnosticSeverity.Warning)
    item.source = 'WarpEngine'
    return item
  }
}
