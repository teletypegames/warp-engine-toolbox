/**
 * The shared colors of a graphics profile, kept in a project's `we.paint.json` per profile and set: the registers
 * every picture of the game shares (the C64's $D021–$D023 and $D025–$D026, the Plus/4's $FF15–$FF17). The settings
 * store them and the encoders read them, so they live below both.
 *
 * @module
 */

/** The key the shared colors of a profile are kept under: the graphics profile's name (`c64`, `plus4`, …). */
export type ColorFamily = string

/** The shared C64 colors, hardware numbers 0–15. */
export interface C64Colors {
  /** The background ($D021), the transparent pixels' color in bitmaps and charsets. */
  readonly background: number
  /** Multicolor character color 1 ($D022). */
  readonly d022: number
  /** Multicolor character color 2 ($D023). */
  readonly d023: number
  /** Sprite multicolor 1 ($D025, bit pair 01). */
  readonly d025: number
  /** Sprite multicolor 2 ($D026, bit pair 11). */
  readonly d026: number
}
