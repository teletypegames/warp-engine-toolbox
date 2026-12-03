/**
 * The CI settings tab: the form of a project's CI marker in a webview.
 *
 * @packageDocumentation
 */

import * as vscode from 'vscode'
import type { CiProblem } from '@/domain/model/ci/ci-field.model'
import type { CiSettings } from '@/domain/service/ci/ci-settings.service'
import { errorText } from '@/extension/ui/shared/l10n'
import { RemedyDialog } from '@/extension/ui/shared/remedy.dialog'
import { WebviewHtml } from '@/extension/view/shared/webview.html'
import { CiSettingsPage } from '@/extension/view/ci/ci-settings.page'

const VIEW_TYPE = 'warpengine.ciSettings'

/** What a Save or a Check of the form came to. */
export interface CiReply {
  /** Whether the marker file was written. */
  readonly saved: boolean
  /** Whether the host checked the marker; `false` when the form's own rules failed or the host could not be asked. */
  readonly checked: boolean
  /** The problems: the form's own, or the host's. */
  readonly problems: readonly CiProblem[]
}

/** What the form's buttons do, given by the controller that opens the tab. */
export interface CiSettingsHandlers {
  /**
   * Checks values without writing them.
   *
   * @param values - The form's values by key.
   * @returns What the check came to.
   */
  check(values: Readonly<Record<string, string>>): Promise<CiReply>
  /**
   * Writes values into the marker and checks it.
   *
   * @param values - The form's values by key.
   * @returns What the save came to.
   */
  save(values: Readonly<Record<string, string>>): Promise<CiReply>
}

/**
 * One editor tab with the CI settings form of a project: its fields come from the host's description of the platform's
 * marker keys; Save and Check go to the {@link CiSettingsHandlers}, Open as text opens the marker file.
 */
export class CiSettingsPanel implements vscode.Disposable {
  private panel: vscode.WebviewPanel | null = null
  private handlers: CiSettingsHandlers | null = null
  private path: string | null = null
  private readonly media: vscode.Uri

  /**
   * Creates the panel; nothing is shown until {@link CiSettingsPanel.show}.
   *
   * @param extensionUri - The extension's folder, whose `media/webview` holds the form's script and style.
   */
  public constructor(extensionUri: vscode.Uri) {
    this.media = vscode.Uri.joinPath(extensionUri, 'media', 'webview')
  }

  /** Whether the tab is open. */
  public get open(): boolean {
    return this.panel !== null
  }

  /**
   * Opens the tab (or brings it to the front) with the form of a project's settings.
   *
   * @param title - The tab's title.
   * @param settings - The settings to show.
   * @param handlers - What Save and Check do.
   */
  public show(title: string, settings: CiSettings, handlers: CiSettingsHandlers): void {
    this.panel ??= this.create()
    this.panel.title = title
    this.handlers = handlers
    this.path = settings.path
    const asset = (name: string): string => this.panel?.webview.asWebviewUri(vscode.Uri.joinPath(this.media, name)).toString() ?? ''
    this.panel.webview.html = CiSettingsPage.render(settings, vscode.workspace.asRelativePath(settings.path), {
      cspSource: this.panel.webview.cspSource, nonce: WebviewHtml.nonce(), style: asset('ci-settings.css'), script: asset('ci-settings.js')
    })
    this.panel.reveal()
  }

  /**
   * Handles a message of the form, as its buttons send it: `save` and `check` with the values, `source` to open the
   * marker as text. The reply goes back to the form; a failure is shown in the form and as an error notification.
   *
   * @param message - The message.
   * @returns The reply of a Save or a Check, or `null` for any other message or a failure.
   */
  public async receive(message: unknown): Promise<CiReply | null> {
    const type: unknown = CiSettingsPanel.field(message, 'type')
    if (type === 'source') await this.openSource()
    if (type !== 'save' && type !== 'check') return null
    return this.answer(type, CiSettingsPanel.values(CiSettingsPanel.field(message, 'values')))
  }

  /** Closes the tab. */
  public dispose(): void {
    this.panel?.dispose()
  }

  private create(): vscode.WebviewPanel {
    const panel: vscode.WebviewPanel = vscode.window.createWebviewPanel(VIEW_TYPE, VIEW_TYPE, vscode.ViewColumn.Active,
      { enableScripts: true, localResourceRoots: [this.media], retainContextWhenHidden: true })
    panel.onDidDispose(() => { this.panel = null; this.handlers = null })
    panel.webview.onDidReceiveMessage((message: unknown) => { void this.receive(message) })
    return panel
  }

  private async openSource(): Promise<void> {
    if (this.path) await vscode.window.showTextDocument(vscode.Uri.file(this.path))
  }

  private async answer(type: 'save' | 'check', values: Readonly<Record<string, string>>): Promise<CiReply | null> {
    const handlers: CiSettingsHandlers | null = this.handlers
    if (!handlers) return null
    try {
      const reply: CiReply = type === 'save' ? await handlers.save(values) : await handlers.check(values)
      await this.post({ type: 'reply', saved: reply.saved, checked: reply.checked, problems: CiSettingsPage.problems(reply.problems) })
      return reply
    } catch (error: unknown) {
      await this.post({ type: 'failure', text: errorText(error) })
      void RemedyDialog.report(error)
      return null
    }
  }

  private async post(message: unknown): Promise<void> {
    await this.panel?.webview.postMessage(message)
  }

  private static field(message: unknown, name: string): unknown {
    return message && typeof message === 'object' ? (message as Record<string, unknown>)[name] : undefined
  }

  private static values(values: unknown): Record<string, string> {
    if (!values || typeof values !== 'object') return {}
    const entries: [string, unknown][] = Object.entries(values)
    return Object.fromEntries(entries.filter((entry: [string, unknown]): entry is [string, string] => typeof entry[1] === 'string'))
  }
}
