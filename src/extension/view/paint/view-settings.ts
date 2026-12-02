/**
 * The Paint editor's view switches in the user's settings: `warpengine.paint.showGrid`, `showCheckerboard` and
 * `showGuides`, read when an editor opens and written when a switch is flipped.
 *
 * @module
 */
import * as vscode from 'vscode'
import type { ViewSwitches } from '../../../domain/model/paint/sprite-message.model'

const KEYS: Readonly<Record<keyof ViewSwitches, string>> = { grid: 'showGrid', checker: 'showCheckerboard', guides: 'showGuides' }

/** Reads and writes the view switches. */
export class ViewSettings {
  /**
   * The switches as the settings hold them.
   *
   * @returns The grid and the guides on, the checkerboard off, unless the user changed them.
   */
  public static read(): ViewSwitches {
    const config: vscode.WorkspaceConfiguration = vscode.workspace.getConfiguration('warpengine.paint')
    return { grid: config.get<boolean>(KEYS.grid) ?? true, checker: config.get<boolean>(KEYS.checker) ?? false, guides: config.get<boolean>(KEYS.guides) ?? true }
  }

  /**
   * Saves one switch into the user's (global) settings.
   *
   * @param name - The switch.
   * @param on - Its new state.
   */
  public static async write(name: keyof ViewSwitches, on: boolean): Promise<void> {
    await vscode.workspace.getConfiguration('warpengine.paint').update(KEYS[name], on, vscode.ConfigurationTarget.Global)
  }
}
