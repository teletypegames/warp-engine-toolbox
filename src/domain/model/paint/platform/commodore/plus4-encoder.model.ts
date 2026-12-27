/**
 * The Plus/4 bitmap encoders of WarpEngine Paint: a hires (320×200, two colors an 8×8 cell) or multicolor (160×200, two
 * own colors a 4×8 cell besides $FF15 and $FF16) bitmap as the TED shows it — 8000 bitmap bytes, cell by cell, and
 * the two tables of the cells' colors: the screen (color codes) and the attributes (luminances). A palette index is a
 * TED attribute plus one: luminance in the high nibble, color in the low one.
 *
 * In hires mode a 1 bit takes the screen's high nibble as its color and the attribute's low three bits as its
 * luminance, a 0 bit the screen's low nibble and the attribute's bits 4–6; in multicolor mode the bit pair 01 is the
 * first of those, 10 the second, 00 is $FF15 and 11 $FF16 (as VICE's `ted-draw.c` draws them).
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { CellChecks } from '@/domain/model/paint/sprite/cell-check.model'
import { Composite } from '@/domain/model/paint/sprite/composite.model'
import type { C64Colors } from '@/domain/model/paint/format/shared-colors.model'
import type { ExportSpec } from '@/domain/model/paint/format/export-spec.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** A Plus/4 bitmap as the TED reads it. */
export interface TedBitmap {
  /** 8000 bytes, 8 a cell, the cells row by row. */
  readonly bitmap: Uint8Array
  /** 1000 bytes: the cells' color codes. */
  readonly screen: Uint8Array
  /** 1000 bytes: the cells' luminances. */
  readonly attributes: Uint8Array
}

/** One cell of a TED picture: its 8 bitmap bytes, its color codes (the screen) and its luminances (the attribute). */
export interface TedCell {
  /** The bitmap bytes, top row first. */
  readonly bitmap: readonly number[]
  /** The color codes: the first color's in the high nibble. */
  readonly screen: number
  /** The luminances: the first color's in the low three bits, the second's in bits 4–6. */
  readonly attribute: number
}

/** Encodes Plus/4 bitmaps. */
export class Plus4Encoder {
  /**
   * Encodes the first frame as a TED bitmap.
   *
   * @param sprite - The sprite (320×200 hires, 160×200 multicolor).
   * @param spec - The export (layout `ted_hires` or `ted_multicolor`).
   * @param colors - The shared colors ($FF15 as `background`, $FF16 as `d022`; multicolor only), TED attributes.
   * @returns The bitmap and its two color tables.
   * @throws {@link domain/model/shared/message.model!DomainError} When a cell has more colors than the mode allows.
   */
  public static bitmap(sprite: Sprite, spec: ExportSpec, colors: C64Colors): TedBitmap {
    const multicolor: boolean = spec.layout.kind === 'ted_multicolor'
    const out: TedBitmap = { bitmap: new Uint8Array(8000), screen: new Uint8Array(1000), attributes: new Uint8Array(1000) }
    Plus4Encoder.cells(sprite, multicolor, colors).slice(0, 1000).forEach((cell: TedCell, at: number) => {
      out.bitmap.set(cell.bitmap, at * 8)
      out.screen[at] = cell.screen
      out.attributes[at] = cell.attribute
    })
    return out
  }

  /**
   * Encodes the first frame cell by cell, row by row. A cell's own colors take their slots by how many pixels use them.
   *
   * @param sprite - The sprite (whole 8×8 cells, or 4×8 in multicolor).
   * @param multicolor - `true` for multicolor cells.
   * @param colors - The shared colors ($FF15 as `background`, $FF16 as `d022`; multicolor only), TED attributes.
   * @returns The cells.
   * @throws {@link domain/model/shared/message.model!DomainError} When the canvas is not whole cells or a cell has more colors than the mode allows.
   */
  public static cells(sprite: Sprite, multicolor: boolean, colors: C64Colors): TedCell[] {
    const cellWidth: number = multicolor ? 4 : 8
    if (sprite.width % cellWidth !== 0 || sprite.height % 8 !== 0) throw new DomainError(msg('The canvas is not a whole number of {0}×8 cells.', cellWidth))
    const image: PixelImage = { width: sprite.width, height: sprite.height, pixels: Composite.values(sprite, 0) }
    const shared: number[] = multicolor ? [colors.background + 1, colors.d022 + 1] : []
    const columns: number = sprite.width / cellWidth
    return Array.from({ length: columns * (sprite.height / 8) }, (_unused: unknown, cell: number) => {
      const rect: PixelRect = { x: (cell % columns) * cellWidth, y: Math.floor(cell / columns) * 8, width: cellWidth, height: 8 }
      const own: number[] = [...CellChecks.colors(image.pixels, image.width, rect, shared).entries()].sort((a, b) => b[1] - a[1]).map(([index]) => index)
      if (own.length > 2) throw new DomainError(msg('The cell at {0},{1} has more colors than the mode allows.', rect.x, rect.y))
      return Plus4Encoder.cell(image, rect, { own, shared, multicolor })
    })
  }

  private static cell(image: PixelImage, rect: PixelRect, look: CellLook): TedCell {
    const attribute = (index: number | undefined): number => Math.max(0, (index ?? 1) - 1)
    const [first, second] = look.multicolor ? [look.own[0], look.own[1]] : [look.own[1] ?? look.own[0], look.own[0]]
    const [one, zero] = [attribute(first), attribute(second ?? first)]
    const bits = (index: number): number => {
      if (!look.multicolor) return index === first && first !== second ? 1 : 0
      if (index === look.shared[1]) return 3
      return index === first ? 1 : index === second ? 2 : 0
    }
    const bitmap: number[] = Array.from({ length: 8 }, (_unused: unknown, row: number) => {
      let byte = 0
      for (let x = 0; x < rect.width; x++) byte = (byte << (look.multicolor ? 2 : 1)) | bits(image.pixels[(rect.y + row) * image.width + rect.x + x] ?? 0)
      return byte
    })
    return { bitmap, screen: ((one & 0x0f) << 4) | (zero & 0x0f), attribute: (zero & 0x70) | ((one >> 4) & 0x07) }
  }
}

/** A cell's colors. */
interface CellLook {
  readonly own: readonly number[]
  readonly shared: readonly number[]
  readonly multicolor: boolean
}
