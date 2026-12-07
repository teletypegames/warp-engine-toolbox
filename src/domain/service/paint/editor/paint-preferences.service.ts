/**
 * WarpEngine Paint's user settings, checked: the view switches (`warpengine.paint.showGrid`, `showCheckerboard`,
 * `showGuides`, written when a switch is flipped), the defaults and the look a sprite opens with, and export on save.
 * Read through the {@link domain/repository/shared/settings.repository!SettingsRepository}.
 *
 * @module
 */
import { SettingValues } from '@/domain/model/shared/setting-value.model'
import { DEFAULT_PAINT_PREFERENCES } from '@/domain/model/paint/editor/sprite-message.model'
import type { PaintLayout, PaintPreferences, PaintZoom, ViewSwitches } from '@/domain/model/paint/editor/sprite-message.model'
import type { SettingsRepository } from '@/domain/repository/shared/settings.repository'

const SWITCH_KEYS: Readonly<Record<keyof ViewSwitches, string>> = { grid: 'paint.showGrid', checker: 'paint.showCheckerboard', guides: 'paint.showGuides' }
const ZOOMS: readonly string[] = ['1', '2', '4', '8', '16', '32', '64']
const LAYOUTS: readonly PaintLayout[] = ['auto', 'still', 'animation']
const D: PaintPreferences = DEFAULT_PAINT_PREFERENCES
const SIDES: readonly ('left' | 'right')[] = ['right', 'left']

/** Gives Paint's settings, each falling back to its default when it is missing or out of range. */
export class PaintPreferencesService {
  /**
   * Creates the service.
   *
   * @param repository - Where the settings are kept.
   */
  public constructor(private readonly repository: SettingsRepository) {}

  /**
   * The view switches as the settings hold them.
   *
   * @returns The grid and the guides on, the checkerboard off, unless the user changed them.
   */
  public switches(): ViewSwitches {
    return {
      grid: SettingValues.boolean(this.repository.read(SWITCH_KEYS.grid), true),
      checker: SettingValues.boolean(this.repository.read(SWITCH_KEYS.checker), false),
      guides: SettingValues.boolean(this.repository.read(SWITCH_KEYS.guides), true)
    }
  }

  /**
   * Saves one view switch into the user's settings.
   *
   * @param name - The switch.
   * @param on - Its new state.
   */
  public async saveSwitch(name: keyof ViewSwitches, on: boolean): Promise<void> {
    await this.repository.write(SWITCH_KEYS[name], on)
  }

  /**
   * Tells whether a sprite is exported on every save (`warpengine.sprite.exportOnSave`).
   *
   * @returns `false` by default.
   */
  public exportOnSave(): boolean {
    return SettingValues.boolean(this.repository.read('sprite.exportOnSave'), false)
  }

  /**
   * The defaults and the look a sprite opens with.
   *
   * @returns The opening defaults (zoom, onion skin, pixel-perfect, layout) and the colors and sizes of the canvas and panels.
   */
  public preferences(): PaintPreferences {
    return { ...this.defaults(), ...this.look() }
  }

  private defaults(): Pick<PaintPreferences, 'zoom' | 'pixelGridZoom' | 'onionBefore' | 'onionAfter' | 'onionOpacity' | 'tintBefore' | 'tintAfter' | 'pixelPerfect' | 'tooltipDelayMs' | 'layout'> {
    return {
      zoom: PaintPreferencesService.zoom(this.repository.read('paint.defaultZoom')),
      pixelGridZoom: this.number('paint.pixelGridZoom', D.pixelGridZoom, { min: 1, max: 64 }),
      onionBefore: this.number('paint.onionSkin.before', D.onionBefore, { min: 0, max: 3 }),
      onionAfter: this.number('paint.onionSkin.after', D.onionAfter, { min: 0, max: 3 }),
      onionOpacity: this.number('paint.onionSkin.opacity', D.onionOpacity, { min: 0, max: 1 }),
      tintBefore: SettingValues.rgb(this.repository.read('paint.onionSkin.tintBefore'), D.tintBefore),
      tintAfter: SettingValues.rgb(this.repository.read('paint.onionSkin.tintAfter'), D.tintAfter),
      pixelPerfect: SettingValues.boolean(this.repository.read('paint.pixelPerfect'), D.pixelPerfect),
      tooltipDelayMs: this.number('paint.tooltipDelayMs', D.tooltipDelayMs, { min: 0, max: 5000 }),
      layout: SettingValues.choice(this.repository.read('paint.layout'), LAYOUTS, D.layout)
    }
  }

  private look(): Pick<PaintPreferences, 'checkerColors' | 'checkerSize' | 'gridColor' | 'tileGridColor' | 'canvasBackground' | 'cellWarningColor' | 'selectionColors' | 'guideColor' | 'sidePanel' | 'swatchSize'> {
    return {
      checkerColors: [this.color('paint.checkerboard.light', D.checkerColors[0]), this.color('paint.checkerboard.dark', D.checkerColors[1])],
      checkerSize: this.number('paint.checkerboard.size', D.checkerSize, { min: 2, max: 64 }),
      gridColor: this.color('paint.gridColor', D.gridColor),
      tileGridColor: this.color('paint.tileGridColor', D.tileGridColor),
      canvasBackground: this.color('paint.canvasBackground', D.canvasBackground),
      cellWarningColor: this.color('paint.cellWarningColor', D.cellWarningColor),
      selectionColors: [this.color('paint.selectionColors.first', D.selectionColors[0]), this.color('paint.selectionColors.second', D.selectionColors[1])],
      guideColor: this.color('paint.guideColor', D.guideColor),
      sidePanel: SettingValues.choice(this.repository.read('paint.sidePanel'), SIDES, D.sidePanel),
      swatchSize: this.number('paint.swatchSize', D.swatchSize, { min: 8, max: 40 })
    }
  }

  private number(key: string, fallback: number, range: { readonly min: number, readonly max: number }): number {
    return SettingValues.number(this.repository.read(key), fallback, range)
  }

  private color(key: string, fallback: string): string {
    return SettingValues.color(this.repository.read(key), fallback)
  }

  private static zoom(raw: unknown): PaintZoom {
    if (raw === 'fit') return 'fit'
    return typeof raw === 'string' && ZOOMS.includes(raw) ? Number(raw) : D.zoom
  }
}
