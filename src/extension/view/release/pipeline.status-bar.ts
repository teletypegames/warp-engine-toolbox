/**
 * The status bar item that follows the current project's pipeline.
 *
 * @packageDocumentation
 */

import * as vscode from 'vscode'
import { PipelineRuns, type PipelineRun } from '@/domain/model/host/pipeline.model'
import { RemoteStates, type RemoteState } from '@/domain/model/release/remote-state.model'
import type { HostInfoService } from '@/domain/service/host/host-info.service'
import type { LocalEngineService } from '@/domain/service/host/local-engine.service'
import { t } from '@/extension/ui/shared/l10n'
import type { RemoteStateStore } from '@/extension/workspace/release/remote-state.store'
import { TreeNode } from '@/extension/view/shared/tree.node'
import { ToolboxSettings } from '@/extension/workspace/shared/toolbox.settings'

const PRIORITY = 50

/**
 * Shows the platform and name of the current project in the status bar with the state of its latest pipeline run; a click
 * signs in (again, when the host refused the token), connects, sets up the local CI, opens the software's admin page (where a CI repository is linked) or opens the run.
 */
export class PipelineStatusBar implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem = vscode.window.createStatusBarItem('warpengine.pipeline', vscode.StatusBarAlignment.Left, PRIORITY)
  private readonly subscriptions: vscode.Disposable[]
  private rendering = 0
  private last: RemoteState | null = null

  /**
   * Creates the item and redraws it on every remote state change and when `warpengine.pipeline.showStatusBar` changes.
   *
   * @param states - The remote state of the current project.
   * @param local - Tells whether the current host is the local engine.
   * @param hostInfo - Gives the admin page of a software.
   */
  public constructor(states: RemoteStateStore, private readonly local: LocalEngineService, private readonly hostInfo: HostInfoService) {
    this.item.name = t('WarpEngine pipeline')
    this.subscriptions = [
      states.onDidChange((state: RemoteState | null) => { this.render(state) }),
      vscode.workspace.onDidChangeConfiguration((event: vscode.ConfigurationChangeEvent) => { if (event.affectsConfiguration(ToolboxSettings.STATUS_BAR)) this.render(this.last) })
    ]
  }

  /** Stops listening and removes the item. */
  public dispose(): void {
    for (const subscription of this.subscriptions) subscription.dispose()
    this.item.dispose()
  }

  private render(state: RemoteState | null): void {
    this.rendering += 1
    this.last = state
    if (!state || !ToolboxSettings.showPipelineStatusBar()) {
      this.item.hide()
      return
    }
    const label = `${state.project.platformLabel} · ${state.project.name}`
    if (!state.signedIn) this.renderSignedOut(label)
    else if (state.unauthorized) this.renderUnauthorized(label)
    else if (!state.ciRepository) this.renderUnlinked(label, state)
    else this.renderRun(label, state, RemoteStates.latestRun(state))
    this.item.show()
  }

  private renderSignedOut(label: string): void {
    this.item.text = `$(rocket) ${label}`
    this.item.tooltip = t('WarpEngine: sign in to see the pipeline')
    this.item.command = 'warpengine.signIn'
  }

  private renderUnauthorized(label: string): void {
    this.item.text = `$(key) ${label}`
    this.item.tooltip = t('The host refused the stored token: click to sign in again.')
    this.item.command = 'warpengine.reauthorize'
  }

  private renderUnlinked(label: string, state: RemoteState): void {
    this.item.text = `$(rocket) ${label}`
    if (this.local.setupRemedy() === 'setupLocalCi') {
      this.item.tooltip = t('Not built here yet: Set up local CI puts it on the local git server and builds every push')
      this.item.command = 'warpengine.setupLocalCi'
    } else if (state.software) {
      this.item.tooltip = t('No CI repository is linked to this software')
      this.item.command = 'warpengine.refresh'
      void this.linkAdminPage(state)
    } else {
      this.item.tooltip = t('Not on WarpEngine yet: Connect creates the repository, CI and catalog entry')
      this.item.command = 'warpengine.connect'
    }
  }

  private async linkAdminPage(state: RemoteState): Promise<void> {
    const rendering: number = this.rendering
    const url: string | null = state.software ? await this.hostInfo.adminUrl(state.software).catch(() => null) : null
    if (!url || rendering !== this.rendering) return
    this.item.tooltip = t('No CI repository is linked to this software: link one on its admin page')
    this.item.command = TreeNode.openUrl(url)
  }

  private renderRun(label: string, state: RemoteState, run: PipelineRun | null): void {
    this.item.text = `${PipelineStatusBar.icon(run)} ${label}${run ? ` · ${run.status}` : ''}`
    this.item.tooltip = run ? PipelineStatusBar.tooltip(run, state.headRun !== null) : t('No runs yet')
    this.item.command = run?.url ? TreeNode.openUrl(run.url) : 'warpengine.refresh'
  }

  private static icon(run: PipelineRun | null): string {
    if (run === null) return '$(circle-outline)'
    if (PipelineRuns.isRunning(run)) return '$(sync~spin)'
    return PipelineRuns.isSuccess(run) ? '$(pass-filled)' : '$(error)'
  }

  private static tooltip(run: PipelineRun, ofHead: boolean): string {
    const head: string = ofHead ? '' : ` — ${t('not of the current commit')}`
    return `${t('Pipeline #{0}', run.number)} (${run.event ?? ''} ${run.branch ?? ''}) ${run.commit?.slice(0, 7) ?? ''}${head}`
  }
}
