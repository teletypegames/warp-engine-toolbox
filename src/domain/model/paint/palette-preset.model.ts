/**
 * The palettes an editable sprite palette may be replaced with: the profile's own editable palettes, then the presets
 * (LibreSprite's built-in palettes), those that fit the sprite's preset. A fixed (hardware) palette offers none.
 *
 * @module
 */
import { NewSprites } from '@/domain/model/paint/new-sprite.model'
import { PALETTE_PRESETS } from '@/domain/model/paint/palette-preset.data'
import { Palettes } from '@/domain/model/paint/palette.model'
import type { PaletteColor } from '@/domain/model/paint/palette.model'
import type { GraphicsDescription, GraphicsPaletteDescription, GraphicsPresetDescription } from '@/domain/model/host/graphics-description.model'
import type { ProfilePalette } from '@/domain/model/paint/sprite-message.model'
import type { Sprite } from '@/domain/model/paint/sprite.model'

/** A preset as the generated data lists it. */
export interface PalettePresetSource {
  /** The key a sprite's `warpengine.palette` stores (`libresprite.<file>`). */
  readonly key: string
  /** The name shown. */
  readonly label: string
  /** The colors as space-separated `rrggbb`, without the transparent entry. */
  readonly colors: string
}

/** The palettes an editable palette may switch to. */
export class PalettePresets {
  private static cache: readonly ProfilePalette[] | null = null

  /**
   * Every preset, the transparent entry at 0.
   *
   * @returns The presets in file-name order.
   */
  public static all(): readonly ProfilePalette[] {
    PalettePresets.cache ??= PALETTE_PRESETS.map((source: PalettePresetSource) => ({
      key: source.key, label: source.label, colors: Palettes.fromHex(source.colors.split(' ')).colors.slice(0, Palettes.MAX_COLORS)
    }))
    return PalettePresets.cache
  }

  /**
   * The palettes a sprite's palette may be replaced with: none on a fixed palette, else the profile's editable
   * palettes and then the presets, each no longer than the sprite's preset allows.
   *
   * @param profile - The platform's profile, or `null`.
   * @param sprite - The sprite, or `null`.
   * @param fixed - Whether the sprite's palette is the hardware's.
   * @returns The choices, the transparent entry at 0 of each.
   */
  public static choices(profile: GraphicsDescription | null, sprite: Sprite | null, fixed: boolean): ProfilePalette[] {
    if (fixed || profile === null) return []
    const own: ProfilePalette[] = profile.palettes.filter((palette: GraphicsPaletteDescription) => !palette.fixed)
      .map((palette: GraphicsPaletteDescription) => ({ key: palette.key, label: palette.label, colors: Palettes.fromHex(palette.colors).colors }))
    const limit: number = PalettePresets.limit(profile, sprite)
    return [...own, ...PalettePresets.all()].filter((palette: ProfilePalette) => palette.colors.length - 1 <= limit)
  }

  /**
   * Finds the choice a palette is: the one the sprite names, when its colors are still the sprite's.
   *
   * @param choices - The choices.
   * @param key - The key the sprite's `warpengine.palette` holds, if any.
   * @param colors - The sprite's palette entries.
   * @returns The choice's key, or `null` for a palette of the user's own.
   */
  public static current(choices: readonly ProfilePalette[], key: unknown, colors: readonly PaletteColor[]): string | null {
    const named: ProfilePalette | undefined = choices.find((choice: ProfilePalette) => choice.key === key)
    if (named?.colors.length !== colors.length) return null
    return named.colors.every((color: PaletteColor, index: number) => Palettes.hex(color) === Palettes.hex(colors[index] ?? Palettes.CLEAR)) ? named.key : null
  }

  private static limit(profile: GraphicsDescription, sprite: Sprite | null): number {
    const preset: GraphicsPresetDescription | undefined = profile.presets.find((item: GraphicsPresetDescription) => item.key === sprite?.properties[NewSprites.PRESET])
    return preset?.colors?.max ?? Palettes.MAX_COLORS - 1
  }
}
