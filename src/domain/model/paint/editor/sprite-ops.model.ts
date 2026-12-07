/**
 * Edits over a whole sprite: Autocrop and Crop to Selection (a resize of every cel), New Sprite from Selection, and
 * Replace Color in the selection, the cel, or every layer and frame.
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { PixelTools } from '@/domain/model/paint/editor/pixel-tools.model'
import { Selections } from '@/domain/model/paint/editor/selection.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import { SpriteStructure } from '@/domain/model/paint/editor/sprite-structure.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PixelMask } from '@/domain/model/paint/editor/selection.model'
import type { CelPosition, Sprite, SpriteCel } from '@/domain/model/paint/sprite/sprite.model'
import type { BatchEdit, PixelPatch, ResizeEdit } from '@/domain/model/paint/sprite/sprite-edit.model'

type Cel = SpriteCel<PixelImage> | null

/** Where Replace Color works. */
export interface ReplaceScope {
  /** The cel it works on, unless `everywhere`. */
  readonly at: CelPosition
  /** The selection it is limited to, or `null` for the whole cel. */
  readonly mask: PixelMask | null
  /** `true` for every cel of every layer and frame (the selection ignored). */
  readonly everywhere: boolean
}

/** Builds the edits over a whole sprite. */
export class SpriteOps {
  /**
   * The smallest rectangle around every non-transparent pixel of every cel.
   *
   * @param sprite - The sprite.
   * @returns The rectangle, or `null` when the sprite is empty.
   */
  public static contentBounds(sprite: Sprite): PixelRect | null {
    let bounds: PixelRect | null = null
    for (const image of SpriteOps.images(sprite)) {
      image.pixels.forEach((index: number, at: number) => {
        if (index !== 0) bounds = PixelTools.union(bounds, { x: at % image.width, y: Math.floor(at / image.width), width: 1, height: 1 })
      })
    }
    return bounds
  }

  /**
   * Crops every cel to a rectangle: the canvas becomes its size.
   *
   * @param sprite - The sprite.
   * @param rect - The rectangle that stays.
   * @returns The edit.
   */
  public static crop(sprite: Sprite, rect: PixelRect): ResizeEdit {
    const cels: Cel[][] = sprite.cels.map((row: Cel[]) => row.map((cel: Cel): Cel => (cel?.kind === 'image' ? { ...cel, image: PixelImages.copy(cel.image, rect) } : cel)))
    return { kind: 'resize', before: { width: sprite.width, height: sprite.height, cels: sprite.cels.map((row: Cel[]) => [...row]) }, after: { width: rect.width, height: rect.height, cels } }
  }

  /**
   * The canvas resized: every cel cut or widened around an anchor (0: left or top, 0.5: middle, 1: right or bottom).
   *
   * @param sprite - The sprite.
   * @param size - The new width and height.
   * @param anchor - Where the old canvas stays.
   * @returns The edit.
   */
  public static resize(sprite: Sprite, size: { readonly width: number, readonly height: number }, anchor: { readonly x: number, readonly y: number }): ResizeEdit {
    const rect: PixelRect = { x: Math.round((sprite.width - size.width) * anchor.x), y: Math.round((sprite.height - size.height) * anchor.y), width: size.width, height: size.height }
    return SpriteOps.crop(sprite, rect)
  }

  /**
   * A new sprite of a rectangle of one frame: every layer's cel cut to it, the palette, pixel ratio and properties
   * kept.
   *
   * @param sprite - The sprite.
   * @param rect - The rectangle.
   * @param frame - The frame.
   * @returns The new sprite, one frame.
   */
  public static extract(sprite: Sprite, rect: PixelRect, frame: number): Sprite {
    const cels: Cel[][] = sprite.layers.map((_layer: unknown, layer: number): Cel[] => {
      const cel: Cel = Sprites.imageCel(sprite, layer, frame)
      return [cel === null ? null : { kind: 'image', opacity: cel.opacity, image: PixelImages.copy(cel.image, rect) }]
    })
    return {
      ...sprite, width: rect.width, height: rect.height, layers: sprite.layers.map((layer) => ({ ...layer })),
      frames: [{ duration: sprite.frames[frame]?.duration ?? Sprites.FRAME_DURATION }], cels, tags: [], properties: { ...sprite.properties }
    }
  }

  /**
   * Replaces one index with another.
   *
   * @param sprite - The sprite.
   * @param colors - The index replaced and the index painted.
   * @param colors.from - The index replaced.
   * @param colors.to - The index painted.
   * @param scope - The cel and the selection, or everywhere.
   * @returns One edit for every cel that changed, or `null` when none did.
   */
  public static replaceColor(sprite: Sprite, colors: { readonly from: number, readonly to: number }, scope: ReplaceScope): BatchEdit | null {
    const targets: CelPosition[] = scope.everywhere ? SpriteOps.imagePositions(sprite) : [scope.at]
    const edits: PixelPatch[] = targets.flatMap((at: CelPosition) => {
      const image: PixelImage | undefined = Sprites.imageCel(sprite, at.layer, at.frame)?.image
      return image === undefined ? [] : SpriteOps.replaceIn(image, at, { ...colors, mask: scope.everywhere ? null : scope.mask })
    })
    return edits.length === 0 ? null : { kind: 'batch', edits }
  }

  private static replaceIn(image: PixelImage, at: CelPosition, job: { readonly from: number, readonly to: number, readonly mask: PixelMask | null }): PixelPatch[] {
    const after: PixelImage = PixelImages.clone(image)
    let rect: PixelRect | null = null
    for (let offset = 0; offset < after.pixels.length; offset++) {
      const [x, y] = [offset % image.width, Math.floor(offset / image.width)]
      if (after.pixels[offset] !== job.from || job.from === job.to || !Selections.has(job.mask, x, y)) continue
      after.pixels[offset] = job.to
      rect = PixelTools.union(rect, { x, y, width: 1, height: 1 })
    }
    return rect === null ? [] : [SpriteStructure.patch(at, rect, { before: image, after })]
  }

  private static imagePositions(sprite: Sprite): CelPosition[] {
    return sprite.cels.flatMap((row: Cel[], layer: number) => row.flatMap((cel: Cel, frame: number) => (cel?.kind === 'image' ? [{ layer, frame }] : [])))
  }

  private static images(sprite: Sprite): PixelImage[] {
    return sprite.cels.flatMap((row: Cel[]) => row.flatMap((cel: Cel) => (cel?.kind === 'image' ? [cel.image] : [])))
  }
}
