/**
 * The sprite sheet of a modern-engine export: every frame composited into one image, left to right in a number of
 * columns, with an optional gap between the frames (padding) and their edge pixels repeated around them (extrude, so
 * a scaled or filtered texture does not bleed), and the rectangle of each frame for the engine's animation data.
 *
 * @module
 */
import { Composite } from '@/domain/model/paint/sprite/composite.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite, SpriteLayer } from '@/domain/model/paint/sprite/sprite.model'

/** A sheet and where its frames are. */
export interface SpriteSheet {
  /** The sheet's pixel values. */
  readonly image: PixelImage
  /** Each frame's rectangle on the sheet, in frame order (the frame itself, without the extruded edge). */
  readonly frames: readonly PixelRect[]
}

/** How the frames are laid out. */
export interface SheetLayoutOptions {
  /** Frames per row (0 or less: all in one row). */
  readonly columns: number
  /** Transparent pixels around and between the frames. */
  readonly padding: number
  /** How many times the edge pixels of every frame are repeated around it. */
  readonly extrude: number
}

/** One sheet of a split export: its file and the sprite showing only its layer. */
export interface SheetPart {
  /** The PNG's path. */
  readonly png: string
  /** The sprite with only this layer visible. */
  readonly sprite: Sprite
}

/** Lays out sheets. */
export class Sheets {
  /**
   * The sheets of a split export: one per visible, non-reference layer, bottom first; the lowest is written at the
   * PNG's path, every other beside it as `<name>_<layer>.png`, the layer's name in lower case with every run of other
   * characters than letters and digits made one `_`.
   *
   * @param sprite - The sprite.
   * @param png - The PNG's path.
   * @returns The sheets; one (the PNG's path, the sprite as it is) when there is no visible layer.
   */
  public static split(sprite: Sprite, png: string): SheetPart[] {
    const shown: number[] = sprite.layers.flatMap((layer: SpriteLayer, index: number) => (layer.visible && !layer.reference ? [index] : []))
    if (shown.length === 0) return [{ png, sprite }]
    return shown.map((index: number, at: number) => ({
      png: at === 0 ? png : png.replace(/(\.png)?$/i, `_${Sheets.slug(sprite.layers[index]?.name ?? String(index))}.png`),
      sprite: { ...sprite, layers: sprite.layers.map((layer: SpriteLayer, other: number) => ({ ...layer, visible: other === index })) }
    }))
  }

  private static slug(name: string): string {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'layer'
  }

  /**
   * Lays the frames out left to right, `columns` to a row.
   *
   * @param sprite - The sprite.
   * @param options - The columns, the padding and the extrude (both 0: the frames side by side).
   * @returns The sheet.
   */
  public static of(sprite: Sprite, options: SheetLayoutOptions): SpriteSheet {
    const count: number = sprite.frames.length
    const across: number = options.columns > 0 ? Math.min(options.columns, count) : count
    const down: number = Math.ceil(count / across)
    const [cellWidth, cellHeight, gap, edge] = [sprite.width + options.extrude * 2, sprite.height + options.extrude * 2, Math.max(0, options.padding), Math.max(0, options.extrude)]
    const width: number = gap + across * (cellWidth + gap)
    const height: number = gap + down * (cellHeight + gap)
    const image: PixelImage = { width, height, pixels: new Uint32Array(width * height) }
    const frames: PixelRect[] = sprite.frames.map((_frame: unknown, frame: number) => {
      const rect: PixelRect = { x: gap + (frame % across) * (cellWidth + gap) + edge, y: gap + Math.floor(frame / across) * (cellHeight + gap) + edge, width: sprite.width, height: sprite.height }
      Sheets.place(image, Composite.values(sprite, frame), rect, edge)
      return rect
    })
    return { image, frames }
  }

  private static place(image: PixelImage, pixels: Uint32Array, rect: PixelRect, edge: number): void {
    for (let y = -edge; y < rect.height + edge; y++) {
      const source: number = Math.min(rect.height - 1, Math.max(0, y)) * rect.width
      for (let x = -edge; x < rect.width + edge; x++) image.pixels[(rect.y + y) * image.width + rect.x + x] = pixels[source + Math.min(rect.width - 1, Math.max(0, x))] ?? 0
    }
  }
}
