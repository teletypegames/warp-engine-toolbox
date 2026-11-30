/**
 * The project's WarpEngine Paint settings, `.warpengine/paint.json` (committed with the project): the C64 colors every
 * sprite and cell shares, in named sets (`default`, and others for games that change them with raster tricks).
 *
 * @module
 */
import type { C64Colors } from './c64-encoder.model'

/** The project's Paint settings. */
export interface PaintSettings {
  /** The C64 color sets by name. */
  readonly c64: Readonly<Record<string, C64Colors>>
}

const KEYS: readonly (keyof C64Colors)[] = ['background', 'd022', 'd023', 'd025', 'd026']

/** Reads and writes the settings file. */
export class PaintSettingsFiles {
  /** The settings file, relative to the project folder. */
  public static readonly PATH: string = '.warpengine/paint.json'
  /** The sprite property naming its C64 color set. */
  public static readonly SET_PROPERTY: string = 'warpengine.c64.colors'
  /** The set a sprite uses when it names none. */
  public static readonly DEFAULT_SET: string = 'default'

  /**
   * Reads the settings.
   *
   * @param text - The file's text, or `null` when there is no file.
   * @returns The settings; a missing file, unreadable JSON or a set with a missing or invalid color reads as no set.
   */
  public static parse(text: string | null): PaintSettings {
    const json: unknown = PaintSettingsFiles.json(text)
    const sets: unknown = typeof json === 'object' && json !== null ? (json as Record<string, unknown>)['c64'] : null
    const entries: [string, C64Colors][] = typeof sets === 'object' && sets !== null
      ? Object.entries(sets as Record<string, unknown>).flatMap(([name, value]) => {
        const colors: C64Colors | null = PaintSettingsFiles.colors(value)
        return colors === null ? [] : [[name, colors] as [string, C64Colors]]
      })
      : []
    return { c64: Object.fromEntries(entries) }
  }

  /**
   * Writes the settings.
   *
   * @param settings - The settings.
   * @returns The file's text.
   */
  public static serialize(settings: PaintSettings): string {
    return `${JSON.stringify({ c64: settings.c64 }, null, 2)}\n`
  }

  /**
   * The settings with one set replaced.
   *
   * @param settings - The settings.
   * @param name - The set's name.
   * @param colors - The colors.
   * @returns The new settings.
   */
  public static withSet(settings: PaintSettings, name: string, colors: C64Colors): PaintSettings {
    return { c64: { ...settings.c64, [name]: colors } }
  }

  private static colors(value: unknown): C64Colors | null {
    if (typeof value !== 'object' || value === null) return null
    const record: Record<string, unknown> = value as Record<string, unknown>
    const valid: boolean = KEYS.every((key: string) => typeof record[key] === 'number' && Number.isInteger(record[key]) && record[key] >= 0 && record[key] <= 15)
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
