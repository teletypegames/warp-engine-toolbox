/**
 * The problems of a project's CI marker as diagnostics in the Problems view.
 *
 * @packageDocumentation
 */

import * as vscode from 'vscode'
import type { CiProblem } from '../../../domain/model/ci/ci-field.model'
import { translate } from '../../ui/shared/l10n'

/** Shows what is wrong in a CI marker (the form's own rules or the host's check) as errors on the marker file, on the line of each key. */
export class CiDiagnostics implements vscode.Disposable {
  private readonly collection: vscode.DiagnosticCollection = vscode.languages.createDiagnosticCollection('warpengine-ci')

  /**
   * Replaces the diagnostics of a marker file.
   *
   * @param path - The marker file's path.
   * @param problems - The problems; none clears the file's diagnostics.
   */
  public async show(path: string, problems: readonly CiProblem[]): Promise<void> {
    const document: vscode.TextDocument = await vscode.workspace.openTextDocument(vscode.Uri.file(path))
    this.collection.set(document.uri, problems.map((problem: CiProblem) => CiDiagnostics.diagnostic(document, problem)))
  }

  /** Clears the diagnostics. */
  public dispose(): void {
    this.collection.dispose()
  }

  private static diagnostic(document: vscode.TextDocument, problem: CiProblem): vscode.Diagnostic {
    const item: vscode.Diagnostic = new vscode.Diagnostic(CiDiagnostics.locate(document, problem.key), translate(problem.message), vscode.DiagnosticSeverity.Error)
    item.source = 'WarpEngine'
    if (problem.key) item.code = problem.key
    return item
  }

  private static locate(document: vscode.TextDocument, key: string | null): vscode.Range {
    const lines: string[] = document.getText().split(/\r?\n/)
    const index: number = key ? lines.findIndex((line: string) => line.startsWith(key) && /^\s*:/.test(line.slice(key.length))) : -1
    return document.lineAt(Math.max(index, 0)).range
  }
}
