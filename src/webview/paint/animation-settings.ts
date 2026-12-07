/**
 * The animation settings of the Paint webview: the onion skin, the selected tag and the loop section, which frames
 * the preview plays, and whether the editor shows the animation layout.
 *
 * @module
 */
import { Animation } from '@/domain/model/paint/sprite/animation.model'
import type { FrameRange } from '@/domain/model/paint/sprite/animation.model'
import type { Sprite, SpriteTag } from '@/domain/model/paint/sprite/sprite.model'

/** The onion skin, the tag and the loop section. */
export interface AnimationSettings {
  /** How many earlier frames the onion skin shows, 0–3. */
  onionBefore: number
  /** How many later frames the onion skin shows, 0–3. */
  onionAfter: number
  /** The onion skin's opacity, 0–1. */
  onionOpacity: number
  /** The selected tag, or `null`. */
  tag: number | null
  /** The loop section the preview plays, or `null`. */
  loop: FrameRange | null
  /** The animation layout: the timeline at the bottom; off, a still picture's layout with the Layers panel in the side bar. */
  timeline: boolean
}

/** Reads the animation settings. */
export class AnimationSettingsRules {
  /**
   * The settings a new editor starts with.
   *
   * @returns The settings.
   */
  public static defaults(): AnimationSettings {
    return { onionBefore: 0, onionAfter: 0, onionOpacity: 0.35, tag: null, loop: null, timeline: false }
  }

  /**
   * Whether a sprite opens in the animation layout: when it has more than one frame or a tag.
   *
   * @param sprite - The sprite, or `null`.
   * @returns `true` for an animation.
   */
  public static animated(sprite: Sprite | null): boolean {
    return sprite !== null && (sprite.frames.length > 1 || sprite.tags.length > 0)
  }

  /**
   * The frames the preview plays: the loop section, else the selected tag in its direction, else every frame.
   *
   * @param settings - The settings.
   * @param sprite - The sprite.
   * @returns The frame indexes of one pass.
   */
  public static playOrder(settings: AnimationSettings, sprite: Sprite): number[] {
    const tag: SpriteTag | undefined = settings.tag === null ? undefined : sprite.tags[settings.tag]
    if (settings.loop !== null) return Animation.order(settings.loop, 'forward')
    if (tag !== undefined) return Animation.order(tag, tag.direction)
    return Animation.order({ from: 0, to: sprite.frames.length - 1 }, 'forward')
  }

  /**
   * The frames the arrow keys step through: the selected tag's, else every frame.
   *
   * @param settings - The settings.
   * @param sprite - The sprite.
   * @returns The range.
   */
  public static stepRange(settings: AnimationSettings, sprite: Sprite): FrameRange {
    const tag: SpriteTag | undefined = settings.tag === null ? undefined : sprite.tags[settings.tag]
    return tag ?? { from: 0, to: sprite.frames.length - 1 }
  }
}
