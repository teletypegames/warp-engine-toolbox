/**
 * The project's WarpEngine Paint settings, `.warpengine/paint.json` (committed with the project): the colors every
 * sprite and cell shares, in named sets (`default`, and others for games that change them with raster tricks) — the
 * C64's hardware colors (0–15) under `c64`, the Plus/4's TED attributes (0–127, luminance and color) under `plus4`.
 *
 * @module
 */
import type { C64Colors } from './c64-encoder.model'
import type { SpriteProperty } from './sprite.model'

/** The machines whose shared colors the settings keep. */
export type ColorFamily = 'c64' | 'plus4'

/** The project's Paint settings. */
export interface PaintSettings {
  /** The C64 color sets by name. */
  readonly c64: Readonly<Record<string, C64Colors>>
  /** The Plus/4 color sets by name (the `d022` and `d023` keys stand for $FF16 and $FF17). */
  readonly plus4: Readonly<Record<string, C64Colors>>
}

const KEYS: readonly (keyof C64Colors)[] = ['background', 'd022', 'd023', 'd025', 'd026']

const LIMITS: Readonly<Record<ColorFamily, number>> = { c64: 15, plus4: 127 }

/** Reads and writes the settings file. */
export class PaintSettingsFiles {
  /** The settings file, relative to the project folder. */
  public static readonly PATH: string = '.warpengine/paint.json'
  /** The sprite property naming its color set. */
  public static readonly SET_PROPERTY: string = 'warpengine.c64.colors'
  /** The set a sprite uses when it names none. */
  public static readonly DEFAULT_SET: string = 'default'

  /**
   * The machine whose shared colors a graphics profile uses.
   *
   * @param profile - The profile's name (`c64`, `plus4`, …).
   * @returns `plus4` for the Plus/4, else `c64`.
   */
  public static family(profile: string): ColorFamily {
    return profile === 'plus4' ? 'plus4' : 'c64'
  }

  /**
   * The color set a sprite uses.
   *
   * @param properties - The sprite's properties.
   * @returns The set its `warpengine.c64.colors` names, else `default`.
   */
  public static setOf(properties: Readonly<Record<string, SpriteProperty>>): string {
    const set: SpriteProperty | undefined = properties[PaintSettingsFiles.SET_PROPERTY]
    return typeof set === 'string' ? set : PaintSettingsFiles.DEFAULT_SET
  }

  /**
   * Reads the settings.
   *
   * @param text - The file's text, or `null` when there is no file.
   * @returns The settings; a missing file, unreadable JSON or a set with a missing or invalid color reads as no set.
   */
  public static parse(text: string | null): PaintSettings {
    const json: unknown = PaintSettingsFiles.json(text)
    const root: Record<string, unknown> = typeof json === 'object' && json !== null ? json as Record<string, unknown> : {}
    return { c64: PaintSettingsFiles.sets(root['c64'], 'c64'), plus4: PaintSettingsFiles.sets(root['plus4'], 'plus4') }
  }

  /**
   * Writes the settings.
   *
   * @param settings - The settings.
   * @returns The file's text; an empty `plus4` is left out.
   */
  public static serialize(settings: PaintSettings): string {
    return `${JSON.stringify({ c64: settings.c64, ...(Object.keys(settings.plus4).length === 0 ? {} : { plus4: settings.plus4 }) }, null, 2)}\n`
  }

  /**
   * The settings with one set replaced.
   *
   * @param settings - The settings.
   * @param family - The machine.
   * @param name - The set's name.
   * @param colors - The colors.
   * @returns The new settings.
   */
  public static withSet(settings: PaintSettings, family: ColorFamily, name: string, colors: C64Colors): PaintSettings {
    return { ...settings, [family]: { ...settings[family], [name]: colors } }
  }

  private static sets(value: unknown, family: ColorFamily): Record<string, C64Colors> {
    if (typeof value !== 'object' || value === null) return {}
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).flatMap(([name, set]) => {
      const colors: C64Colors | null = PaintSettingsFiles.colors(set, LIMITS[family])
      return colors === null ? [] : [[name, colors] as [string, C64Colors]]
    }))
  }

  private static colors(value: unknown, limit: number): C64Colors | null {
    if (typeof value !== 'object' || value === null) return null
    const record: Record<string, unknown> = value as Record<string, unknown>
    const valid: boolean = KEYS.every((key: string) => typeof record[key] === 'number' && Number.isInteger(record[key]) && record[key] >= 0 && record[key] <= limit)
    return valid ? { background: Number(record['background']), d022: Number(record['d022']), d023: Number(record['d023']), d025: Number(record['d025']), d026: Number(record['d026']) } : null
  }

  private static json(text: string | null): unknown {
    try {
      return text === null ? null : JSON.parse(text)
    } catch {
      return null
    }
  }
}
