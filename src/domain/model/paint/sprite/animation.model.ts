/**
 * The animation of a WarpEngine Paint sprite: the frame order a tag plays in, the edits of the tags, linking a cel to
 * another frame's and unlinking it, and reversing a range of frames.
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { CelPosition, Sprite, SpriteCel, SpriteTag } from '@/domain/model/paint/sprite/sprite.model'
import type { BatchEdit, CelEdit, FramePropertiesEdit, TagEdit } from '@/domain/model/paint/sprite/sprite-edit.model'

type Cel = SpriteCel<PixelImage> | null

/** A range of frames, both ends included. */
export interface FrameRange {
  /** The first frame. */
  readonly from: number
  /** The last frame. */
  readonly to: number
}

/** Builds animation edits and play orders. */
export class Animation {
  /**
   * The frames one pass of a range plays, in order.
   *
   * @param range - The frames.
   * @param direction - The tag's direction (`forward` without a tag).
   * @returns The frame indexes; a ping-pong goes there and back without repeating the ends.
   */
  public static order(range: FrameRange, direction: SpriteTag['direction']): number[] {
    const forward: number[] = Array.from({ length: Math.max(0, range.to - range.from + 1) }, (_unused: unknown, step: number) => range.from + step)
    const back: number[] = [...forward].reverse()
    if (direction === 'reverse') return back
    if (direction === 'pingPong') return [...forward, ...back.slice(1, -1)]
    if (direction === 'pingPongReverse') return [...back, ...forward.slice(1, -1)]
    return forward
  }

  /**
   * The tags replaced by a new list.
   *
   * @param sprite - The sprite.
   * @param tags - The new tags.
   * @returns The edit.
   */
  public static tags(sprite: Sprite, tags: readonly SpriteTag[]): TagEdit {
    const clamp = (frame: number): number => Math.min(sprite.frames.length - 1, Math.max(0, Math.round(frame)))
    const after: SpriteTag[] = tags.map((tag: SpriteTag) => {
      const [from, to] = [clamp(Math.min(tag.from, tag.to)), clamp(Math.max(tag.from, tag.to))]
      return { ...tag, from, to, repeat: Math.max(0, Math.round(tag.repeat)) }
    })
    return { kind: 'tags', before: sprite.tags.map((tag: SpriteTag) => ({ ...tag })), after }
  }

  /**
   * A cel linked to the cel of another frame on its layer (it shows that cel; drawing on either changes both).
   *
   * @param sprite - The sprite.
   * @param at - The cel that becomes a link.
   * @param source - The frame it links to.
   * @returns The edit, or `null` when the source frame has no cel with pixels or is the same frame.
   */
  public static link(sprite: Sprite, at: CelPosition, source: number): CelEdit | null {
    const target: Cel = Sprites.cel(sprite, at.layer, source)
    if (source === at.frame || target?.kind !== 'image') return null
    return { kind: 'cel', layer: at.layer, frame: at.frame, before: Sprites.cel(sprite, at.layer, at.frame), after: { kind: 'linked', frame: source } }
  }

  /**
   * A linked cel made a copy of what it shows.
   *
   * @param sprite - The sprite.
   * @param at - The cel.
   * @returns The edit, or `null` when the cel is no link.
   */
  public static unlink(sprite: Sprite, at: CelPosition): CelEdit | null {
    const cel: Cel = Sprites.cel(sprite, at.layer, at.frame)
    const shown: Cel = Sprites.imageCel(sprite, at.layer, at.frame)
    if (cel?.kind !== 'linked' || shown?.kind !== 'image') return null
    return { kind: 'cel', layer: at.layer, frame: at.frame, before: cel, after: { kind: 'image', opacity: shown.opacity, image: PixelImages.clone(shown.image) } }
  }

  /**
   * The frames of a range in reverse order: their cels and durations swapped, links into the range following.
   *
   * @param sprite - The sprite.
   * @param range - The frames.
   * @returns The edit, or `null` for a range of fewer than two frames.
   */
  public static reverse(sprite: Sprite, range: FrameRange): BatchEdit | null {
    if (range.to - range.from < 1) return null
    const mirror = (frame: number): number => (frame >= range.from && frame <= range.to ? range.from + range.to - frame : frame)
    const cels: CelEdit[] = sprite.cels.flatMap((row: Cel[], layer: number) => Animation.frames(range).map((frame: number): CelEdit => {
      const moved: Cel = row[mirror(frame)] ?? null
      const after: Cel = moved?.kind === 'linked' ? { kind: 'linked', frame: mirror(moved.frame) } : moved
      return { kind: 'cel', layer, frame, before: row[frame] ?? null, after }
    }))
    const durations: FramePropertiesEdit[] = Animation.frames(range).map((frame: number): FramePropertiesEdit => ({
      kind: 'frameProperties', index: frame, before: { duration: sprite.frames[frame]?.duration ?? 100 }, after: { duration: sprite.frames[mirror(frame)]?.duration ?? 100 }
    }))
    return { kind: 'batch', edits: [...cels, ...durations] }
  }

  private static frames(range: FrameRange): number[] {
    return Animation.order(range, 'forward')
  }
}
