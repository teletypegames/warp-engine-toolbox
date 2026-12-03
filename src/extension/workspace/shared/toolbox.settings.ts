/**
 * The tunable settings of the toolbox under `warpengine.*`: time limits, offers, the pipeline's polling, the project
 * view's lists and the Dashboard at startup (Paint's defaults are read by `view/paint/view-settings`). Read on every use,
 * so a change takes effect without a reload.
 *
 * @module
 */
import * as vscode from 'vscode'

const SECTION = 'warpengine'
const SECOND = 1000
const MINUTE: number = 60 * SECOND

/** When the Dashboard opens by itself: at the first start after the install, at every start, or never. */
export type DashboardStartup = 'firstStart' | 'always' | 'never'

/** Reads the toolbox's tunable settings, each falling back to the toolbox's default when it is missing or out of range. */
export class ToolboxSettings {
  /** The setting section whose change the project view redraws for. */
  public static readonly PROJECT_VIEW: string = `${SECTION}.projectView`
  /** The setting key whose change shows or hides the pipeline status bar item. */
  public static readonly STATUS_BAR: string = `${SECTION}.pipeline.showStatusBar`

  /**
   * The time limit of a request to the WarpEngine API (`warpengine.http.timeoutSeconds`).
   *
   * @returns Milliseconds; 30 seconds by default.
   */
  public static httpTimeoutMs(): number {
    return ToolboxSettings.number('http.timeoutSeconds', 30, 1) * SECOND
  }

  /**
   * The time limit of one probe while looking for a WarpEngine on this machine (`warpengine.discovery.probeTimeoutMs`).
   *
   * @returns Milliseconds; 1500 by default.
   */
  public static probeTimeoutMs(): number {
    return ToolboxSettings.number('discovery.probeTimeoutMs', 1500, 100)
  }

  /**
   * How long Repair waits for Docker and for the local engine to come up (`warpengine.local.startTimeoutSeconds`).
   *
   * @returns Milliseconds; 90 seconds by default.
   */
  public static localStartTimeoutMs(): number {
    return ToolboxSettings.number('local.startTimeoutSeconds', 90, 5) * SECOND
  }

  /**
   * Tells whether the toolbox may offer to install a local engine when no host is set (`warpengine.local.offerSetup`).
   *
   * @returns `true` by default.
   */
  public static offerLocalSetup(): boolean {
    return ToolboxSettings.config().get<boolean>('local.offerSetup', true)
  }

  /**
   * Tells whether the toolbox may offer to set a project up on the local CI (`warpengine.localCi.offer`).
   *
   * @returns `true` by default.
   */
  public static offerLocalCi(): boolean {
    return ToolboxSettings.config().get<boolean>('localCi.offer', true)
  }

  /**
   * How long a task of the local engine (such as setting up the local CI) is followed (`warpengine.localCi.timeoutMinutes`).
   *
   * @returns Milliseconds; 30 minutes by default.
   */
  public static localCiTimeoutMs(): number {
    return ToolboxSettings.number('localCi.timeoutMinutes', 30, 1) * MINUTE
  }

  /**
   * How often the pipeline of the current project is asked again while a run is waiting or running (`warpengine.pipeline.pollSeconds`).
   *
   * @returns Milliseconds; 10 seconds by default.
   */
  public static pipelinePollMs(): number {
    return ToolboxSettings.number('pipeline.pollSeconds', 10, 2) * SECOND
  }

  /**
   * How long the pipeline is polled after the last change before it stops (`warpengine.pipeline.pollLimitMinutes`).
   *
   * @returns Milliseconds; 20 minutes by default.
   */
  public static pipelinePollLimitMs(): number {
    return ToolboxSettings.number('pipeline.pollLimitMinutes', 20, 1) * MINUTE
  }

  /**
   * Tells whether the pipeline status bar item is shown (`warpengine.pipeline.showStatusBar`).
   *
   * @returns `true` by default.
   */
  public static showPipelineStatusBar(): boolean {
    return ToolboxSettings.config().get<boolean>('pipeline.showStatusBar', true)
  }

  /**
   * How many pipeline runs the project view lists (`warpengine.projectView.runs`).
   *
   * @returns 10 by default.
   */
  public static projectRuns(): number {
    return ToolboxSettings.number('projectView.runs', 10, 1)
  }

  /**
   * How many releases the project view lists (`warpengine.projectView.releases`).
   *
   * @returns 15 by default.
   */
  public static projectReleases(): number {
    return ToolboxSettings.number('projectView.releases', 15, 1)
  }

  /**
   * The time limit of downloading a project template (`warpengine.template.downloadTimeoutSeconds`).
   *
   * @returns Milliseconds; 120 seconds by default.
   */
  public static templateTimeoutMs(): number {
    return ToolboxSettings.number('template.downloadTimeoutSeconds', 120, 5) * SECOND
  }

  /**
   * The time limit of one request Play's preview server makes to the host (`warpengine.play.upstreamTimeoutSeconds`).
   *
   * @returns Milliseconds; 120 seconds by default.
   */
  public static playUpstreamTimeoutMs(): number {
    return ToolboxSettings.number('play.upstreamTimeoutSeconds', 120, 5) * SECOND
  }

  /**
   * When the Dashboard opens by itself (`warpengine.dashboard.openOnStartup`).
   *
   * @returns `firstStart` by default.
   */
  public static dashboardStartup(): DashboardStartup {
    const value: string = ToolboxSettings.config().get<string>('dashboard.openOnStartup', 'firstStart')
    return value === 'always' || value === 'never' ? value : 'firstStart'
  }

  /**
   * A number setting, or its default when it is missing, not a number or below the minimum.
   *
   * @param key - The key below `warpengine.`.
   * @param fallback - The default.
   * @param minimum - The smallest value taken.
   * @returns The value.
   */
  public static number(key: string, fallback: number, minimum: number): number {
    const value: unknown = ToolboxSettings.config().get<unknown>(key)
    return typeof value === 'number' && Number.isFinite(value) && value >= minimum ? value : fallback
  }

  /**
   * The toolbox's settings section.
   *
   * @returns `warpengine` of the workspace configuration.
   */
  public static config(): vscode.WorkspaceConfiguration {
    return vscode.workspace.getConfiguration(SECTION)
  }
}
