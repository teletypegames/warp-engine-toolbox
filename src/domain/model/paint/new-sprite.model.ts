/**
 * A new sprite from the host's graphics profile: a preset's size, pixel ratio and grid, a palette with the
 * transparent entry at 0, and the `warpengine.*` properties that remember where it came from.
 *
 * @module
 */
import { Palettes } from './palette.model'
import { Sprites } from './sprite.model'
import type { GraphicsPaletteDescription, GraphicsPresetDescription } from '../host/graphics-description.model'
import type { Palette } from './palette.model'
import type { Sprite } from './sprite.model'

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
