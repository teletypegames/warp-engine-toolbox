/**
 * A new sprite from the host's graphics profile: a preset's size, pixel ratio and grid, a palette with the
 * transparent entry at 0, and the `warpengine.*` properties that remember where it came from.
 *
 * @module
 */
import { Palettes } from '@/domain/model/paint/sprite/palette.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import type { GraphicsPaletteDescription, GraphicsPresetDescription } from '@/domain/model/host/graphics-description.model'
import type { Palette } from '@/domain/model/paint/sprite/palette.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** What {@link NewSprites.fromPreset} starts from. */
export interface SpriteStart {
  /** The profile's name, e.g. `c64`. */
  readonly profile: string
  /** The preset. */
  readonly preset: GraphicsPresetDescription
  /** The palette. */
  readonly palette: GraphicsPaletteDescription
}

/** Creates sprites from a graphics profile. */
export class NewSprites {
  /** The sprite property naming the profile. */
  public static readonly PROFILE: string = 'warpengine.profile'
  /** The sprite property naming the preset. */
  public static readonly PRESET: string = 'warpengine.preset'
  /** The sprite property naming the palette. */
  public static readonly PALETTE: string = 'warpengine.palette'

  /**
   * The palette of a profile as a sprite palette: the transparent entry at 0, the profile's colors from 1.
   *
   * @param palette - The profile's palette.
   * @returns The sprite palette.
   */
  public static palette(palette: GraphicsPaletteDescription): Palette {
    return Palettes.fromHex(palette.colors)
  }

  /**
   * A preset of a free size, for a profile that allows any size (its `freeSize`).
   *
   * @param width - The width in pixels.
   * @param height - The height in pixels.
   * @param exportKey - The export a free-size sprite writes (the profile's first preset's).
   * @returns The preset.
   */
  public static freePreset(width: number, height: number, exportKey: string): GraphicsPresetDescription {
    return { key: 'free', label: `${String(width)}×${String(height)}`, width, height, pixelRatio: [1, 1], colors: null, cell: null, export: exportKey }
  }

  /**
   * Creates a sprite: one empty layer and frame, the preset's size, pixel ratio and cell grid, the palette.
   *
   * @param start - The profile, the preset and the palette.
   * @returns The sprite.
   */
  public static fromPreset(start: SpriteStart): Sprite {
    const [ratioWidth, ratioHeight] = start.preset.pixelRatio
    const sprite: Sprite = Sprites.create({
      width: start.preset.width, height: start.preset.height,
      palette: NewSprites.palette(start.palette), pixelRatio: { width: ratioWidth, height: ratioHeight }
    })
    const cell: GraphicsPresetDescription['cell'] = start.preset.cell
    sprite.grid = cell === null ? null : { x: 0, y: 0, width: cell.width, height: cell.height }
    sprite.properties = { [NewSprites.PROFILE]: start.profile, [NewSprites.PRESET]: start.preset.key, [NewSprites.PALETTE]: start.palette.key }
    return sprite
  }
}
