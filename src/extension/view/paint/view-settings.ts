/**
 * The Paint editor's settings: the view switches `warpengine.paint.showGrid`, `showCheckerboard` and `showGuides`,
 * read when an editor opens and written when a switch is flipped, and the defaults a sprite opens with (zoom, pixel
 * grid, onion skin, pixel-perfect, tooltips).
 *
 * @module
 */
import * as vscode from 'vscode'
import type { PaintPreferences, PaintZoom, ViewSwitches } from '@/domain/model/paint/sprite-message.model'
import { ToolboxSettings } from '@/extension/workspace/shared/toolbox.settings'

const KEYS: Readonly<Record<keyof ViewSwitches, string>> = { grid: 'showGrid', checker: 'showCheckerboard', guides: 'showGuides' }
const ZOOMS: readonly string[] = ['1', '2', '4', '8', '16', '32', '64']
const COLOR = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i
const TINT_BEFORE: readonly [number, number, number] = [255, 64, 64]
const TINT_AFTER: readonly [number, number, number] = [64, 128, 255]

/** Reads and writes the Paint settings. */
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

  /**
   * The defaults a sprite opens with; a missing or out-of-range value falls back to the toolbox's default.
   *
   * @returns The zoom (100%), the pixel grid from 400%, no onion skin at 35% in red and blue, pixel-perfect off, tooltips after 350 ms.
   */
  public static preferences(): PaintPreferences {
    const config: vscode.WorkspaceConfiguration = ToolboxSettings.config()
    return {
      zoom: ViewSettings.zoom(config.get<string>('paint.defaultZoom', '1')),
      pixelGridZoom: ToolboxSettings.number('paint.pixelGridZoom', 4, 1),
      onionBefore: Math.min(3, ToolboxSettings.number('paint.onionSkin.before', 0, 0)),
      onionAfter: Math.min(3, ToolboxSettings.number('paint.onionSkin.after', 0, 0)),
      onionOpacity: Math.min(1, ToolboxSettings.number('paint.onionSkin.opacity', 0.35, 0)),
      tintBefore: ViewSettings.color(config.get<string>('paint.onionSkin.tintBefore', ''), TINT_BEFORE),
      tintAfter: ViewSettings.color(config.get<string>('paint.onionSkin.tintAfter', ''), TINT_AFTER),
      pixelPerfect: config.get<boolean>('paint.pixelPerfect', false),
      tooltipDelayMs: ToolboxSettings.number('paint.tooltipDelayMs', 350, 0)
    }
  }

  private static zoom(value: string): PaintZoom {
    if (value === 'fit') return 'fit'
    return ZOOMS.includes(value) ? Number(value) : 1
  }

  private static color(value: string, fallback: readonly [number, number, number]): readonly [number, number, number] {
    const match: RegExpExecArray | null = COLOR.exec(value.trim())
    if (!match) return fallback
    return [parseInt(match[1] ?? '0', 16), parseInt(match[2] ?? '0', 16), parseInt(match[3] ?? '0', 16)]
  }
}
