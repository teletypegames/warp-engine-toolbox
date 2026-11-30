/**
 * The palette of a WarpEngine Paint sprite: RGBA entries, entry 0 always transparent, the hardware colors from 1.
 *
 * @module
 */
/** One palette entry. */
export interface PaletteColor {
  /** Red, 0–255. */
  readonly red: number
  /** Green, 0–255. */
  readonly green: number
  /** Blue, 0–255. */
  readonly blue: number
  /** Alpha, 0 (transparent) – 255 (opaque). */
  readonly alpha: number
}

/** The entries of a palette; index 0 is the transparent one. */
export interface Palette {
  /** The entries, at most 256. */
  readonly colors: readonly PaletteColor[]
}

/** The rules on a {@link Palette}. */
export class Palettes {
  /** The index of the transparent entry in every Paint sprite. */
  public static readonly TRANSPARENT: number = 0
  /** The most entries an indexed image can address. */
  public static readonly MAX_COLORS: number = 256
  /** The transparent entry. */
  public static readonly CLEAR: PaletteColor = { red: 0, green: 0, blue: 0, alpha: 0 }

  /**
   * Builds a palette from hex colors (`rrggbb`), the transparent entry put before them.
   *
   * @param hexes - The colors, as the host's graphics profile lists them.
   * @returns The palette: the transparent entry at 0, the colors from 1.
   */
  public static fromHex(hexes: readonly string[]): Palette {
    return { colors: [Palettes.CLEAR, ...hexes.map((hex: string) => Palettes.parseHex(hex))] }
  }

  /**
   * Reads a hex color.
   *
   * @param hex - `rrggbb` or `rrggbbaa`, with or without `#`.
   * @returns The color; an unreadable channel reads as 0, a missing alpha as opaque.
   */
  public static parseHex(hex: string): PaletteColor {
    const digits: string = hex.replace(/^#/, '')
    const channel: (at: number, fallback: number) => number = (at: number, fallback: number): number => {
      const value: number = Number.parseInt(digits.slice(at, at + 2), 16)
      return Number.isNaN(value) ? fallback : value
    }
    return { red: channel(0, 0), green: channel(2, 0), blue: channel(4, 0), alpha: channel(6, 255) }
  }

  /**
   * Writes a color as hex.
   *
   * @param color - The color.
   * @returns `rrggbb`, or `rrggbbaa` when the color is not opaque.
   */
  public static hex(color: PaletteColor): string {
    const channels: number[] = color.alpha === 255 ? [color.red, color.green, color.blue] : [color.red, color.green, color.blue, color.alpha]
    return channels.map((value: number) => value.toString(16).padStart(2, '0')).join('')
  }

  /**
   * Reads an entry.
   *
   * @param palette - The palette.
   * @param index - The index.
   * @returns The entry, or the transparent one for an index past the end.
   */
  public static color(palette: Palette, index: number): PaletteColor {
    return palette.colors[index] ?? Palettes.CLEAR
  }

  /**
   * Replaces one entry.
   *
   * @param palette - The palette.
   * @param index - The index; one past the end appends.
   * @param color - The new entry.
   * @returns A new palette.
   */
  public static with(palette: Palette, index: number, color: PaletteColor): Palette {
    const colors: PaletteColor[] = [...palette.colors]
    colors[index] = color
    return { colors }
  }
}
