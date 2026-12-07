/**
 * Edits that reshape a whole sprite: Sprite Size (every cel resized by the nearest pixel), Remove Background (the
 * background color flooded away from the edges) and Trim (the canvas cut to the content).
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { PixelTools } from '@/domain/model/paint/editor/pixel-tools.model'
import { PixelValues } from '@/domain/model/paint/sprite/pixel-value.model'
import { SpriteOps } from '@/domain/model/paint/editor/sprite-ops.model'
import { SpriteStructure } from '@/domain/model/paint/editor/sprite-structure.model'
import { Transforms } from '@/domain/model/paint/editor/transform.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { CelPosition, Sprite, SpriteCel } from '@/domain/model/paint/sprite/sprite.model'
import type { BatchEdit, PixelPatch, ResizeEdit } from '@/domain/model/paint/sprite/sprite-edit.model'

type Cel = SpriteCel<PixelImage> | null

/** A width and a height in pixels. */
export interface SpriteSize {
  /** The width. */
  readonly width: number
  /** The height. */
  readonly height: number
}

/** Builds the reshaping edits. */
export class SpriteReshape {
  /** The color distance Remove Background takes when none is given: the largest difference of one channel. */
  public static readonly TOLERANCE: number = 32

  /**
   * Sprite Size: every cel of every layer and frame resized by the nearest pixel, the canvas with it.
   *
   * @param sprite - The sprite.
   * @param size - The new size.
   * @returns The edit.
   */
  public static scale(sprite: Sprite, size: SpriteSize): ResizeEdit {
    const cels: Cel[][] = sprite.cels.map((row: readonly Cel[]) => row.map((cel: Cel): Cel => (cel?.kind === 'image' ? { ...cel, image: Transforms.resize(cel.image, size.width, size.height) } : cel)))
    return { kind: 'resize', before: { width: sprite.width, height: sprite.height, cels: sprite.cels.map((row: readonly Cel[]) => [...row]) }, after: { ...size, cels } }
  }

  /**
   * Trim: the canvas cut to the smallest rectangle around every non-transparent pixel of every cel.
   *
   * @param sprite - The sprite.
   * @returns The edit, or `null` when the sprite is empty or already that size.
   */
  public static trim(sprite: Sprite): ResizeEdit | null {
    const rect: PixelRect | null = SpriteOps.contentBounds(sprite)
    if (rect === null || (rect.width === sprite.width && rect.height === sprite.height)) return null
    return SpriteOps.crop(sprite, rect)
  }

  /**
   * Remove Background: in every cel, the pixels joined to the edge through pixels of about the background color
   * become transparent; the same color inside the figure stays. The background color is each cel's top-left pixel.
   *
   * @param sprite - The sprite.
   * @param tolerance - The largest difference of one channel (0–255) still counted as the background color.
   * @returns One edit for every cel that changed, or `null` when none did.
   */
  public static removeBackground(sprite: Sprite, tolerance: number = SpriteReshape.TOLERANCE): BatchEdit | null {
    const edits: PixelPatch[] = sprite.cels.flatMap((row: readonly Cel[], layer: number) => row.flatMap((cel: Cel, frame: number) => (
      cel?.kind === 'image' ? SpriteReshape.clearIn(sprite, cel.image, { layer, frame }, tolerance) : []
    )))
    return edits.length === 0 ? null : { kind: 'batch', edits }
  }

  private static clearIn(sprite: Sprite, image: PixelImage, at: CelPosition, tolerance: number): PixelPatch[] {
    const background: number = PixelImages.get(image, 0, 0)
    if (background === 0) return []
    const near: (value: number) => boolean = SpriteReshape.near(sprite, PixelValues.color(sprite, background), tolerance)
    const after: PixelImage = PixelImages.clone(image)
    const rect: PixelRect | null = SpriteReshape.flood(after, near)
    return rect === null ? [] : [SpriteStructure.patch(at, rect, { before: image, after })]
  }

  private static near(sprite: Sprite, color: PaletteColor, tolerance: number): (value: number) => boolean {
    return (value: number): boolean => {
      if (value === 0) return false
      const other: PaletteColor = PixelValues.color(sprite, value)
      return Math.max(Math.abs(other.red - color.red), Math.abs(other.green - color.green), Math.abs(other.blue - color.blue)) <= tolerance
    }
  }

  private static flood(image: PixelImage, near: (value: number) => boolean): PixelRect | null {
    const { width, height } = image
    const queue: number[] = SpriteReshape.edge(width, height)
    const seen: Uint8Array = new Uint8Array(width * height)
    queue.forEach((at: number) => { seen[at] = 1 })
    let rect: PixelRect | null = null
    for (const at of queue) {
      if (!near(image.pixels[at] ?? 0)) continue
      image.pixels[at] = 0
      rect = PixelTools.union(rect, { x: at % width, y: Math.floor(at / width), width: 1, height: 1 })
      for (const next of SpriteReshape.neighbours(at, width, height)) {
        if (seen[next] === 1) continue
        seen[next] = 1
        queue.push(next)
      }
    }
    return rect
  }

  private static edge(width: number, height: number): number[] {
    const cells: number[] = []
    for (let x = 0; x < width; x++) cells.push(x, (height - 1) * width + x)
    for (let y = 0; y < height; y++) cells.push(y * width, y * width + width - 1)
    return cells
  }

  private static neighbours(at: number, width: number, height: number): number[] {
    const [x, y] = [at % width, Math.floor(at / width)]
    return [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, y > 0 ? at - width : -1, y < height - 1 ? at + width : -1].filter((cell: number) => cell >= 0)
  }
}
