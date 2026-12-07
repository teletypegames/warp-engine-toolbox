/**
 * Slicing a sprite sheet into frames for Import Image…: cells of a size, after an offset, with a gap between them,
 * row by row from the left; empty cells left out. The frames become a one-layer true-color sprite to convert.
 *
 * @module
 */
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import type { RgbaImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { TrueColorSprite } from '@/domain/model/paint/sprite/sprite.model'

/** How a sheet is cut. */
export interface SheetLayout {
  /** The cell width, or 0 for the whole image as one frame. */
  readonly width: number
  /** The cell height, or 0 for the whole image as one frame. */
  readonly height: number
  /** Pixels left out on the left and at the top. */
  readonly offsetX: number
  /** Pixels left out at the top. */
  readonly offsetY: number
  /** Pixels between two cells, across and down. */
  readonly spacing: number
}

/** Slices sheets. */
export class SpriteSheets {
  /**
   * Cuts an image into frames.
   *
   * @param image - The sheet.
   * @param layout - The cell size, the offset and the spacing.
   * @returns The non-empty cells (all transparent cells left out), row by row; the whole image when the layout has no cell size.
   */
  public static slice(image: RgbaImage, layout: SheetLayout): RgbaImage[] {
    if (layout.width <= 0 || layout.height <= 0) return [image]
    const cells: RgbaImage[] = []
    for (let y: number = layout.offsetY; y + layout.height <= image.height; y += layout.height + layout.spacing) {
      for (let x: number = layout.offsetX; x + layout.width <= image.width; x += layout.width + layout.spacing) {
        const cell: RgbaImage = SpriteSheets.cut(image, x, y, layout)
        if (cell.pixels.some((value: number, at: number) => at % 4 === 3 && value > 0)) cells.push(cell)
      }
    }
    return cells
  }

  /**
   * Reads a cell size typed as `16x16`.
   *
   * @param text - The text.
   * @returns The layout of that cell size without offset and spacing; cell size 0 (the whole image) when the text is no size.
   */
  public static cell(text: string): SheetLayout {
    const match: RegExpExecArray | null = /^\s*(\d+)\s*[x×]\s*(\d+)\s*$/i.exec(text)
    const [width, height] = [Number(match?.[1] ?? 0), Number(match?.[2] ?? 0)]
    return { width, height, offsetX: 0, offsetY: 0, spacing: 0 }
  }

  /**
   * Adds the offsets and the gap typed as `x, y, gap` to a layout.
   *
   * @param layout - The layout with its cell size.
   * @param text - The text; a missing or unreadable number is 0.
   * @returns The layout.
   */
  public static offsets(layout: SheetLayout, text: string): SheetLayout {
    const [offsetX = 0, offsetY = 0, spacing = 0] = text.split(/[\s,]+/).filter((part: string) => part !== '').map((value: string) => Math.max(0, Number(value) || 0))
    return { ...layout, offsetX, offsetY, spacing }
  }

  /**
   * A one-layer true-color sprite of frames of the same size.
   *
   * @param frames - The frames.
   * @returns The sprite, every frame 100 ms.
   */
  public static sprite(frames: readonly RgbaImage[]): TrueColorSprite {
    const first: RgbaImage | undefined = frames[0]
    const [width, height] = [first?.width ?? 1, first?.height ?? 1]
    return {
      colorMode: 'rgb', width, height, pixelRatio: { width: 1, height: 1 }, grid: null, palette: { colors: [] }, layers: [Sprites.layer('Layer 1')],
      frames: frames.map(() => ({ duration: Sprites.FRAME_DURATION })),
      cels: [frames.map((image: RgbaImage) => ({ kind: 'image' as const, opacity: 255, image }))], tags: [], properties: {}
    }
  }

  private static cut(image: RgbaImage, left: number, top: number, layout: SheetLayout): RgbaImage {
    const pixels: Uint8Array = new Uint8Array(layout.width * layout.height * 4)
    for (let row = 0; row < layout.height; row++) {
      const from: number = ((top + row) * image.width + left) * 4
      pixels.set(image.pixels.subarray(from, from + layout.width * 4), row * layout.width * 4)
    }
    return { width: layout.width, height: layout.height, pixels }
  }
}
