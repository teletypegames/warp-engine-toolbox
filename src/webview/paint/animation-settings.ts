/**
 * The animation settings of the Paint webview: the onion skin, the selected tag and the loop section, and which
 * frames the preview plays.
 *
 * @module
 */
import { Animation } from '../../domain/model/paint/animation.model'
import type { FrameRange } from '../../domain/model/paint/animation.model'
import type { Sprite, SpriteTag } from '../../domain/model/paint/sprite.model'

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
}

/** Reads the animation settings. */
export class AnimationSettingsRules {
  /**
   * The settings a new editor starts with.
   *
   * @returns The settings.
   */
  public static defaults(): AnimationSettings {
    return { onionBefore: 0, onionAfter: 0, onionOpacity: 0.35, tag: null, loop: null }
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
