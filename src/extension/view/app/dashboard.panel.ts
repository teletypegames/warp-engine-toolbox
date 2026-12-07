/**
 * The Dashboard tab: a summary of everything the WarpEngine sidebar shows, as tables.
 *
 * @packageDocumentation
 */

import * as vscode from 'vscode'
import type { Message, Remedy } from '@/domain/model/shared/message.model'
import { Dialogs } from '@/extension/ui/shared/dialogs'
import { t, translate } from '@/extension/ui/shared/l10n'
import { RemedyDialog } from '@/extension/ui/shared/remedy.dialog'
import type { KnownProjectsStore } from '@/extension/workspace/project/known-projects.store'
import { WebviewHtml } from '@/extension/view/shared/webview.html'
import type { DashboardCollector } from '@/extension/view/app/dashboard.collector'
import { DashboardRenderer } from '@/extension/view/app/dashboard.renderer'
import type { DashboardText } from '@/extension/view/app/dashboard.text'
import type { AppearanceSettingsService } from '@/domain/service/shared/appearance-settings.service'
import type { SettingsService } from '@/domain/service/shared/settings.service'
import type { DashboardStartup, DashboardTab } from '@/domain/model/shared/toolbox-settings.model'

const VIEW_TYPE = 'warpengine.dashboard'
const COMMAND_PREFIX = 'warpengine.'
const FIRST_START_KEY = 'warpengine.dashboardShown'

/** The settings the Dashboard follows. */
export interface DashboardSettings {
  /** When it opens by itself, and whether the local engine is on (the *This Machine* tab). */
  readonly settings: SettingsService
  /** The tab it opens on and how it writes times. */
  readonly appearance: AppearanceSettingsService
}

interface PageMessage {
  readonly type?: unknown
  readonly command?: unknown
  readonly url?: unknown
  readonly name?: unknown
}

/**
 * Serves `warpengine.openDashboard`: one editor tab with the project's health, pipeline runs, releases, the catalog
 * summary, the local containers and the sync partners. It redraws when it is shown again and on
 * {@link DashboardPanel.refresh}; its buttons run WarpEngine commands, a catalog entry's *Open* opens the folder its
 * project was opened from before, and its links open in the browser.
 */
export class DashboardPanel implements vscode.Disposable {
  private panel: vscode.WebviewPanel | null = null
  private readonly renderer: DashboardRenderer
  private drawing: Promise<void> | null = null
  private fresh = false

  /**
   * Creates the panel; nothing is shown until {@link DashboardPanel.open}.
   *
   * @param collector - Gathers what the page shows.
   * @param known - Opens a catalog entry's project from the folder it was opened in before.
   * @param extensionUri - The extension's folder, whose `media/webview` holds the page's style and script.
   * @param settings - When it opens, the tab it opens on, how it writes times, and whether the local engine is on.
   */
  public constructor(private readonly collector: DashboardCollector, private readonly known: KnownProjectsStore, private readonly extensionUri: vscode.Uri, private readonly settings: DashboardSettings) {
    this.renderer = new DashboardRenderer(this.text())
  }

  /** `warpengine.openDashboard`: opens the tab (or brings it to the front) and redraws it. */
  public async open(): Promise<void> {
    if (this.panel) this.panel.reveal()
    else this.panel = this.create()
    await this.draw()
  }

  /**
   * Opens the tab at startup as `warpengine.dashboard.openOnStartup` says: at the first start after the toolbox was
   * installed (remembered in the global state), at every start, or never.
   *
   * @param memory - The global state.
   */
  public async openOnStartup(memory: vscode.Memento): Promise<void> {
    const when: DashboardStartup = this.settings.settings.dashboardStartup()
    const first: boolean = memory.get<boolean>(FIRST_START_KEY) !== true
    await memory.update(FIRST_START_KEY, true)
    if (when === 'always' || (when === 'firstStart' && first)) await this.open()
  }

  /** Redraws the tab when it is open and visible; does nothing otherwise. */
  public async refresh(): Promise<void> {
    if (this.panel?.visible) await this.draw()
  }

  /** Closes the tab. */
  public dispose(): void {
    this.panel?.dispose()
  }

  private create(): vscode.WebviewPanel {
    const media: vscode.Uri = vscode.Uri.joinPath(this.extensionUri, 'media', 'webview')
    const panel: vscode.WebviewPanel = vscode.window.createWebviewPanel(VIEW_TYPE, t('WarpEngine Dashboard'), vscode.ViewColumn.Active,
      { enableScripts: true, localResourceRoots: [media], retainContextWhenHidden: false })
    panel.iconPath = vscode.Uri.joinPath(this.extensionUri, 'media', 'warp.svg')
    panel.onDidDispose(() => { this.panel = null })
    this.fresh = true
    panel.onDidChangeViewState(() => { if (panel.visible) void this.draw() })
    panel.webview.onDidReceiveMessage((message: PageMessage) => { void this.handle(message) })
    return panel
  }

  private async draw(): Promise<void> {
    this.drawing ??= this.render().finally(() => { this.drawing = null })
    return this.drawing
  }

  private async render(): Promise<void> {
    const panel: vscode.WebviewPanel | null = this.panel
    if (!panel) return
    const media: vscode.Uri = vscode.Uri.joinPath(this.extensionUri, 'media', 'webview')
    const asset = (name: string): string => panel.webview.asWebviewUri(vscode.Uri.joinPath(media, name)).toString()
    const tab: DashboardTab = this.settings.appearance.dashboardTab()
    const html: string = this.renderer.render(await this.collector.collect(), {
      cspSource: panel.webview.cspSource, nonce: WebviewHtml.nonce(), style: asset('dashboard.css'), script: asset('dashboard.js'),
      startTab: this.fresh && tab !== 'last' ? tab : null, hiddenTabs: this.settings.settings.localEnabled() ? [] : ['machine']
    })
    this.fresh = false
    if (this.panel === panel) panel.webview.html = html
  }

  private async handle(message: PageMessage): Promise<void> {
    if (message.type === 'openProject' && typeof message.name === 'string') await this.openProject(message.name)
    if (message.type === 'command' && typeof message.command === 'string') await DashboardPanel.run(message.command)
    if (message.type === 'open' && typeof message.url === 'string' && /^https?:\/\//.test(message.url)) await Dialogs.openExternal(message.url)
  }

  private async openProject(name: string): Promise<void> {
    const folder: string | null = await this.known.folderOf(name)
    if (!folder) {
      Dialogs.error(t('The folder of {0} is gone.', name))
      return
    }
    await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(folder), { forceNewWindow: false })
  }

  private static async run(command: string): Promise<void> {
    if (!command.startsWith(COMMAND_PREFIX)) return
    await Promise.resolve(vscode.commands.executeCommand(command)).catch(async (error: unknown) => { await RemedyDialog.report(error) })
  }

  private text(): DashboardText {
    const absolute = (): boolean => this.settings.appearance.timeFormat() === 'absolute'
    return {
      t: (text: string, ...args: (string | number)[]): string => t(text, ...args),
      message: (message: Message): string => translate(message),
      remedy: (remedy: Remedy) => ({ label: RemedyDialog.label(remedy), command: RemedyDialog.command(remedy).command }),
      time: (value: string | null): string => absolute() ? DashboardPanel.ago(value) : DashboardPanel.time(value),
      ago: (value: string | null): string => absolute() ? DashboardPanel.time(value) : DashboardPanel.ago(value)
    }
  }

  private static time(value: string | null): string {
    if (!value) return ''
    const date: Date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
  }

  private static ago(value: string | null): string {
    if (!value) return ''
    const seconds: number = (new Date(value).getTime() - Date.now()) / 1000
    if (Number.isNaN(seconds)) return value
    const format: Intl.RelativeTimeFormat = new Intl.RelativeTimeFormat(vscode.env.language, { numeric: 'auto' })
    const units: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]
    const [unit, size] = units.find(([, length]) => Math.abs(seconds) >= length) ?? ['second', 1]
    return format.format(Math.round(seconds / size), unit)
  }
}
