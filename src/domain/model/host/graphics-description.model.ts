/**
 * The graphics profile of a platform as the host describes it (`graphics` of `GET /build/platforms`): what WarpEngine
 * Paint offers on the platform — its palettes, the canvases a new sprite starts from and the export parameters.
 *
 * @module
 */
/** One palette of a profile. */
export interface GraphicsPaletteDescription {
  /** The palette's key. */
  readonly key: string
  /** The name a picker shows. */
  readonly label: string
  /** `true` for hardware colors the user cannot edit. */
  readonly fixed: boolean
  /** The colors as `rrggbb`, without the transparent entry (Paint puts it at index 0). */
  readonly colors: readonly string[]
}

/** The color limit of a preset's whole canvas. */
export interface GraphicsColorsDescription {
  /** The most colors on the canvas. */
  readonly max: number
  /** Whether a pixel may be transparent. */
  readonly transparent: boolean
  /** The hardware color slots in bit-pattern order (C64 multicolor sprites), or empty. */
  readonly slots: readonly string[]
}

/** The color limit of one cell of a preset (C64 bitmaps, multicolor character sets). */
export interface GraphicsCellDescription {
  /** The cell width in pixels. */
  readonly width: number
  /** The cell height in pixels. */
  readonly height: number
  /** The most colors in one cell. */
  readonly max: number
  /** How many of them every cell shares (a background color). */
  readonly global: number
}

/** A canvas a new sprite can start from. */
export interface GraphicsPresetDescription {
  /** The preset's key. */
  readonly key: string
  /** The name a picker shows. */
  readonly label: string
  /** The width in pixels. */
  readonly width: number
  /** The height in pixels. */
  readonly height: number
  /** The pixel ratio, `[width, height]`. */
  readonly pixelRatio: readonly [number, number]
  /** The color limit of the canvas, or `null` for the palette's. */
  readonly colors: GraphicsColorsDescription | null
  /** The per-cell limit, or `null` for none. */
  readonly cell: GraphicsCellDescription | null
  /** The key of the export it writes. */
  readonly export: string
}

/** The graphics profile of a platform. */
export interface GraphicsDescription {
  /** The profile's name (`tic80`, `c64`, `modern`). */
  readonly profile: string
  /** The animation data the exports add (`aseprite_json`, `godot_tres`, `love_lua`), or `null`. */
  readonly meta: string | null
  /** The palettes, the default first. */
  readonly palettes: readonly GraphicsPaletteDescription[]
  /** The canvases a new sprite can start from. */
  readonly presets: readonly GraphicsPresetDescription[]
  /** The largest free size besides the presets, or `null` for presets only. */
  readonly freeSize: {
    /** The widest a sprite may be. */
    readonly maxWidth: number
    /** The tallest a sprite may be. */
    readonly maxHeight: number
  } | null
  /** The encoder parameters of each export, by key (`bpp`, `order`, `layout`, `padTo`, `wrappers`, `dir`, …). */
  readonly exports: Readonly<Record<string, Readonly<Record<string, unknown>>>>
}
