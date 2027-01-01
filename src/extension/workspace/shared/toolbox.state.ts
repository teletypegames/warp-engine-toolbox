/**
 * Everything the toolbox keeps in VS Code: its settings, its stored sessions and its global and workspace state.
 *
 * @module
 */
import type * as vscode from 'vscode'
import type { SettingsService } from '@/domain/service/shared/settings.service'

const SECTION = 'warpengine'

interface Section {
  readonly properties?: Record<string, unknown>
}

/** Clears what the toolbox keeps in VS Code, for a reset. */
export class ToolboxState {
  /**
   * Creates the state.
   *
   * @param context - The extension context: its manifest (the settings it contributes), its secrets and mementos.
   * @param settings - Counts and removes the settings.
   */
  public constructor(private readonly context: vscode.ExtensionContext, private readonly settings: SettingsService) {}

  /**
   * Counts the settings the toolbox contributes that are set anywhere (user, workspace or a folder).
   *
   * @returns How many are set.
   */
  public setSettings(): number {
    return this.settings.countSet(this.settingKeys())
  }

  /**
   * Removes every toolbox setting from the user settings, the workspace and each workspace folder, the stored
   * sessions and application keys from the secret storage, and every key of the global and workspace state.
   */
  public async clear(): Promise<void> {
    await this.settings.clear(this.settingKeys())
    await this.context.secrets.delete(`${SECTION}.sessions`)
    await this.context.secrets.delete(`${SECTION}.applicationKeys`)
    for (const memento of [this.context.globalState, this.context.workspaceState]) {
      for (const key of memento.keys()) await memento.update(key, undefined)
    }
  }

  private settingKeys(): string[] {
    const manifest = this.context.extension.packageJSON as { contributes?: { configuration?: Section | readonly Section[] } }
    const configuration: Section | readonly Section[] = manifest.contributes?.configuration ?? []
    const sections: readonly Section[] = Array.isArray(configuration) ? configuration : [configuration as Section]
    return sections.flatMap((section: Section) => Object.keys(section.properties ?? {})).map((key: string) => key.slice(SECTION.length + 1))
  }
}
