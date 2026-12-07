/**
 * Building the edits of a sprite's structure — layers and frames added, removed, moved, renamed, timed — and the
 * pixel patch of a finished stroke. Each returns an edit to apply with
 * {@link domain/model/paint/sprite/sprite-edits.model!SpriteEdits}; nothing here changes the sprite.
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { CelPosition, Sprite, SpriteCel, SpriteLayer } from '@/domain/model/paint/sprite/sprite.model'
import type { BatchEdit, FrameEdit, FramePropertiesEdit, LayerEdit, LayerPropertiesEdit, PixelPatch } from '@/domain/model/paint/sprite/sprite-edit.model'

type Cel = SpriteCel<PixelImage> | null

/** Builds the edits of layers, frames and strokes. */
export class SpriteStructure {
  /**
   * A new empty layer.
   *
   * @param sprite - The sprite.
   * @param index - Where it goes, bottom first.
   * @param name - Its name.
   * @returns The edit.
   */
  public static addLayer(sprite: Sprite, index: number, name: string): LayerEdit {
    return { kind: 'layer', index, layer: Sprites.layer(name), cels: sprite.frames.map((): Cel => null), insert: true }
  }

  /**
   * A layer removed with its cels.
   *
   * @param sprite - The sprite.
   * @param index - The layer.
   * @returns The edit, or `null` for the last layer (a sprite keeps one).
   */
  public static removeLayer(sprite: Sprite, index: number): LayerEdit | null {
    const layer: SpriteLayer | undefined = sprite.layers[index]
    if (layer === undefined || sprite.layers.length < 2) return null
    return { kind: 'layer', index, layer: { ...layer }, cels: [...(sprite.cels[index] ?? [])], insert: false }
  }

  /**
   * A layer moved to another place.
   *
   * @param sprite - The sprite.
   * @param from - The layer.
   * @param to - Its new index.
   * @returns The edit, or `null` when it does not move.
   */
  public static moveLayer(sprite: Sprite, from: number, to: number): BatchEdit | null {
    const removed: LayerEdit | null = SpriteStructure.removeLayer(sprite, from)
    if (removed === null || from === to || to < 0 || to >= sprite.layers.length) return null
    return { kind: 'batch', edits: [removed, { ...removed, index: to, insert: true }] }
  }

  /**
   * A layer's properties changed.
   *
   * @param sprite - The sprite.
   * @param index - The layer.
   * @param changes - The new values.
   * @returns The edit, or `null` for an unknown layer.
   */
  public static layerProperties(sprite: Sprite, index: number, changes: Partial<SpriteLayer>): LayerPropertiesEdit | null {
    const layer: SpriteLayer | undefined = sprite.layers[index]
    return layer === undefined ? null : { kind: 'layerProperties', index, before: { ...layer }, after: { ...layer, ...changes } }
  }

  /**
   * A new frame, empty or a copy of another one.
   *
   * @param sprite - The sprite.
   * @param index - Where it goes.
   * @param copyOf - The frame whose cels are copied (links followed), or `null` for an empty frame.
   * @returns The edit.
   */
  public static addFrame(sprite: Sprite, index: number, copyOf: number | null): FrameEdit {
    const duration: number = copyOf === null ? Sprites.FRAME_DURATION : sprite.frames[copyOf]?.duration ?? Sprites.FRAME_DURATION
    const cels: Cel[] = sprite.layers.map((_layer: SpriteLayer, layer: number): Cel => {
      const source: Cel = copyOf === null ? null : Sprites.imageCel(sprite, layer, copyOf)
      return source?.kind === 'image' ? { kind: 'image', opacity: source.opacity, image: PixelImages.clone(source.image) } : null
    })
    return { kind: 'frame', index, frame: { duration }, cels, insert: true }
  }

  /**
   * A frame removed with its cels.
   *
   * @param sprite - The sprite.
   * @param index - The frame.
   * @returns The edit, or `null` for the last frame (a sprite keeps one).
   */
  public static removeFrame(sprite: Sprite, index: number): FrameEdit | null {
    const frame: { duration: number } | undefined = sprite.frames[index]
    if (frame === undefined || sprite.frames.length < 2) return null
    return { kind: 'frame', index, frame: { ...frame }, cels: sprite.cels.map((row: Cel[]) => row[index] ?? null), insert: false }
  }

  /**
   * A frame's duration changed.
   *
   * @param sprite - The sprite.
   * @param index - The frame.
   * @param duration - The new duration in milliseconds (at least 1).
   * @returns The edit, or `null` for an unknown frame.
   */
  public static frameDuration(sprite: Sprite, index: number, duration: number): FramePropertiesEdit | null {
    const frame: { duration: number } | undefined = sprite.frames[index]
    return frame === undefined ? null : { kind: 'frameProperties', index, before: { ...frame }, after: { duration: Math.max(1, Math.round(duration)) } }
  }

  /**
   * The patch of a finished stroke: the rectangle's bytes before and after.
   *
   * @param at - The layer and frame drawn on.
   * @param rect - The rectangle the stroke touched.
   * @param images - The cel image before the stroke (a copy) and after it.
   * @returns The patch.
   */
  public static patch(at: CelPosition, rect: PixelRect, images: { readonly before: PixelImage, readonly after: PixelImage }): PixelPatch {
    return { kind: 'pixels', layer: at.layer, frame: at.frame, rect, before: SpriteStructure.bytes(images.before, rect), after: SpriteStructure.bytes(images.after, rect) }
  }

  private static bytes(image: PixelImage, rect: PixelRect): Uint32Array {
    return PixelImages.copy(image, rect).pixels
  }
}
