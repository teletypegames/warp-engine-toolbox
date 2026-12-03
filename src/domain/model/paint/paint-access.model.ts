/**
 * Where WarpEngine Paint edits: only in a WarpEngine project whose platform the host gave a graphics profile.
 *
 * @module
 */
import { msg } from '@/domain/model/shared/message.model'
import type { Message } from '@/domain/model/shared/message.model'
import { NewSprites } from '@/domain/model/paint/new-sprite.model'
import { Palettes } from '@/domain/model/paint/palette.model'
import type { Palette } from '@/domain/model/paint/palette.model'
import type { GraphicsDescription, GraphicsPaletteDescription } from '@/domain/model/host/graphics-description.model'
import type { ProfilePalette } from '@/domain/model/paint/sprite-message.model'
import type { Sprite, SpriteProperty } from '@/domain/model/paint/sprite.model'
import type { Project } from '@/domain/model/project/project.model'

/** Decides whether Paint may edit a file. */
export class PaintAccess {
  /**
   * The graphics profile Paint edits a project's sprites with.
   *
   * @param project - The project the file is in, or `null`.
   * @returns The profile, or `null` when Paint is off there.
   */
  public static profile(project: Project | null): GraphicsDescription | null {
    return project?.platform?.graphics ?? null
  }

  /**
   * The palettes of a profile as sprite palettes (the transparent entry at 0), for the palette switcher.
   *
   * @param profile - The profile, or `null`.
   * @returns The palettes, or none.
   */
  public static palettes(profile: GraphicsDescription | null): ProfilePalette[] {
    return (profile?.palettes ?? []).map((palette: GraphicsPaletteDescription) => ({ key: palette.key, label: palette.label, colors: Palettes.fromHex(palette.colors).colors }))
  }

  /**
   * The palette an RGB sprite is indexed on for a hardware export (TIC-80 tiles, C64 data): the profile palette the
   * sprite names, else the hardware's own when every palette of the profile is fixed, else the sprite's swatches (the
   * cart's colors), else the profile's first.
   *
   * @param profile - The platform's profile.
   * @param sprite - The sprite.
   * @returns The palette, its entry 0 transparent.
   */
  public static hardwarePalette(profile: GraphicsDescription, sprite: Sprite): Palette {
    const named: GraphicsPaletteDescription | undefined = profile.palettes.find((palette: GraphicsPaletteDescription) => palette.key === sprite.properties[NewSprites.PALETTE])
    const fixed: GraphicsPaletteDescription | undefined = profile.palettes.every((palette: GraphicsPaletteDescription) => palette.fixed) ? profile.palettes[0] : undefined
    const chosen: GraphicsPaletteDescription | undefined = named ?? fixed
    if (chosen !== undefined) return NewSprites.palette(chosen)
    return sprite.palette.colors.length > 1 || profile.palettes[0] === undefined ? sprite.palette : NewSprites.palette(profile.palettes[0])
  }

  /**
   * Tells whether a sprite's palette is the hardware's (fixed): the profile palette its `warpengine.palette` names.
   *
   * @param profile - The profile, or `null`.
   * @param sprite - The sprite, or `null`.
   * @returns `true` when the palette's colors cannot be edited.
   */
  public static paletteFixed(profile: GraphicsDescription | null, sprite: Sprite | null): boolean {
    const key: SpriteProperty | undefined = sprite?.properties[NewSprites.PALETTE]
    const fixed: GraphicsPaletteDescription | undefined = profile?.palettes.find((palette: GraphicsPaletteDescription) => palette.key === key)
    return fixed?.fixed ?? (profile?.palettes.every((palette: GraphicsPaletteDescription) => palette.fixed) === true && profile.palettes.length > 0)
  }

  /**
   * Why Paint does not edit a file.
   *
   * @param project - The project the file is in, or `null`.
   * @returns The reason, or `null` when Paint edits it.
   */
  public static refusal(project: Project | null): Message | null {
    if (project === null) return msg('WarpEngine Paint edits sprites inside a WarpEngine project only; this file is in none.')
    if (PaintAccess.profile(project) === null) return msg('WarpEngine Paint is not available for {0} projects.', project.platform?.label ?? project.platformName)
    return null
  }
}
