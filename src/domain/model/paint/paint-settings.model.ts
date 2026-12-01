/**
 * The project's WarpEngine Paint file, `we.paint.json` at the project root (committed with the project): under
 * `colors` the colors every sprite and cell shares, in named sets (`default`, and others for games that change them
 * with raster tricks) — the C64's hardware colors (0–15) under `c64`, the Plus/4's TED attributes (0–127, luminance
 * and color) under `plus4`; under `exports` every sprite's export settings by its source path. The older
 * `.warpengine/paint.json` (the color sets at its root) is still read when there is no `we.paint.json`.
 *
 * @module
 */
import { PaintExportEntries } from './paint-export-entry.model'
import type { C64Colors } from './c64-encoder.model'
import type { PaintExportEntry } from './paint-export-entry.model'
import type { SpriteProperty } from './sprite.model'

/** The machines whose shared colors the settings keep. */
export type ColorFamily = 'c64' | 'plus4'

/** The project's Paint settings. */
export interface PaintSettings {
  /** The C64 color sets by name. */
  readonly c64: Readonly<Record<string, C64Colors>>
  /** The Plus/4 color sets by name (the `d022` and `d023` keys stand for $FF16 and $FF17). */
  readonly plus4: Readonly<Record<string, C64Colors>>
  /** The export settings by the source's path relative to the project folder (`/` separators). */
  readonly exports: Readonly<Record<string, PaintExportEntry>>
}

const KEYS: readonly (keyof C64Colors)[] = ['background', 'd022', 'd023', 'd025', 'd026']

const LIMITS: Readonly<Record<ColorFamily, number>> = { c64: 15, plus4: 127 }

/** Reads and writes the settings file. */
export class PaintSettingsFiles {
  /** The settings file, relative to the project folder. */
  public static readonly PATH: string = 'we.paint.json'
  /** The older settings file, read when there is no {@link PaintSettingsFiles.PATH}; never written. */
  public static readonly LEGACY_PATH: string = '.warpengine/paint.json'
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
   * Tells whether a graphics profile has colors every sprite or cell shares.
   *
   * @param profile - The profile's name (`c64`, `plus4`, …).
   * @returns `true` for the C64 and the Plus/4.
   */
  public static hasSharedColors(profile: string): boolean {
    return profile === 'c64' || profile === 'plus4'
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
   * @param text - The text of `we.paint.json`, or of the older `.warpengine/paint.json` (its color sets at the root),
   * or `null` when there is no file.
   * @returns The settings; a missing file, unreadable JSON, a set with a missing or invalid color or an entry that is
   * not an object reads as nothing.
   */
  public static parse(text: string | null): PaintSettings {
    const root: Record<string, unknown> = PaintSettingsFiles.object(PaintSettingsFiles.json(text))
    const colors: Record<string, unknown> = 'colors' in root ? PaintSettingsFiles.object(root['colors']) : root
    return { c64: PaintSettingsFiles.sets(colors['c64'], 'c64'), plus4: PaintSettingsFiles.sets(colors['plus4'], 'plus4'), exports: PaintSettingsFiles.exports(root['exports']) }
  }

  /**
   * Writes the settings as `we.paint.json`.
   *
   * @param settings - The settings.
   * @returns The file's text: two-space indent, a trailing newline, the exports sorted by source; an empty `plus4` is
   * left out.
   */
  public static serialize(settings: PaintSettings): string {
    const colors = { c64: settings.c64, ...(Object.keys(settings.plus4).length === 0 ? {} : { plus4: settings.plus4 }) }
    const exports = Object.fromEntries(Object.keys(settings.exports).sort().map((key: string) => [key, settings.exports[key]]))
    return `${JSON.stringify({ colors, exports }, null, 2)}\n`
  }

  /**
   * The settings with one sprite's export settings replaced.
   *
   * @param settings - The settings.
   * @param source - The source's key ({@link domain/model/paint/paint-export-entry.model!PaintExportEntries.key}).
   * @param entry - The export settings; an empty entry removes the source.
   * @returns The new settings.
   */
  public static withExport(settings: PaintSettings, source: string, entry: PaintExportEntry): PaintSettings {
    const others: Record<string, PaintExportEntry> = Object.fromEntries(Object.entries(settings.exports).filter(([key]) => key !== source))
    return { ...settings, exports: Object.keys(entry).length === 0 ? others : { ...others, [source]: entry } }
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

  private static exports(value: unknown): Record<string, PaintExportEntry> {
    return Object.fromEntries(Object.entries(PaintSettingsFiles.object(value)).flatMap(([source, entry]) => {
      const parsed: PaintExportEntry | null = PaintExportEntries.parse(entry)
      return parsed === null ? [] : [[source, parsed] as [string, PaintExportEntry]]
    }))
  }

  private static object(value: unknown): Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {}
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
