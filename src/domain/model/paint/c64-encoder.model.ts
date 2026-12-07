/**
 * The C64 encoders of WarpEngine Paint: hires and multicolor sprites (64 bytes a frame), hires and multicolor
 * character sets, the hires bitmap (bitmap + screen) and the Koala multicolor bitmap (load address, bitmap, screen,
 * color RAM, background). A palette index is a hardware color plus one (index 0 is transparent); the colors every
 * sprite or cell shares come from the project (`we.paint.json`).
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { CellChecks } from '@/domain/model/paint/cell-check.model'
import { Composite } from '@/domain/model/paint/composite.model'
import { ExportSpecs } from '@/domain/model/paint/export-spec.model'
import { Tilemaps } from '@/domain/model/paint/tilemap.model'
import type { Tilemap } from '@/domain/model/paint/tilemap.model'
import type { CellRule, SharedSlot } from '@/domain/model/paint/cell-check.model'
import type { ExportSpec } from '@/domain/model/paint/export-spec.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/pixel-image.model'
import type { ColorFamily } from '@/domain/model/paint/paint-settings.model'
import type { Sprite } from '@/domain/model/paint/sprite.model'


const SLOT_LABELS: Readonly<Record<string, Readonly<Record<keyof C64Colors, string>>>> = {
  c64: { background: '$D021', d022: '$D022', d023: '$D023', d025: '$D025 · 01', d026: '$D026 · 11' },
  plus4: { background: '$FF15', d022: '$FF16', d023: '$FF17', d025: '', d026: '' }
}

const ENCODER_NEEDS: Readonly<Record<string, (keyof C64Colors)[]>> = { cell_attributes: ['background'], cell_dictionary: ['background'], cell_figure: [], screen_set: [] }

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

/** Encodes C64 graphics. */
export class C64Encoder {
  /**
   * The shared colors an export of a sprite needs.
   *
   * @param sprite - The sprite (its pixel ratio tells multicolor).
   * @param spec - The export.
   * @returns The keys of {@link C64Colors} to know; none for a hires sprite.
   */
  public static needs(sprite: Sprite, spec: ExportSpec): (keyof C64Colors)[] {
    if (spec.encoder === 'ted_attributes') return spec.layout.kind === 'ted_multicolor' ? ['background', 'd022'] : []
    const fixed: (keyof C64Colors)[] | undefined = ENCODER_NEEDS[spec.encoder ?? '']
    if (fixed !== undefined) return fixed
    if (spec.layout.kind === 'tiles') return sprite.pixelRatio.width === 2 ? ['background', 'd022', 'd023'] : ['background']
    return spec.bpp === 2 ? ['d025', 'd026'] : []
  }

  /**
   * The cell rule of an export, the shared colors as palette indexes: the preset's cells, or for a hardware sprite the
   * whole frame (hires: one color; multicolor: one own color besides $D025 and $D026).
   *
   * @param sprite - The sprite.
   * @param spec - The export.
   * @param cell - The preset's cell (size and color limit), or `null`.
   * @param colors - The project's shared colors, or `null` when unknown yet.
   * @returns The rule, or `null` for an export without a color limit.
   */
  public static cellRule(sprite: Sprite, spec: ExportSpec, cell: { readonly width: number, readonly height: number, readonly max: number } | null, colors: C64Colors | null): CellRule | null {
    if (cell === null) return C64Encoder.spriteRule(sprite, spec, colors)
    const keys: (keyof C64Colors)[] = C64Encoder.cellKeys(sprite, spec)
    const shared: number[] = colors === null ? [] : keys.map((key: keyof C64Colors) => colors[key] + 1)
    return { width: cell.width, height: cell.height, max: cell.max, shared, background: keys[0] === 'background' ? shared[0] ?? null : null }
  }

  /**
   * The palette entries an export shares with the project's other sprites or cells, labelled by register.
   *
   * @param sprite - The sprite.
   * @param spec - The export.
   * @param colors - The project's shared colors, or `null` when unknown yet.
   * @param family - The machine, for the registers' names.
   * @returns The shared entries; none for a hires sprite or before the colors are known.
   */
  public static slots(sprite: Sprite, spec: ExportSpec, colors: C64Colors | null, family: ColorFamily): SharedSlot[] {
    if (colors === null) return []
    return C64Encoder.needs(sprite, spec).map((key: keyof C64Colors) => ({ index: colors[key] + 1, label: C64Encoder.register(key, family) }))
  }

  /**
   * The register that holds a shared color.
   *
   * @param key - The shared color.
   * @param family - The profile's name.
   * @returns The register (`$D021`, `$FF15`, …), with a multicolor sprite's bit pair; the key itself for a profile
   * whose registers are not known.
   */
  public static register(key: keyof C64Colors, family: ColorFamily): string {
    return SLOT_LABELS[family]?.[key] ?? key
  }

  /**
   * Tells a hardware sprite export apart: rows of 1 bit (hires) or 2 bits (multicolor) a pixel, no encoder.
   *
   * @param spec - The export.
   * @returns `true` for a sprite.
   */
  public static isSprite(spec: ExportSpec): boolean {
    return spec.layout.kind === 'rows' && spec.encoder === null && (spec.bpp === 1 || spec.bpp === 2)
  }

  private static cellKeys(sprite: Sprite, spec: ExportSpec): (keyof C64Colors)[] {
    if (spec.layout.kind === 'ted_multicolor') return ['background', 'd022']
    if (spec.encoder === 'cell_attributes' && spec.layout.kind === 'koala') return ['background']
    return spec.layout.kind === 'tiles' && sprite.pixelRatio.width === 2 ? ['background', 'd022', 'd023'] : []
  }

  private static spriteRule(sprite: Sprite, spec: ExportSpec, colors: C64Colors | null): CellRule | null {
    if (!C64Encoder.isSprite(spec)) return null
    if (spec.bpp === 1) return { width: sprite.width, height: sprite.height, max: 2, shared: [], background: null }
    const shared: number[] = colors === null ? [] : [colors.d025 + 1, colors.d026 + 1]
    return { width: sprite.width, height: sprite.height, max: shared.length === 0 ? 4 : 3, shared, background: null }
  }

  /**
   * Encodes every frame as a sprite of 64 bytes (63 and a pad byte).
   *
   * @param sprite - The sprite (24×21 hires, 12×21 multicolor).
   * @param spec - The export (1 bpp hires, 2 bpp multicolor).
   * @param colors - The shared colors (multicolor).
   * @returns The bytes of every frame, in order.
   * @throws {@link domain/model/shared/message.model!DomainError} When a frame uses more own colors than the mode has.
   */
  public static sprites(sprite: Sprite, spec: ExportSpec, colors: C64Colors): Uint8Array[] {
    return sprite.frames.map((_frame: unknown, frame: number) => {
      const image: PixelImage = { width: sprite.width, height: sprite.height, pixels: Composite.values(sprite, frame) }
      const shared: number[] = spec.bpp === 2 ? [colors.d025 + 1, colors.d026 + 1] : []
      const own: number[] = [...CellChecks.colors(image.pixels, image.width, { x: 0, y: 0, width: image.width, height: image.height }, shared).keys()].filter((index: number) => index !== 0)
      if (own.length > 1) throw new DomainError(msg('Frame {0} uses {1} colors of its own; a sprite has one (the multicolor sprite also the two shared ones).', frame + 1, own.length))
      const value = (index: number): number => (index === 0 ? 0 : spec.bpp === 1 ? 1 : C64Encoder.pair(index, colors))
      return ExportSpecs.pack(image, { ...spec, padTo: 64 }, value)
    })
  }

  /**
   * Encodes the first frame as a character set, 8 bytes a character.
   *
   * @param sprite - The sprite (128×128 hires, 64×128 multicolor: 256 characters).
   * @param spec - The export (1 bpp hires; a 2:1 pixel ratio means multicolor).
   * @param colors - The shared colors.
   * @returns The bytes.
   * @throws {@link domain/model/shared/message.model!DomainError} When a character has too many colors.
   */
  public static charset(sprite: Sprite, spec: ExportSpec, colors: C64Colors): Uint8Array {
    const multicolor: boolean = sprite.pixelRatio.width === 2
    const shared: number[] = multicolor ? [colors.background + 1, colors.d022 + 1, colors.d023 + 1] : []
    const image: PixelImage = { width: sprite.width, height: sprite.height, pixels: Composite.values(sprite, 0) }
    C64Encoder.refuseCells(image, { width: multicolor ? 4 : 8, height: 8, max: multicolor ? 4 : 2, shared, background: null })
    const value = (index: number): number => {
      if (!multicolor) return index === 0 || index === colors.background + 1 ? 0 : 1
      return [0, colors.background + 1].includes(index) ? 0 : index === colors.d022 + 1 ? 1 : index === colors.d023 + 1 ? 2 : 3
    }
    return ExportSpecs.pack(image, { ...spec, bpp: multicolor ? 2 : 1, layout: { kind: 'tiles', width: multicolor ? 4 : 8, height: 8 } }, value)
  }

  /**
   * Encodes the first frame as a bitmap: hires (bitmap and screen) or Koala (load address, bitmap, screen, color RAM,
   * background).
   *
   * @param sprite - The sprite (320×200 hires, 160×200 multicolor).
   * @param spec - The export (`layout` `koala` or `c64_hires`, `loadAddress`).
   * @param colors - The shared colors (the background).
   * @returns The bytes.
   * @throws {@link domain/model/shared/message.model!DomainError} When a cell has too many colors.
   */
  public static bitmap(sprite: Sprite, spec: ExportSpec, colors: C64Colors): Uint8Array {
    const koala: boolean = spec.layout.kind === 'koala'
    const [cellWidth, columns, rows] = [koala ? 4 : 8, 40, 25]
    const pixels: Uint32Array = Composite.values(sprite, 0).map((index: number) => (index === 0 ? colors.background + 1 : index))
    const image: PixelImage = { width: sprite.width, height: sprite.height, pixels }
    const shared: number[] = koala ? [colors.background + 1] : []
    C64Encoder.refuseCells(image, { width: cellWidth, height: 8, max: koala ? 4 : 2, shared, background: null })
    const [bitmap, screen, color] = [new Uint8Array(8000), new Uint8Array(1000), new Uint8Array(1000)]
    for (let cell = 0; cell < columns * rows; cell++) {
      const rect: PixelRect = { x: (cell % columns) * cellWidth, y: Math.floor(cell / columns) * 8, width: cellWidth, height: 8 }
      const slots: number[] = [...CellChecks.colors(image.pixels, image.width, rect, shared).entries()].sort((a, b) => b[1] - a[1]).map(([index]) => index)
      C64Encoder.cell({ image, rect, slots, koala, background: colors.background + 1 }, { bitmap: bitmap.subarray(cell * 8, cell * 8 + 8), screen, color, at: cell })
    }
    const parts: Uint8Array[] = koala ? [C64Encoder.word(spec.loadAddress ?? 0x6000), bitmap, screen, color, Uint8Array.of(colors.background)] : [bitmap, screen]
    return Uint8Array.from(parts.flatMap((part: Uint8Array) => Array.from(part)))
  }

  /**
   * Encodes the first frame as a character background: a character set of its distinct 8×8 cells, the screen (a
   * character number a cell) and the color map (each cell's foreground color for color RAM); the background color is
   * the shared one.
   *
   * @param sprite - The sprite (320×200: 40×25 cells).
   * @param colors - The shared colors (the background).
   * @returns The character set, the screen and the color map.
   * @throws {@link domain/model/shared/message.model!DomainError} When a cell has more than one color besides the background, or there are more than 256 distinct cells.
   */
  public static charscreen(sprite: Sprite, colors: C64Colors): CharScreen {
    const background: number = colors.background + 1
    const pixels: Uint32Array = Composite.values(sprite, 0).map((index: number) => (index === 0 ? background : index))
    const image: PixelImage = { width: sprite.width, height: sprite.height, pixels }
    C64Encoder.refuseCells(image, { width: 8, height: 8, max: 2, shared: [background], background })
    const tilemap: Tilemap = Tilemaps.build(Uint32Array.from(pixels, (index: number) => (index === background ? 0 : 1)), image, 256)
    const chars: Uint8Array = Uint8Array.from(tilemap.tiles.flatMap((tile: Uint32Array) => Array.from({ length: 8 }, (_unused: unknown, row: number) => tile.subarray(row * 8, row * 8 + 8).reduce((byte: number, bit: number) => (byte << 1) | bit, 0))))
    const foreground: number[] = tilemap.map.map((_tile: number, cell: number) => {
      const own: number | undefined = [...CellChecks.colors(pixels, image.width, { x: (cell % tilemap.columns) * 8, y: Math.floor(cell / tilemap.columns) * 8, width: 8, height: 8 }, [background]).keys()][0]
      return Math.max(0, (own ?? background) - 1)
    })
    return { chars, screen: Uint8Array.from(tilemap.map), colors: Uint8Array.from(foreground) }
  }

  private static cell(input: CellInput, out: CellOutput): void {
    const hw = (index: number | undefined): number => Math.max(0, (index ?? input.background) - 1)
    const [first, second, third] = input.slots
    out.screen[out.at] = input.koala ? (hw(first) << 4) | hw(second) : (hw(first) << 4) | hw(second ?? input.background)
    if (input.koala) out.color[out.at] = hw(third)
    const pattern = (index: number): number => {
      const slot: number = input.slots.indexOf(index)
      if (!input.koala) return slot === 0 ? 1 : 0
      return slot < 0 ? 0 : slot + 1
    }
    for (let row = 0; row < 8; row++) {
      let byte = 0
      for (let x = 0; x < input.rect.width; x++) byte = (byte << (input.koala ? 2 : 1)) | pattern(input.image.pixels[(input.rect.y + row) * input.image.width + input.rect.x + x] ?? 0)
      out.bitmap[row] = byte
    }
  }

  private static pair(index: number, colors: C64Colors): number {
    if (index === colors.d025 + 1) return 1
    return index === colors.d026 + 1 ? 3 : 2
  }

  private static refuseCells(image: PixelImage, rule: CellRule): void {
    const [first] = CellChecks.over(image.pixels, image, rule)
    if (first !== undefined) throw new DomainError(msg('The cell at {0},{1} has more colors than the mode allows.', first.x, first.y))
  }

  private static word(value: number): Uint8Array {
    return Uint8Array.of(value & 0xff, value >> 8)
  }
}

/** A C64 character background. */
export interface CharScreen {
  /** The character set, 8 bytes a character. */
  readonly chars: Uint8Array
  /** The screen: a character number a cell, 40×25. */
  readonly screen: Uint8Array
  /** The color map: each cell's foreground color, for color RAM. */
  readonly colors: Uint8Array
}

/** One cell for the bitmap encoder. */
interface CellInput {
  readonly image: PixelImage
  readonly rect: PixelRect
  readonly slots: readonly number[]
  readonly koala: boolean
  readonly background: number
}

/** Where one cell's bytes go. */
interface CellOutput {
  readonly bitmap: Uint8Array
  readonly screen: Uint8Array
  readonly color: Uint8Array
  readonly at: number
}
