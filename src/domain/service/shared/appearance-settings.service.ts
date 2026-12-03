/**
 * The toolbox's appearance settings outside Paint, checked: the pipeline status bar item, the project and catalog
 * views, the Dashboard's tab and times, and where Play opens. Read through the
 * {@link domain/repository/shared/settings.repository!SettingsRepository} on every use.
 *
 * @module
 */
import { SettingValues } from '@/domain/model/shared/setting-value.model'
import { SettingChoices } from '@/domain/model/shared/toolbox-settings.model'
import type { CatalogGrouping, DashboardTab, PlayPlacement, StatusBarSide, StatusBarText, TimeFormat, VersionDisplay } from '@/domain/model/shared/toolbox-settings.model'
import type { SettingChange, SettingsRepository, SettingsSubscription } from '@/domain/repository/shared/settings.repository'

/** Gives the appearance settings, each falling back to its default when it is missing or out of range. */
export class AppearanceSettingsService {
  /** The section whose change the pipeline status bar item redraws for. */
  public static readonly STATUS_BAR: string = 'pipeline'
  /** The section whose change the project view redraws for. */
  public static readonly PROJECT_VIEW: string = 'projectView'
  /** The section whose change the catalog view redraws for. */
  public static readonly CATALOG_VIEW: string = 'catalogView'
  /** The section whose change the Dashboard redraws for. */
  public static readonly DASHBOARD: string = 'dashboard'

  /**
   * Creates the service.
   *
   * @param repository - Where the settings are kept.
   */
  public constructor(private readonly repository: SettingsRepository) {}

  /**
   * Calls a listener when a section of settings changes.
   *
   * @param keys - The keys or sections below `warpengine.` to watch.
   * @param listener - Called after a change of any of them.
   * @returns The subscription.
   */
  public watch(keys: readonly string[], listener: () => void): SettingsSubscription {
    return this.repository.watch((change: SettingChange) => { if (keys.some((key: string) => change.affects(key))) listener() })
  }

  /**
   * Tells whether the pipeline status bar item is shown (`warpengine.pipeline.showStatusBar`).
   *
   * @returns `true` by default.
   */
  public showStatusBar(): boolean {
    return SettingValues.boolean(this.repository.read('pipeline.showStatusBar'), true)
  }

  /**
   * Which side of the status bar the pipeline item is on (`warpengine.pipeline.statusBarAlignment`).
   *
   * @returns `left` by default.
   */
  public statusBarSide(): StatusBarSide {
    return SettingValues.choice(this.repository.read('pipeline.statusBarAlignment'), SettingChoices.STATUS_BAR_SIDE, 'left')
  }

  /**
   * What the pipeline item shows (`warpengine.pipeline.statusBarText`).
   *
   * @returns `full` by default.
   */
  public statusBarText(): StatusBarText {
    return SettingValues.choice(this.repository.read('pipeline.statusBarText'), SettingChoices.STATUS_BAR_TEXT, 'full')
  }

  /**
   * How many pipeline runs the project view lists (`warpengine.projectView.runs`).
   *
   * @returns 10 by default.
   */
  public projectRuns(): number {
    return SettingValues.number(this.repository.read('projectView.runs'), 10, { min: 1, max: 100 })
  }

  /**
   * How many releases the project view lists (`warpengine.projectView.releases`).
   *
   * @returns 15 by default.
   */
  public projectReleases(): number {
    return SettingValues.number(this.repository.read('projectView.releases'), 15, { min: 1, max: 100 })
  }

  /**
   * Where the project view shows the project's version (`warpengine.projectView.showVersion`).
   *
   * @returns `description` (greyed after the name) by default.
   */
  public versionDisplay(): VersionDisplay {
    return SettingValues.choice(this.repository.read('projectView.showVersion'), SettingChoices.VERSION_DISPLAY, 'description')
  }

  /**
   * How the catalog view groups the softwares (`warpengine.catalogView.groupBy`).
   *
   * @returns `platform` by default.
   */
  public catalogGrouping(): CatalogGrouping {
    return SettingValues.choice(this.repository.read('catalogView.groupBy'), SettingChoices.CATALOG_GROUPING, 'platform')
  }

  /**
   * The tab the Dashboard opens on (`warpengine.dashboard.defaultTab`).
   *
   * @returns `last` (the tab left last time) by default.
   */
  public dashboardTab(): DashboardTab {
    return SettingValues.choice(this.repository.read('dashboard.defaultTab'), SettingChoices.DASHBOARD_TAB, 'last')
  }

  /**
   * How the Dashboard writes times (`warpengine.dashboard.timeFormat`).
   *
   * @returns `relative` by default.
   */
  public timeFormat(): TimeFormat {
    return SettingValues.choice(this.repository.read('dashboard.timeFormat'), SettingChoices.TIME_FORMAT, 'relative')
  }

  /**
   * Where Play opens (`warpengine.play.openIn`).
   *
   * @returns `beside` by default.
   */
  public playPlacement(): PlayPlacement {
    return SettingValues.choice(this.repository.read('play.openIn'), SettingChoices.PLAY_PLACEMENT, 'beside')
  }
}
