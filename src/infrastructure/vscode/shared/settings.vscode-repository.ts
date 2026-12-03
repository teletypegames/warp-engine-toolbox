/**
 * The {@link domain/repository/shared/settings.repository!SettingsRepository} port on VS Code's configuration: the
 * `warpengine` section of the user, workspace and folder settings.
 *
 * @module
 */
import * as vscode from 'vscode'
import type { SettingChange, SettingsRepository, SettingsSubscription } from '@/domain/repository/shared/settings.repository'

const SECTION = 'warpengine'

/** Reads and writes the `warpengine.*` settings in VS Code. */
export class VsCodeSettingsRepository implements SettingsRepository {
  /**
   * Reads a setting from VS Code's configuration.
   *
   * @param key - The key below `warpengine.`.
   * @returns The value of the most specific scope that sets it, or the contributed default.
   */
  public read(key: string): unknown {
    return vscode.workspace.getConfiguration(SECTION).get<unknown>(key)
  }

  /**
   * Writes a setting into the user's (global) settings.
   *
   * @param key - The key below `warpengine.`.
   * @param value - The new value.
   */
  public async write(key: string, value: unknown): Promise<void> {
    await vscode.workspace.getConfiguration(SECTION).update(key, value, vscode.ConfigurationTarget.Global)
  }

  /**
   * Listens to `onDidChangeConfiguration` for changes inside `warpengine`.
   *
   * @param listener - Receives the change, which tells keys below `warpengine.` apart.
   * @returns The subscription.
   */
  public watch(listener: (change: SettingChange) => void): SettingsSubscription {
    return vscode.workspace.onDidChangeConfiguration((event: vscode.ConfigurationChangeEvent) => {
      if (event.affectsConfiguration(SECTION)) listener({ affects: (key: string): boolean => event.affectsConfiguration(`${SECTION}.${key}`) })
    })
  }

  /**
   * Counts the keys set in the user's settings, the workspace or a workspace folder.
   *
   * @param keys - The keys below `warpengine.`.
   * @returns How many are set somewhere.
   */
  public countSet(keys: readonly string[]): number {
    const configuration: vscode.WorkspaceConfiguration = vscode.workspace.getConfiguration(SECTION)
    return keys.filter((key: string) => {
      const inspected = configuration.inspect(key)
      return inspected?.globalValue !== undefined || inspected?.workspaceValue !== undefined || inspected?.workspaceFolderValue !== undefined
    }).length
  }

  /**
   * Removes keys from the user's settings, the workspace and every workspace folder.
   *
   * @param keys - The keys below `warpengine.`.
   */
  public async clear(keys: readonly string[]): Promise<void> {
    for (const key of keys) {
      await vscode.workspace.getConfiguration(SECTION).update(key, undefined, vscode.ConfigurationTarget.Global)
      if (vscode.workspace.workspaceFolders) await vscode.workspace.getConfiguration(SECTION).update(key, undefined, vscode.ConfigurationTarget.Workspace)
      for (const folder of vscode.workspace.workspaceFolders ?? []) await vscode.workspace.getConfiguration(SECTION, folder.uri).update(key, undefined, vscode.ConfigurationTarget.WorkspaceFolder)
    }
  }
}
