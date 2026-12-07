/**
 * A sprite's export settings as `we.paint.json` keeps them under `exports`: the target path, the file form and, for a
 * PNG sheet, the frames per row, the padding and the extrusion; for a tile layout (a character set) how many tiles
 * it writes — the `warpengine.export.*` sprite properties without their prefix, keyed by the source's path relative
 * to the project folder.
 *
 * @module
 */
import { FilePath } from '@/domain/model/shared/path.model'
import type { SpriteProperty } from '@/domain/model/paint/sprite/sprite.model'

/** One sprite's export settings: `path`, `wrapper`, `columns`, `padding`, `extrude`, `count`, and any other key kept as it is. */
export type PaintExportEntry = Readonly<Record<string, string | number>>

/** The rules of the export settings. */
export class PaintExportEntries {
  /** The prefix of the export settings among the sprite properties. */
  public static readonly PREFIX: string = 'warpengine.export.'

  /**
   * The key of a source in `we.paint.json`.
   *
   * @param folder - The project folder.
   * @param path - The source's absolute path.
   * @returns The path relative to the project folder, with `/` separators.
   */
  public static key(folder: string, path: string): string {
    return FilePath.relative(folder, path).split('\\').join('/')
  }

  /**
   * The export settings among a sprite's properties.
   *
   * @param properties - The sprite's properties.
   * @returns The `warpengine.export.*` properties without the prefix (text and number values only).
   */
  public static of(properties: Readonly<Record<string, SpriteProperty>>): PaintExportEntry {
    return Object.fromEntries(Object.entries(properties).flatMap(([key, value]) => (key.startsWith(PaintExportEntries.PREFIX) && PaintExportEntries.simple(value) ? [[key.slice(PaintExportEntries.PREFIX.length), value]] : [])))
  }

  /**
   * The export settings as sprite properties.
   *
   * @param entry - The settings.
   * @returns The `warpengine.export.*` properties.
   */
  public static properties(entry: PaintExportEntry): Record<string, SpriteProperty> {
    return Object.fromEntries(Object.entries(entry).map(([key, value]) => [`${PaintExportEntries.PREFIX}${key}`, value]))
  }

  /**
   * A sprite's properties without the export settings.
   *
   * @param properties - The sprite's properties.
   * @returns Every property but the `warpengine.export.*` ones.
   */
  public static without(properties: Readonly<Record<string, SpriteProperty>>): Record<string, SpriteProperty> {
    return Object.fromEntries(Object.entries(properties).filter(([key]) => !key.startsWith(PaintExportEntries.PREFIX)))
  }

  /**
   * Reads one entry of `we.paint.json`.
   *
   * @param value - The JSON value.
   * @returns The text and number members; anything else reads as no entry.
   */
  public static parse(value: unknown): PaintExportEntry | null {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter((pair): pair is [string, string | number] => PaintExportEntries.simple(pair[1])))
  }

  /**
   * Tells whether two entries hold the same settings.
   *
   * @param a - One entry.
   * @param b - The other.
   * @returns `true` when they have the same keys and values.
   */
  public static same(a: PaintExportEntry, b: PaintExportEntry): boolean {
    const keys: string[] = Object.keys(a)
    return keys.length === Object.keys(b).length && keys.every((key: string) => a[key] === b[key])
  }

  private static simple(value: unknown): value is string | number {
    return typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))
  }
}
