/**
 * The project's WarpEngine Paint file, `we.paint.json` at the project root (committed with the project): under
 * `colors` the colors every sprite and cell shares, by the graphics profile's name (`c64`: the C64's hardware colors
 * 0–15; `plus4`: the Plus/4's TED attributes 0–127) and then in named sets (`default`, and others for games that change
 * them with raster tricks); under `exports` every sprite's export settings by its source path. The older
 * `.warpengine/paint.json` (the color sets at its root) is still read when there is no `we.paint.json`.
 *
 * @module
 */
import { PaintGuides } from '@/domain/model/paint/paint-guide.model'
import type { PaintGuide } from '@/domain/model/paint/paint-guide.model'
import { PaintExportEntries } from '@/domain/model/paint/paint-export-entry.model'
import type { GraphicsDescription, GraphicsPresetDescription } from '@/domain/model/host/graphics-description.model'
import type { C64Colors } from '@/domain/model/paint/c64-encoder.model'
import type { PaintExportEntry } from '@/domain/model/paint/paint-export-entry.model'
import type { SpriteProperty } from '@/domain/model/paint/sprite.model'

/** The key the shared colors of a profile are kept under: the graphics profile's name (`c64`, `plus4`, …). */
export type ColorFamily = string

/** The color sets of one profile, by name. */
export type ColorSets = Readonly<Record<string, C64Colors>>

/** The project's Paint settings. */
export interface PaintSettings {
  /** The color sets by profile name (`c64`, `plus4`: the `d022` and `d023` keys stand for $FF16 and $FF17). */
  readonly colors: Readonly<Record<ColorFamily, ColorSets>>
  /** The export settings by the source's path relative to the project folder (`/` separators). */
  readonly exports: Readonly<Record<string, PaintExportEntry>>
  /** The guides Paint draws over the canvas (`guides`); left out when there are none. */
  readonly guides?: readonly PaintGuide[]
}

const KEYS: readonly (keyof C64Colors)[] = ['background', 'd022', 'd023', 'd025', 'd026']

const BYTE = 255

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
  /** The settings of a project without a file. */
  public static readonly EMPTY: PaintSettings = { colors: {}, exports: {} }

  /**
   * The key a graphics profile's shared colors are kept under.
   *
   * @param profile - The profile.
   * @returns Its name (a platform such as `c16` that uses the `plus4` profile keeps them under `plus4`).
   */
  public static family(profile: GraphicsDescription): ColorFamily {
    return profile.profile
  }

  /**
   * Tells whether a graphics profile has colors every sprite or cell shares, from its presets.
   *
   * @param profile - The profile.
   * @returns `true` when a preset has a `shared_*` color slot or cells that share colors.
   */
  public static hasSharedColors(profile: GraphicsDescription): boolean {
    return profile.presets.some((preset: GraphicsPresetDescription) => (preset.colors?.slots ?? []).some((slot: string) => slot.startsWith('shared_')) || (preset.cell?.global ?? 0) > 0)
  }

  /**
   * The highest hardware color a shared color of a profile may be.
   *
   * @param profile - The profile.
   * @returns The size of its first palette less one (15 for 16 colors).
   */
  public static limit(profile: GraphicsDescription): number {
    return Math.max(0, (profile.palettes[0]?.colors.length ?? 1) - 1)
  }

  /**
   * A color set of a profile.
   *
   * @param settings - The settings.
   * @param profile - The profile.
   * @param set - The set's name.
   * @returns The set, or `undefined` when it is missing or a color is above the profile's {@link PaintSettingsFiles.limit}.
   */
  public static colorsOf(settings: PaintSettings, profile: GraphicsDescription, set: string): C64Colors | undefined {
    const colors: C64Colors | undefined = settings.colors[PaintSettingsFiles.family(profile)]?.[set]
    const limit: number = PaintSettingsFiles.limit(profile)
    return colors !== undefined && KEYS.every((key: keyof C64Colors) => colors[key] <= limit) ? colors : undefined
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
    const colors: Record<string, unknown> = 'colors' in root ? PaintSettingsFiles.object(root['colors']) : { c64: root['c64'], plus4: root['plus4'] }
    const families = Object.entries(colors).map(([family, sets]) => [family, PaintSettingsFiles.sets(sets)] as const).filter(([, sets]) => Object.keys(sets).length > 0)
    const guides: PaintGuide[] = PaintGuides.parse(root['guides'])
    return { colors: Object.fromEntries(families), exports: PaintSettingsFiles.exports(root['exports']), ...(guides.length === 0 ? {} : { guides }) }
  }

  /**
   * Writes the settings as `we.paint.json`.
   *
   * @param settings - The settings.
   * @returns The file's text: two-space indent, a trailing newline, `c64` first (always, even empty) and the other
   * profiles' sets when they have any, the exports sorted by source.
   */
  public static serialize(settings: PaintSettings): string {
    const others: string[] = Object.keys(settings.colors).filter((family: string) => family !== 'c64' && Object.keys(settings.colors[family] ?? {}).length > 0).sort()
    const colors: Record<string, ColorSets> = Object.fromEntries([['c64', settings.colors['c64'] ?? {}], ...others.map((family: string) => [family, settings.colors[family] ?? {}])] as [string, ColorSets][])
    const exports = Object.fromEntries(Object.keys(settings.exports).sort().map((key: string) => [key, settings.exports[key]]))
    const guides: Record<string, unknown> = (settings.guides ?? []).length === 0 ? {} : { guides: PaintGuides.serialize(settings.guides ?? []) }
    return `${JSON.stringify({ colors, exports, ...guides }, null, 2)}\n`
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
   * @param family - The profile's name ({@link PaintSettingsFiles.family}).
   * @param name - The set's name.
   * @param colors - The colors.
   * @returns The new settings.
   */
  public static withSet(settings: PaintSettings, family: ColorFamily, name: string, colors: C64Colors): PaintSettings {
    return { ...settings, colors: { ...settings.colors, [family]: { ...settings.colors[family], [name]: colors } } }
  }

  /**
   * The settings after a source file or a folder was renamed or moved: its entry, or the entries of every source
   * under the folder, move to the new key.
   *
   * @param settings - The settings.
   * @param from - The old key: a source, or a folder (relative to the project, `/` separators).
   * @param to - The new key.
   * @returns The new settings; the same object when no entry moved.
   */
  public static renamed(settings: PaintSettings, from: string, to: string): PaintSettings {
    const moved = (key: string): string => (key === from ? to : key.startsWith(`${from}/`) ? `${to}${key.slice(from.length)}` : key)
    if (!Object.keys(settings.exports).some((key: string) => moved(key) !== key)) return settings
    return { ...settings, exports: Object.fromEntries(Object.entries(settings.exports).map(([key, entry]) => [moved(key), entry])) }
  }

  /**
   * The settings after a source file or a folder was deleted: its entry, or the entries of every source under the
   * folder, removed.
   *
   * @param settings - The settings.
   * @param key - The deleted source or folder (relative to the project, `/` separators).
   * @returns The new settings; the same object when no entry was removed.
   */
  public static removed(settings: PaintSettings, key: string): PaintSettings {
    const kept = Object.entries(settings.exports).filter(([source]) => source !== key && !source.startsWith(`${key}/`))
    return kept.length === Object.keys(settings.exports).length ? settings : { ...settings, exports: Object.fromEntries(kept) }
  }

  private static sets(value: unknown): Record<string, C64Colors> {
    return Object.fromEntries(Object.entries(PaintSettingsFiles.object(value)).flatMap(([name, set]) => {
      const colors: C64Colors | null = PaintSettingsFiles.colors(set)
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

  private static colors(value: unknown): C64Colors | null {
    if (typeof value !== 'object' || value === null) return null
    const record: Record<string, unknown> = value as Record<string, unknown>
    const valid: boolean = KEYS.every((key: string) => typeof record[key] === 'number' && Number.isInteger(record[key]) && record[key] >= 0 && record[key] <= BYTE)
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
