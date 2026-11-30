/**
 * The sprite sheet of a modern-engine export: every frame composited into one indexed image, left to right in a
 * number of columns, and the rectangle of each frame for the engine's animation data.
 *
 * @module
 */
import { Composite } from './composite.model'
import type { IndexedImage, PixelRect } from './indexed-image.model'
import type { Sprite } from './sprite.model'

/** A sheet and where its frames are. */
export interface SpriteSheet {
  /** The sheet's indexes. */
  readonly image: IndexedImage
  /** Each frame's rectangle on the sheet, in frame order. */
  readonly frames: readonly PixelRect[]
}

/** Lays out sheets. */
export class Sheets {
  /**
   * Lays the frames out left to right, `columns` to a row.
   *
   * @param sprite - The sprite.
   * @param columns - Frames per row (0 or less: all in one row).
   * @returns The sheet.
   */
  public static of(sprite: Sprite, columns: number): SpriteSheet {
    const count: number = sprite.frames.length
    const across: number = columns > 0 ? Math.min(columns, count) : count
    const down: number = Math.ceil(count / across)
    const image: IndexedImage = { width: sprite.width * across, height: sprite.height * down, pixels: new Uint8Array(sprite.width * across * sprite.height * down) }
    const frames: PixelRect[] = sprite.frames.map((_frame: unknown, frame: number) => {
      const rect: PixelRect = { x: (frame % across) * sprite.width, y: Math.floor(frame / across) * sprite.height, width: sprite.width, height: sprite.height }
      const pixels: Uint8Array = Composite.indexes(sprite, frame)
      for (let row = 0; row < sprite.height; row++) image.pixels.set(pixels.subarray(row * sprite.width, (row + 1) * sprite.width), (rect.y + row) * image.width + rect.x)
      return rect
    })
    return { image, frames }
  }
}
