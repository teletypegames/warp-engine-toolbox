/**
 * The port of the toolbox's user settings: the `warpengine.*` keys, read raw and written into the user's settings.
 * The services check the values; the adapter only stores them.
 *
 * @module
 */

/** A change of the settings, as the listeners of {@link SettingsRepository.watch} get it. */
export interface SettingChange {
  /**
   * Tells whether a setting or a section of settings changed.
   *
   * @param key - The key below `warpengine.`, or a section of it such as `paint`.
   * @returns `true` when it, or a key inside it, changed.
   */
  affects(key: string): boolean
}

/** A subscription to setting changes. */
export interface SettingsSubscription {
  /** Stops the listener. */
  dispose(): void
}

/** Reads and writes the `warpengine.*` settings. */
export interface SettingsRepository {
  /**
   * Reads a setting as the user wrote it, the most specific scope winning (folder, workspace, user, default).
   *
   * @param key - The key below `warpengine.`, such as `pipeline.pollSeconds`.
   * @returns The raw value, `undefined` when it has none.
   */
  read(key: string): unknown

  /**
   * Writes a setting into the user's (global) settings.
   *
   * @param key - The key below `warpengine.`.
   * @param value - The new value.
   */
  write(key: string, value: unknown): Promise<void>

  /**
   * Calls a listener after every change of the toolbox's settings.
   *
   * @param listener - Receives the change.
   * @returns The subscription.
   */
  watch(listener: (change: SettingChange) => void): SettingsSubscription

  /**
   * Counts the settings that are set in any scope (user, workspace or a workspace folder).
   *
   * @param keys - The keys below `warpengine.` to look at.
   * @returns How many of them are set.
   */
  countSet(keys: readonly string[]): number

  /**
   * Removes settings from every scope: the user's settings, the workspace and each workspace folder.
   *
   * @param keys - The keys below `warpengine.`.
   */
  clear(keys: readonly string[]): Promise<void>
}
