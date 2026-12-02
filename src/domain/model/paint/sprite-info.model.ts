/**
 * What the Paint editor's Info panel shows of a sprite, put together from the sprite's properties, its graphics
 * profile and the export settings of the project's `we.paint.json`.
 *
 * @module
 */
import { NewSprites } from './new-sprite.model'
import { PaintSettingsFiles } from './paint-settings.model'
import type { GraphicsDescription } from '../host/graphics-description.model'
import type { ExportSettings } from './paint-export.model'
import type { InfoMessage } from './sprite-message.model'
import type { Sprite, SpriteProperty } from './sprite.model'

/** A named entry of the profile: a preset or a palette. */
interface Named {
  readonly key: string
  readonly label: string
}

/** Builds the Info panel's message. */
export class SpriteInfos {
  /**
   * The Info panel's message of a sprite.
   *
   * @param sprite - The sprite.
   * @param profile - Its platform's graphics profile, or `null` outside a Paint project.
   * @param settings - Its export settings, or `null` when they cannot be changed (no preset yet, a TIC-80 cart).
   * @returns The message: the profile's names of the preset and palette (the keys when the profile does not know them).
   */
  public static of(sprite: Sprite, profile: GraphicsDescription | null, settings: ExportSettings | null): InfoMessage {
    const presets: readonly Named[] = profile === null ? [] : profile.presets
    const palettes: readonly Named[] = profile === null ? [] : profile.palettes
    return {
      kind: 'info', profile: profile === null ? null : profile.profile,
      preset: SpriteInfos.name(sprite.properties[NewSprites.PRESET], presets),
      palette: SpriteInfos.name(sprite.properties[NewSprites.PALETTE], palettes),
      colorSet: SpriteInfos.colorSet(sprite, profile),
      export: settings === null || Object.keys(settings.entry).length === 0 ? null : settings.entry,
      changeable: settings !== null,
      resizable: profile !== null && profile.freeSize !== null
    }
  }

  private static colorSet(sprite: Sprite, profile: GraphicsDescription | null): string | null {
    return profile !== null && PaintSettingsFiles.hasSharedColors(profile) ? PaintSettingsFiles.setOf(sprite.properties) : null
  }

  private static name(key: SpriteProperty | undefined, known: readonly Named[]): string | null {
    if (typeof key !== 'string') return null
    return known.find((item: Named) => item.key === key)?.label ?? key
  }
}
