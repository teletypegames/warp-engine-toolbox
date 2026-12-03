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
import { AppearanceSettingsService } from '@/domain/service/shared/appearance-settings.service'
import type { SettingsService } from '@/domain/service/shared/settings.service'
import type { StatusBarText } from '@/domain/model/shared/toolbox-settings.model'

const PRIORITY = 50

/** What {@link PipelineStatusBar} works with. */
export interface PipelineStatusBarDependencies {
  /** Tells whether the current host is the local engine. */
  readonly local: LocalEngineService
  /** Gives the admin page of a software. */
  readonly hostInfo: HostInfoService
  /** Whether the item shows, its side and its text. */
  readonly appearance: AppearanceSettingsService
  /** Tells whether the local engine is on, for the Set up local CI step. */
  readonly settings: SettingsService
}

/**
 * Shows the platform and name of the current project in the status bar with the state of its latest pipeline run; a click
 * signs in (again, when the host refused the token), connects, sets up the local CI, opens the software's admin page (where a CI repository is linked) or opens the run.
 */
export class PipelineStatusBar implements vscode.Disposable {
  private item: vscode.StatusBarItem
  private readonly subscriptions: { dispose(): void }[]
  private rendering = 0
  private last: RemoteState | null = null

  /**
   * Creates the item and redraws it on every remote state change and when the `warpengine.pipeline` settings or
   * `warpengine.local.enabled` change; a change of side makes the item anew.
   *
   * @param states - The remote state of the current project.
   * @param deps - The local engine, the host info and the settings.
   */
  public constructor(states: RemoteStateStore, private readonly deps: PipelineStatusBarDependencies) {
    this.item = this.create()
    this.subscriptions = [
      states.onDidChange((state: RemoteState | null) => { this.render(state) }),
      deps.appearance.watch([AppearanceSettingsService.STATUS_BAR, 'local.enabled'], () => { this.restyle() })
    ]
  }

  /** Stops listening and removes the item. */
  public dispose(): void {
    for (const subscription of this.subscriptions) subscription.dispose()
    this.item.dispose()
  }

  private create(): vscode.StatusBarItem {
    const side: vscode.StatusBarAlignment = this.deps.appearance.statusBarSide() === 'right' ? vscode.StatusBarAlignment.Right : vscode.StatusBarAlignment.Left
    const item: vscode.StatusBarItem = vscode.window.createStatusBarItem('warpengine.pipeline', side, PRIORITY)
    item.name = t('WarpEngine pipeline')
    return item
  }

  private restyle(): void {
    const right: boolean = this.deps.appearance.statusBarSide() === 'right'
    if (right !== (this.item.alignment === vscode.StatusBarAlignment.Right)) {
      this.item.dispose()
      this.item = this.create()
    }
    this.render(this.last)
  }

  private show(icon: string, state: RemoteState, status: string | null = null): void {
    const style: StatusBarText = this.deps.appearance.statusBarText()
    const label = `${state.project.platformLabel} · ${state.project.name}${status === null ? '' : ` · ${status}`}`
    this.item.text = style === 'icon' ? icon : `${icon} ${style === 'name' ? state.project.name : label}`
    if (style !== 'full') this.item.tooltip = `${label}\n${typeof this.item.tooltip === 'string' ? this.item.tooltip : ''}`
  }

  private render(state: RemoteState | null): void {
    this.rendering += 1
    this.last = state
    if (!state || !this.deps.appearance.showStatusBar()) {
      this.item.hide()
      return
    }
    if (!state.signedIn) this.renderSignedOut(state)
    else if (state.unauthorized) this.renderUnauthorized(state)
    else if (!state.ciRepository) this.renderUnlinked(state)
    else this.renderRun(state, RemoteStates.latestRun(state))
    this.item.show()
  }

  private renderSignedOut(state: RemoteState): void {
    this.item.tooltip = t('WarpEngine: sign in to see the pipeline')
    this.item.command = 'warpengine.signIn'
    this.show('$(rocket)', state)
  }

  private renderUnauthorized(state: RemoteState): void {
    this.item.tooltip = t('The host refused the stored token: click to sign in again.')
    this.item.command = 'warpengine.reauthorize'
    this.show('$(key)', state)
  }

  private renderUnlinked(state: RemoteState): void {
    if (this.deps.settings.localEnabled() && this.deps.local.setupRemedy() === 'setupLocalCi') {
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
    this.show('$(rocket)', state)
  }

  private async linkAdminPage(state: RemoteState): Promise<void> {
    const rendering: number = this.rendering
    const url: string | null = state.software ? await this.deps.hostInfo.adminUrl(state.software).catch(() => null) : null
    if (!url || rendering !== this.rendering) return
    this.item.tooltip = t('No CI repository is linked to this software: link one on its admin page')
    this.item.command = TreeNode.openUrl(url)
  }

  private renderRun(state: RemoteState, run: PipelineRun | null): void {
    this.item.tooltip = run ? PipelineStatusBar.tooltip(run, state.headRun !== null) : t('No runs yet')
    this.item.command = run?.url ? TreeNode.openUrl(run.url) : 'warpengine.refresh'
    this.show(PipelineStatusBar.icon(run), state, run?.status ?? null)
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
