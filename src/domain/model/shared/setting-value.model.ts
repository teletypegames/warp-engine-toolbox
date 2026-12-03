/**
 * Turns a raw setting value, as the user wrote it, into a checked one: a number in range, a boolean, one of a list of
 * choices, a text or a color; anything else falls back to the toolbox's default.
 *
 * @module
 */

/** A color as red, green and blue, each 0–255. */
export type Rgb = readonly [number, number, number]

const HEX_COLOR = /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i

/** The checks of raw setting values. */
export class SettingValues {
  /**
   * A number within limits.
   *
   * @param raw - The value as read.
   * @param fallback - The default.
   * @param range - The smallest and, when given, the largest value taken.
   * @returns The value when it is a finite number within the limits; otherwise the default.
   */
  public static number(raw: unknown, fallback: number, range: { readonly min: number, readonly max?: number }): number {
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < range.min) return fallback
    return range.max !== undefined && raw > range.max ? fallback : raw
  }

  /**
   * A switch.
   *
   * @param raw - The value as read.
   * @param fallback - The default.
   * @returns The value when it is a boolean; otherwise the default.
   */
  public static boolean(raw: unknown, fallback: boolean): boolean {
    return typeof raw === 'boolean' ? raw : fallback
  }

  /**
   * One of a list of choices.
   *
   * @param raw - The value as read.
   * @param choices - The values taken.
   * @param fallback - The default, one of the choices.
   * @returns The value when it is one of the choices; otherwise the default.
   */
  public static choice<T extends string>(raw: unknown, choices: readonly T[], fallback: T): T {
    return choices.find((choice: T) => choice === raw) ?? fallback
  }

  /**
   * A text, trimmed.
   *
   * @param raw - The value as read.
   * @param fallback - The default.
   * @returns The trimmed text when it is a string; otherwise the default.
   */
  public static text(raw: unknown, fallback: string): string {
    return typeof raw === 'string' ? raw.trim() : fallback
  }

  /**
   * A CSS color written `#rrggbb` or `#rrggbbaa`.
   *
   * @param raw - The value as read.
   * @param fallback - The default.
   * @returns The color in lower case when it is one; otherwise the default.
   */
  public static color(raw: unknown, fallback: string): string {
    return typeof raw === 'string' && HEX_COLOR.test(raw.trim()) ? raw.trim().toLowerCase() : fallback
  }

  /**
   * A color written `#rrggbb` (an alpha part is ignored) as its channels.
   *
   * @param raw - The value as read.
   * @param fallback - The default.
   * @returns The red, green and blue channels; the default when it is not a color.
   */
  public static rgb(raw: unknown, fallback: Rgb): Rgb {
    const color: string = SettingValues.color(raw, '')
    if (color === '') return fallback
    return [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)]
  }
}
