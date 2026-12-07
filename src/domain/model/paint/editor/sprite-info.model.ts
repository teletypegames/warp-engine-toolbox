/**
 * What the Paint editor's Info panel shows of a sprite, put together from the sprite's properties, its graphics
 * profile and the export settings of the project's `we.paint.json`.
 *
 * @module
 */
import { NewSprites } from '@/domain/model/paint/sprite/new-sprite.model'
import { PalettePresets } from '@/domain/model/paint/editor/palette-preset.model'
import { PaintSettingsFiles } from '@/domain/model/paint/format/paint-settings.model'
import { Tic80Carts } from '@/domain/model/paint/platform/tic80/tic80-cart.model'
import type { GraphicsDescription } from '@/domain/model/host/graphics-description.model'
import type { ExportSettings } from '@/domain/model/paint/export/paint-export.model'
import type { InfoMessage, Tic80Info } from '@/domain/model/paint/editor/sprite-message.model'
import type { Tic80Place } from '@/domain/model/paint/platform/tic80/tic80-cart.model'
import type { Sprite, SpriteProperty } from '@/domain/model/paint/sprite/sprite.model'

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
   * @returns The message: the profile's names of the preset and palette (a palette preset's name, the keys when neither
   *   knows them),
   *   and for a TIC-80 sprite the cart place its own properties keep.
   */
  public static of(sprite: Sprite, profile: GraphicsDescription | null, settings: ExportSettings | null): InfoMessage {
    const presets: readonly Named[] = profile === null ? [] : profile.presets
    const palettes: readonly Named[] = [...(profile === null ? [] : profile.palettes), ...PalettePresets.all()]
    return {
      kind: 'info', profile: profile === null ? null : profile.profile,
      preset: SpriteInfos.name(sprite.properties[NewSprites.PRESET], presets),
      palette: SpriteInfos.name(sprite.properties[NewSprites.PALETTE], palettes),
      colorSet: SpriteInfos.colorSet(sprite, profile),
      export: settings === null || Object.keys(settings.entry).length === 0 ? null : settings.entry,
      tic80: SpriteInfos.tic80(sprite),
      changeable: settings !== null,
      resizable: profile !== null && profile.freeSize !== null
    }
  }

  private static tic80(sprite: Sprite): Tic80Info | null {
    const place: Tic80Place | null = Tic80Carts.parsePlace(sprite.properties['warpengine.tic80.place'])
    if (place === null) return null
    const cart: SpriteProperty | undefined = sprite.properties['warpengine.tic80.cart']
    const hash: SpriteProperty | undefined = sprite.properties['warpengine.tic80.hash']
    return {
      cart: typeof cart === 'string' && cart !== '' ? cart : null, place: Tic80Carts.formatPlace(place),
      spr: Tic80Carts.sprId(sprite, place).id, exported: typeof hash === 'string' && hash !== ''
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
