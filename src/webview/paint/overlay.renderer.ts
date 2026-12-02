/**
 * What the Paint canvas draws over the sprite: the floating pixels being moved, the preview of a shape or selection
 * in progress, and the outline of the selection.
 *
 * @module
 */
import { PaintGuides } from '../../domain/model/paint/paint-guide.model'
import { CellChecks } from '../../domain/model/paint/cell-check.model'
import { Composite } from '../../domain/model/paint/composite.model'
import { PixelValues } from '../../domain/model/paint/pixel-value.model'
import { Selections } from '../../domain/model/paint/selection.model'
import type { PixelPoint } from '../../domain/model/paint/pixel-tools.model'
import type { PixelMask } from '../../domain/model/paint/selection.model'
import type { Sprite } from '../../domain/model/paint/sprite.model'
import { cssColor } from './dom'
import type { EditorState } from './editor.state'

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
    context.strokeStyle = 'rgba(255, 40, 40, 0.9)'
    context.lineWidth = 2
    for (const cell of CellChecks.over(Composite.values(sprite, state.frame), sprite, rule)) {
      context.strokeRect((cell.x - place.origin.x) * place.scale.x + 1, (cell.y - place.origin.y) * place.scale.y + 1, cell.width * place.scale.x - 2, cell.height * place.scale.y - 2)
    }
    context.lineWidth = 1
  }

  /**
   * Draws the project's guides of the sprite's size: lines in amber across the canvas, frames dashed.
   *
   * @param context - The canvas's context.
   * @param state - The editor state (the sprite and the guides).
   * @param place - The scale and the origin.
   */
  public static guides(context: CanvasRenderingContext2D, state: EditorState, place: OverlayPlace): void {
    const sprite: Sprite | null = state.sprite
    if (sprite === null) return
    const [left, top] = [-place.origin.x * place.scale.x, -place.origin.y * place.scale.y]
    const [width, height] = [sprite.width * place.scale.x, sprite.height * place.scale.y]
    context.strokeStyle = 'rgba(255, 176, 0, 0.9)'
    context.beginPath()
    for (const guide of PaintGuides.on(state.guides, sprite.width, sprite.height)) {
      if (guide.kind === 'area') continue
      const positions: number[] = guide.kind === 'at' ? [guide.at] : Array.from({ length: Math.floor(((guide.axis === 'x' ? sprite.width : sprite.height) - 1) / guide.step) }, (_unused: unknown, at: number) => (at + 1) * guide.step)
      for (const at of positions) OverlayRenderer.guideLine(context, guide.axis, guide.axis === 'x' ? left + at * place.scale.x : top + at * place.scale.y, { left, top, width, height })
    }
    context.stroke()
    OverlayRenderer.areas(context, state, place)
  }

  private static guideLine(context: CanvasRenderingContext2D, axis: 'x' | 'y', at: number, box: { readonly left: number, readonly top: number, readonly width: number, readonly height: number }): void {
    const line: number = Math.round(at) + 0.5
    if (axis === 'x') {
      context.moveTo(line, box.top)
      context.lineTo(line, box.top + box.height)
    } else {
      context.moveTo(box.left, line)
      context.lineTo(box.left + box.width, line)
    }
  }

  private static areas(context: CanvasRenderingContext2D, state: EditorState, place: OverlayPlace): void {
    const sprite: Sprite | null = state.sprite
    if (sprite === null) return
    context.setLineDash([6, 4])
    for (const guide of PaintGuides.on(state.guides, sprite.width, sprite.height)) {
      if (guide.kind === 'area') context.strokeRect(Math.round((guide.x - place.origin.x) * place.scale.x) + 0.5, Math.round((guide.y - place.origin.y) * place.scale.y) + 0.5, guide.width * place.scale.x, guide.height * place.scale.y)
    }
    context.setLineDash([])
  }

  /**
   * Draws the selection's outline: a dashed line where a selected pixel meets an unselected one.
   *
   * @param context - The canvas's context.
   * @param mask - The selection, or `null`.
   * @param place - The scale and the origin.
   */
  public static selection(context: CanvasRenderingContext2D, mask: PixelMask | null, place: OverlayPlace): void {
    if (mask === null) return
    context.beginPath()
    mask.bits.forEach((bit: number, offset: number) => {
      if (bit === 1) OverlayRenderer.edges(context, mask, { x: offset % mask.width, y: Math.floor(offset / mask.width) }, place)
    })
    context.setLineDash([4, 4])
    context.strokeStyle = '#ffffff'
    context.stroke()
    context.lineDashOffset = 4
    context.strokeStyle = '#000000'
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
