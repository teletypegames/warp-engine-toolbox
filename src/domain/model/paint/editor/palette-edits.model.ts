/**
 * Editing a sprite's palette: one entry changed, an entry added, the palette replaced (an import, a switch to another
 * fixed palette), an entry moved with every pixel's index following it, and the ramps — hue-shifted colors between two
 * entries on an editable palette, the nearest existing entries on a fixed one.
 *
 * @module
 */
import { ColorConversion } from '@/domain/model/paint/sprite/color-conversion.model'
import { Palettes } from '@/domain/model/paint/sprite/palette.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { Sprite, SpriteCel } from '@/domain/model/paint/sprite/sprite.model'
import type { BatchEdit, PaletteEdit, PixelPatch } from '@/domain/model/paint/sprite/sprite-edit.model'

type Cel = SpriteCel<PixelImage> | null

/** Builds palette edits and ramps. */
export class PaletteEdits {
  /**
   * One entry changed, or one added at the end.
   *
   * @param sprite - The sprite.
   * @param index - The entry (from 1; one past the end adds).
   * @param color - The new color.
   * @returns The edit, or `null` for the transparent entry 0 or a full palette.
   */
  public static set(sprite: Sprite, index: number, color: PaletteColor): PaletteEdit | null {
    if (index < 1 || index > sprite.palette.colors.length || index >= Palettes.MAX_COLORS) return null
    return { kind: 'palette', before: sprite.palette, after: Palettes.with(sprite.palette, index, color) }
  }

  /**
   * The palette replaced by new colors from index 1, the transparent entry kept at 0.
   *
   * @param sprite - The sprite.
   * @param colors - The colors.
   * @returns The edit.
   */
  public static replace(sprite: Sprite, colors: readonly PaletteColor[]): PaletteEdit {
    return { kind: 'palette', before: sprite.palette, after: { colors: [Palettes.CLEAR, ...colors.slice(0, Palettes.MAX_COLORS - 1)] } }
  }

  /**
   * An entry moved to another place; in an indexed sprite every pixel's index follows its color (an RGB sprite's pixels
   * do not depend on the palette).
   *
   * @param sprite - The sprite.
   * @param from - The entry (from 1).
   * @param to - Its new index (from 1).
   * @returns The edit (the palette, and a patch per cel of an indexed sprite), or `null` when nothing moves.
   */
  public static move(sprite: Sprite, from: number, to: number): BatchEdit | null {
    const size: number = sprite.palette.colors.length
    if (from < 1 || to < 1 || from >= size || to >= size || from === to) return null
    const order: number[] = Array.from({ length: size }, (_unused: unknown, index: number) => index)
    order.splice(to, 0, ...order.splice(from, 1))
    const remap: Uint8Array = new Uint8Array(256).map((_value: number, index: number) => index)
    order.forEach((old: number, index: number) => { remap[old] = index })
    const palette: PaletteEdit = { kind: 'palette', before: sprite.palette, after: { colors: order.map((old: number) => Palettes.color(sprite.palette, old)) } }
    return { kind: 'batch', edits: [palette, ...(sprite.colorMode === 'rgb' ? [] : PaletteEdits.remapCels(sprite, remap))] }
  }

  /**
   * Colors between two, the hue turning a little toward the warm side as they get lighter (hue shifting).
   *
   * @param from - The first color.
   * @param to - The last color.
   * @param steps - How many colors in all, both ends included (at least 2).
   * @returns The ramp.
   */
  public static ramp(from: PaletteColor, to: PaletteColor, steps: number): PaletteColor[] {
    const count: number = Math.max(2, Math.round(steps))
    return Array.from({ length: count }, (_unused: unknown, step: number) => {
      const t: number = step / (count - 1)
      const shift: number = Math.sin(Math.PI * t) * 12
      const mix = (a: number, b: number, warm: number): number => Math.max(0, Math.min(255, Math.round(a + (b - a) * t + warm)))
      return { red: mix(from.red, to.red, shift), green: mix(from.green, to.green, shift / 3), blue: mix(from.blue, to.blue, -shift), alpha: 255 }
    })
  }

  /**
   * The existing entries nearest to some colors (ΔE in Lab), for a fixed palette.
   *
   * @param colors - The palette's entries.
   * @param wanted - The colors wanted.
   * @returns For each wanted color, the index of its nearest entry (never the transparent 0).
   */
  public static nearest(colors: readonly PaletteColor[], wanted: readonly PaletteColor[]): number[] {
    return wanted.map((color: PaletteColor) => ColorConversion.image({ width: 1, height: 1, pixels: new Uint8Array([color.red, color.green, color.blue, 255]) }, { colors }).image.pixels[0] ?? 1)
  }

  private static remapCels(sprite: Sprite, remap: Uint8Array): PixelPatch[] {
    return sprite.cels.flatMap((row: Cel[], layer: number) => row.flatMap((cel: Cel, frame: number): PixelPatch[] => {
      if (cel?.kind !== 'image') return []
      const before: Uint32Array = cel.image.pixels.slice()
      const after: Uint32Array = before.map((index: number) => remap[index] ?? index)
      return [{ kind: 'pixels', layer, frame, rect: { x: 0, y: 0, width: cel.image.width, height: cel.image.height }, before, after }]
    }))
  }
}
