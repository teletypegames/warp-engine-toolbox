/**
 * The choices of the toolbox's settings that take one of a list of words, each list with its words in the order the
 * Settings editor shows them.
 *
 * @module
 */

/** When the Dashboard opens by itself (`warpengine.dashboard.openOnStartup`). */
export type DashboardStartup = 'firstStart' | 'always' | 'never'
/** The Dashboard tab it opens on (`warpengine.dashboard.defaultTab`): the one left last time, or a fixed one. */
export type DashboardTab = 'last' | 'project' | 'files' | 'paint' | 'machine' | 'catalog'
/** How the Dashboard writes times (`warpengine.dashboard.timeFormat`): relative, with the date in the tooltip, or the date. */
export type TimeFormat = 'relative' | 'absolute'
/** Which side of the status bar the pipeline item is on (`warpengine.pipeline.statusBarAlignment`). */
export type StatusBarSide = 'left' | 'right'
/** What the pipeline item shows (`warpengine.pipeline.statusBarText`): platform, name and state, the name, or the icon. */
export type StatusBarText = 'full' | 'name' | 'icon'
/** Where Play opens (`warpengine.play.openIn`): beside the editor, in the editor's group, or in a window of its own. */
export type PlayPlacement = 'beside' | 'active' | 'window'
/** Where the project view shows the version (`warpengine.projectView.showVersion`). */
export type VersionDisplay = 'description' | 'label' | 'hidden'
/** How the catalog view groups the softwares (`warpengine.catalogView.groupBy`). */
export type CatalogGrouping = 'platform' | 'status' | 'category' | 'none'

/** The words each choice setting takes. */
export class SettingChoices {
  /** The choices of {@link DashboardStartup}. */
  public static readonly DASHBOARD_STARTUP: readonly DashboardStartup[] = ['firstStart', 'always', 'never']
  /** The choices of {@link DashboardTab}. */
  public static readonly DASHBOARD_TAB: readonly DashboardTab[] = ['last', 'project', 'files', 'paint', 'machine', 'catalog']
  /** The choices of {@link TimeFormat}. */
  public static readonly TIME_FORMAT: readonly TimeFormat[] = ['relative', 'absolute']
  /** The choices of {@link StatusBarSide}. */
  public static readonly STATUS_BAR_SIDE: readonly StatusBarSide[] = ['left', 'right']
  /** The choices of {@link StatusBarText}. */
  public static readonly STATUS_BAR_TEXT: readonly StatusBarText[] = ['full', 'name', 'icon']
  /** The choices of {@link PlayPlacement}. */
  public static readonly PLAY_PLACEMENT: readonly PlayPlacement[] = ['beside', 'active', 'window']
  /** The choices of {@link VersionDisplay}. */
  public static readonly VERSION_DISPLAY: readonly VersionDisplay[] = ['description', 'label', 'hidden']
  /** The choices of {@link CatalogGrouping}. */
  public static readonly CATALOG_GROUPING: readonly CatalogGrouping[] = ['platform', 'status', 'category', 'none']
}
