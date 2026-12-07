/**
 * What every tool of the Paint webview answers: a press, a move and a release of the pointer.
 *
 * @module
 */
import type { PixelPoint } from '@/domain/model/paint/editor/pixel-tools.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** A pointer press on the canvas. */
export interface ToolPress {
  /** The sprite pixel under the pointer. */
  readonly point: PixelPoint
  /** `true` for the right button: it paints the secondary color. */
  readonly secondary: boolean
  /** Alt held: the eyedropper; with a selection tool, take from the selection. */
  readonly alt: boolean
  /** Shift held: the fill replaces the index everywhere; with a selection tool, add to the selection. */
  readonly shift: boolean
}

/** A tool on the pointer. */
export interface Tool {
  /**
   * The pointer was pressed on an editable layer.
   *
   * @param press - Where, which button and which keys.
   * @param sprite - The sprite.
   */
  down(press: ToolPress, sprite: Sprite): void
  /**
   * The pointer moved with a button down.
   *
   * @param point - The pixel under the pointer.
   */
  move(point: PixelPoint): void
  /** The pointer was released. */
  up(): void
}
