/**
 * The toolbox's behaviour settings, checked: time limits, the local engine on or off and its offers, the pipeline's
 * polling, the docker command, the folder for new projects, the publish check on save and the Dashboard at startup.
 * Read through the {@link domain/repository/shared/settings.repository!SettingsRepository} on every use, so a change
 * takes effect without a reload.
 *
 * @module
 */
import { SettingValues } from '@/domain/model/shared/setting-value.model'
import { SettingChoices, type DashboardStartup } from '@/domain/model/shared/toolbox-settings.model'
import type { SettingChange, SettingsRepository, SettingsSubscription } from '@/domain/repository/shared/settings.repository'

const SECOND = 1000
const MINUTE: number = 60 * SECOND

/** Gives the behaviour settings, each falling back to its default when it is missing or out of range. */
export class SettingsService {
  /**
   * Creates the service.
   *
   * @param repository - Where the settings are kept.
   */
  public constructor(private readonly repository: SettingsRepository) {}

  /**
   * Calls a listener when a setting or a section of settings changes.
   *
   * @param keys - The keys or sections below `warpengine.` to watch.
   * @param listener - Called after a change of any of them.
   * @returns The subscription.
   */
  public watch(keys: readonly string[], listener: () => void): SettingsSubscription {
    return this.repository.watch((change: SettingChange) => { if (keys.some((key: string) => change.affects(key))) listener() })
  }

  /**
   * Tells whether the toolbox shows and uses the local engine at all (`warpengine.local.enabled`).
   *
   * @returns `true` by default; `false` hides the local engine's views, commands, tabs, checks and offers.
   */
  public localEnabled(): boolean {
    return SettingValues.boolean(this.repository.read('local.enabled'), true)
  }

  /**
   * The time limit of a request to the WarpEngine API (`warpengine.http.timeoutSeconds`).
   *
   * @returns Milliseconds; 30 seconds by default.
   */
  public httpTimeoutMs(): number {
    return this.number('http.timeoutSeconds', 30, 1) * SECOND
  }

  /**
   * The time limit of one probe while looking for a WarpEngine on this machine (`warpengine.discovery.probeTimeoutMs`).
   *
   * @returns Milliseconds; 1500 by default.
   */
  public probeTimeoutMs(): number {
    return this.number('discovery.probeTimeoutMs', 1500, 100)
  }

  /**
   * How long Repair waits for Docker and then for the local engine (`warpengine.local.startTimeoutSeconds`).
   *
   * @returns Milliseconds; 90 seconds by default.
   */
  public localStartTimeoutMs(): number {
    return this.number('local.startTimeoutSeconds', 90, 5) * SECOND
  }

  /**
   * Tells whether to offer installing a local engine when no host is set (`warpengine.local.offerSetup`).
   *
   * @returns `true` by default; always `false` while the local engine is off.
   */
  public offerLocalSetup(): boolean {
    return this.localEnabled() && SettingValues.boolean(this.repository.read('local.offerSetup'), true)
  }

  /**
   * Tells whether to offer setting a project up on the local CI (`warpengine.localCi.offer`).
   *
   * @returns `true` by default; always `false` while the local engine is off.
   */
  public offerLocalCi(): boolean {
    return this.localEnabled() && SettingValues.boolean(this.repository.read('localCi.offer'), true)
  }

  /**
   * How long a task of the local engine is followed (`warpengine.localCi.timeoutMinutes`).
   *
   * @returns Milliseconds; 30 minutes by default.
   */
  public localCiTimeoutMs(): number {
    return this.number('localCi.timeoutMinutes', 30, 1) * MINUTE
  }

  /**
   * How often a waiting or running pipeline is asked again (`warpengine.pipeline.pollSeconds`).
   *
   * @returns Milliseconds; 10 seconds by default.
   */
  public pipelinePollMs(): number {
    return this.number('pipeline.pollSeconds', 10, 2) * SECOND
  }

  /**
   * How long the pipeline is polled before it stops (`warpengine.pipeline.pollLimitMinutes`).
   *
   * @returns Milliseconds; 20 minutes by default.
   */
  public pipelinePollLimitMs(): number {
    return this.number('pipeline.pollLimitMinutes', 20, 1) * MINUTE
  }

  /**
   * The time limit of downloading a project template (`warpengine.template.downloadTimeoutSeconds`).
   *
   * @returns Milliseconds; 120 seconds by default.
   */
  public templateTimeoutMs(): number {
    return this.number('template.downloadTimeoutSeconds', 120, 5) * SECOND
  }

  /**
   * The time limit of one request Play's preview server makes to the host (`warpengine.play.upstreamTimeoutSeconds`).
   *
   * @returns Milliseconds; 120 seconds by default.
   */
  public playUpstreamTimeoutMs(): number {
    return this.number('play.upstreamTimeoutSeconds', 120, 5) * SECOND
  }

  /**
   * The docker command Build Like CI, the local engine's log and the containers run (`warpengine.docker`).
   *
   * @returns `docker` by default.
   */
  public docker(): string {
    return SettingValues.text(this.repository.read('docker'), 'docker') || 'docker'
  }

  /**
   * The folder New Game, Clone and Fork offer (`warpengine.defaultLocation`).
   *
   * @returns The folder, or an empty text for the home folder.
   */
  public defaultLocation(): string {
    return SettingValues.text(this.repository.read('defaultLocation'), '')
  }

  /**
   * Tells whether the host is asked what a publish would refuse on every save of the metadata (`warpengine.checkOnSave`).
   *
   * @returns `true` by default.
   */
  public checkOnSave(): boolean {
    return SettingValues.boolean(this.repository.read('checkOnSave'), true)
  }

  /**
   * When the Dashboard opens by itself (`warpengine.dashboard.openOnStartup`).
   *
   * @returns `firstStart` by default.
   */
  public dashboardStartup(): DashboardStartup {
    return SettingValues.choice(this.repository.read('dashboard.openOnStartup'), SettingChoices.DASHBOARD_STARTUP, 'firstStart')
  }

  /**
   * Counts the toolbox's settings set in any scope, for Reset.
   *
   * @param keys - Every key the toolbox contributes, below `warpengine.`.
   * @returns How many are set.
   */
  public countSet(keys: readonly string[]): number {
    return this.repository.countSet(keys)
  }

  /**
   * Removes the toolbox's settings from every scope, for Reset.
   *
   * @param keys - Every key the toolbox contributes, below `warpengine.`.
   */
  public async clear(keys: readonly string[]): Promise<void> {
    await this.repository.clear(keys)
  }

  private number(key: string, fallback: number, min: number): number {
    return SettingValues.number(this.repository.read(key), fallback, { min })
  }
}
