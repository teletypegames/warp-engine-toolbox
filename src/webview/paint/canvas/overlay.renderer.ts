/**
 * What the Paint canvas draws over the sprite: the floating pixels being moved, the preview of a shape or selection
 * in progress, and the outline of the selection.
 *
 * @module
 */
import { PaintGuides } from '@/domain/model/paint/format/paint-guide.model'
import type { PaintGuide } from '@/domain/model/paint/format/paint-guide.model'
import { CellChecks } from '@/domain/model/paint/sprite/cell-check.model'
import { Composite } from '@/domain/model/paint/sprite/composite.model'
import { PixelValues } from '@/domain/model/paint/sprite/pixel-value.model'
import { Selections } from '@/domain/model/paint/editor/selection.model'
import type { PixelPoint } from '@/domain/model/paint/editor/pixel-tools.model'
import type { PixelMask } from '@/domain/model/paint/editor/selection.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import { cssColor } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'


/** Where the overlays go on the canvas. */
export interface OverlayPlace {
  /** Screen pixels per sprite pixel, across and down. */
  readonly scale: PixelPoint
  /** The sprite pixel the canvas's top-left shows (negative in tiled mode). */
  readonly origin: PixelPoint
}

/** Draws the overlays. */
export class OverlayRenderer {
  /**
   * Draws the floating pixels into the sprite-sized frame before it is scaled.
   *
   * @param context - The frame's context, one pixel per sprite pixel.
   * @param state - The editor state.
   * @param sprite - The sprite.
   */
  public static floating(context: CanvasRenderingContext2D, state: EditorState, sprite: Sprite): void {
    const floating = state.floating
    if (floating === null) return
    const { image, x, y } = floating.pixels
    image.pixels.forEach((index: number, offset: number) => {
      if (index === 0) return
      context.fillStyle = cssColor(PixelValues.color(sprite, index))
      context.fillRect(x + (offset % image.width), y + Math.floor(offset / image.width), 1, 1)
    })
  }

  /**
   * Draws the preview of a shape or selection in progress in the primary color.
   *
   * @param context - The canvas's context.
   * @param state - The editor state.
   * @param place - The scale and the origin.
   */
  public static preview(context: CanvasRenderingContext2D, state: EditorState, place: OverlayPlace): void {
    const sprite: Sprite | null = state.sprite
    if (sprite === null || state.preview.length === 0) return
    context.globalAlpha = 0.7
    context.fillStyle = cssColor({ ...PixelValues.color(sprite, state.primary), alpha: 255 })
    for (const point of state.preview) context.fillRect((point.x - place.origin.x) * place.scale.x, (point.y - place.origin.y) * place.scale.y, place.scale.x, place.scale.y)
    context.globalAlpha = 1
  }

  /**
   * Frames in red the cells with more colors than the export allows.
   *
   * @param context - The canvas's context.
   * @param state - The editor state.
   * @param place - The scale and the origin.
   */
  public static cells(context: CanvasRenderingContext2D, state: EditorState, place: OverlayPlace): void {
    const [sprite, rule] = [state.sprite, state.cellRule]
    if (sprite === null || rule === null) return
    context.strokeStyle = state.prefs.cellWarningColor
    context.lineWidth = 2
    for (const cell of CellChecks.over(Composite.values(sprite, state.frame), sprite, rule)) {
      context.strokeRect((cell.x - place.origin.x) * place.scale.x + 1, (cell.y - place.origin.y) * place.scale.y + 1, cell.width * place.scale.x - 2, cell.height * place.scale.y - 2)
    }
    context.lineWidth = 1
  }

  /**
   * Draws the project's guides of the sprite's size, each in its own color (amber by default): lines across the
   * canvas and segments solid, frames dashed.
   *
   * @param context - The canvas's context.
   * @param state - The editor state (the sprite and the guides).
   * @param place - The scale and the origin.
   */
  public static guides(context: CanvasRenderingContext2D, state: EditorState, place: OverlayPlace): void {
    const sprite: Sprite | null = state.sprite
    if (sprite === null) return
    for (const guide of PaintGuides.on(state.guides, sprite.width, sprite.height)) {
      context.strokeStyle = guide.color ?? state.prefs.guideColor
      context.setLineDash(guide.kind === 'area' ? [6, 4] : [])
      context.beginPath()
      for (const [from, to] of OverlayRenderer.segments(guide, sprite)) {
        context.moveTo(OverlayRenderer.at(from.x, place.origin.x, place.scale.x), OverlayRenderer.at(from.y, place.origin.y, place.scale.y))
        context.lineTo(OverlayRenderer.at(to.x, place.origin.x, place.scale.x), OverlayRenderer.at(to.y, place.origin.y, place.scale.y))
      }
      context.stroke()
    }
    context.setLineDash([])
  }

  private static segments(guide: PaintGuide, sprite: Sprite): (readonly [PixelPoint, PixelPoint])[] {
    const across = (axis: 'x' | 'y', at: number): readonly [PixelPoint, PixelPoint] => (axis === 'x' ? [{ x: at, y: 0 }, { x: at, y: sprite.height }] : [{ x: 0, y: at }, { x: sprite.width, y: at }])
    if (guide.kind === 'at') return [across(guide.axis, guide.at)]
    if (guide.kind === 'line') return [[{ x: guide.x1, y: guide.y1 }, { x: guide.x2, y: guide.y2 }]]
    if (guide.kind === 'every') {
      const count: number = Math.floor(((guide.axis === 'x' ? sprite.width : sprite.height) - 1) / guide.step)
      return Array.from({ length: count }, (_unused: unknown, index: number) => across(guide.axis, (index + 1) * guide.step))
    }
    const [left, top, right, bottom] = [guide.x, guide.y, guide.x + guide.width, guide.y + guide.height]
    return [[{ x: left, y: top }, { x: right, y: top }], [{ x: right, y: top }, { x: right, y: bottom }], [{ x: right, y: bottom }, { x: left, y: bottom }], [{ x: left, y: bottom }, { x: left, y: top }]]
  }

  private static at(pixel: number, origin: number, scale: number): number {
    return Math.round((pixel - origin) * scale) + 0.5
  }

  /**
   * Draws the selection's outline: a dashed line where a selected pixel meets an unselected one.
   *
   * @param context - The canvas's context.
   * @param mask - The selection, or `null`.
   * @param place - The scale and the origin.
   * @param colors - The two colors of the dashes.
   */
  public static selection(context: CanvasRenderingContext2D, mask: PixelMask | null, place: OverlayPlace, colors: readonly [string, string]): void {
    if (mask === null) return
    context.beginPath()
    mask.bits.forEach((bit: number, offset: number) => {
      if (bit === 1) OverlayRenderer.edges(context, mask, { x: offset % mask.width, y: Math.floor(offset / mask.width) }, place)
    })
    context.setLineDash([4, 4])
    context.strokeStyle = colors[0]
    context.stroke()
    context.lineDashOffset = 4
    context.strokeStyle = colors[1]
    context.stroke()
    context.setLineDash([])
    context.lineDashOffset = 0
  }

  private static edges(context: CanvasRenderingContext2D, mask: PixelMask, at: PixelPoint, place: OverlayPlace): void {
    const [left, top] = [(at.x - place.origin.x) * place.scale.x + 0.5, (at.y - place.origin.y) * place.scale.y + 0.5]
    const [right, bottom] = [left + place.scale.x, top + place.scale.y]
    const open = (dx: number, dy: number): boolean => !Selections.has(mask, at.x + dx, at.y + dy) || at.x + dx < 0 || at.y + dy < 0 || at.x + dx >= mask.width || at.y + dy >= mask.height
    const line = (x1: number, y1: number, x2: number, y2: number): void => { context.moveTo(x1, y1); context.lineTo(x2, y2) }
    if (open(0, -1)) line(left, top, right, top)
    if (open(0, 1)) line(left, bottom, right, bottom)
    if (open(-1, 0)) line(left, top, left, bottom)
    if (open(1, 0)) line(right, top, right, bottom)
  }
}
