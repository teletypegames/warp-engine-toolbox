/**
 * The shape tools of the Paint webview, previewed while they are drawn and put down through the brush, the ink and
 * the stroke repeat: line, rectangle and ellipse by a drag; the curve by a drag for its ends and one for each control
 * point; the polygon by clicks (a click on the first corner closes it); the filled contour by a freehand drag.
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { Inks } from '@/domain/model/paint/editor/ink.model'
import { PixelTools } from '@/domain/model/paint/editor/pixel-tools.model'
import { ShapeTools } from '@/domain/model/paint/editor/shape-tools.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import { SpriteStructure } from '@/domain/model/paint/editor/sprite-structure.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Ink } from '@/domain/model/paint/editor/ink.model'
import type { PixelPoint } from '@/domain/model/paint/editor/pixel-tools.model'
import type { CelPosition, Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { EditorState } from '@/webview/paint/editor.state'
import type { Tool, ToolPress } from '@/webview/paint/tools/tool'
import { ToolSettings } from '@/webview/paint/tools/tool-options'

/** Draws shapes. */
export class ShapeTool implements Tool {
  private points: PixelPoint[]
  private press: ToolPress | null
  private sprite: Sprite | null

  /**
   * Creates the tool.
   *
   * @param state - The editor state.
   * @param redraw - Draws the canvas again with the preview.
   */
  public constructor(private readonly state: EditorState, private readonly redraw: () => void) {
    ;[this.points, this.press, this.sprite] = [[], null, null]
  }

  /**
   * Starts a shape, or adds the next point of a curve or a polygon.
   *
   * @param press - Where, which button and which keys.
   * @param sprite - The sprite drawn on.
   */
  public down(press: ToolPress, sprite: Sprite): void {
    this.press = press
    this.sprite = sprite
    if (this.closesPolygon(press.point)) {
      this.finish()
      return
    }
    const multi: boolean = (this.state.tool === 'curve' || this.state.tool === 'polygon') && this.points.length > 0
    this.points = multi ? [...this.points, press.point] : [press.point, press.point]
    this.show()
  }

  /**
   * Follows the pointer: the end of a drag, the control point of a curve, the freehand contour.
   *
   * @param point - The pixel under the pointer.
   */
  public move(point: PixelPoint): void {
    if (this.points.length === 0) return
    if (this.state.tool === 'contour') this.points.push(point)
    else this.points[this.points.length - 1] = point
    this.show()
  }

  /** Puts the shape down, unless a curve or a polygon waits for more points. */
  public up(): void {
    const waiting: boolean = (this.state.tool === 'curve' && this.points.length < 4) || this.state.tool === 'polygon'
    if (!waiting) this.finish()
  }

  /** Forgets a shape in progress (another tool was chosen, Escape). */
  public cancel(): void {
    this.points = []
    this.state.preview = []
    this.redraw()
  }

  private shape(): PixelPoint[] {
    const [a, b] = [this.points[0], this.points[this.points.length - 1]]
    if (a === undefined || b === undefined) return []
    const [from, to] = this.state.options.snap ? ToolSettings.snap(this.sprite?.grid ?? null, a, b) : [a, b]
    const filled: boolean = this.state.options.filled
    const shapes: Record<string, () => PixelPoint[]> = {
      rectangle: () => ShapeTools.rectangle(from, to, filled),
      ellipse: () => ShapeTools.ellipse(from, to, filled),
      curve: () => this.curve(),
      polygon: () => (this.points.length > 2 ? ShapeTools.polygon(this.points, filled) : ShapeTools.polyline(this.points)),
      contour: () => ShapeTools.polygon(this.points, true)
    }
    return (shapes[this.state.tool] ?? ((): PixelPoint[] => PixelTools.line(a, b)))()
  }

  private closesPolygon(point: PixelPoint): boolean {
    const first: PixelPoint | undefined = this.points[0]
    if (this.state.tool !== 'polygon' || first === undefined || this.points.length < 3) return false
    return Math.abs(first.x - point.x) + Math.abs(first.y - point.y) <= 1
  }

  private curve(): PixelPoint[] {
    const [p0, p3, c1, c2] = this.points
    if (p0 === undefined || p3 === undefined) return []
    return ShapeTools.curve([p0, p3], [c1 ?? p0, c2 ?? c1 ?? p3])
  }

  private show(): void {
    this.state.preview = this.shape()
    this.redraw()
  }

  private finish(): void {
    const [sprite, press, points] = [this.sprite, this.press, this.shape()]
    this.cancel()
    if (sprite === null || press === null || points.length === 0) return
    const at: CelPosition = { layer: this.state.layer, frame: this.state.frame }
    const image: PixelImage = Sprites.drawable(sprite, at).image
    const before: PixelImage = PixelImages.clone(image)
    const [index, other] = press.secondary ? [this.state.secondary, this.state.primary] : [this.state.primary, this.state.secondary]
    const ink: Ink = ToolSettings.ink(this.state.options, { index, other, back: press.secondary }, sprite)
    let rect: PixelRect | null = null
    for (const point of points.flatMap((p: PixelPoint) => Inks.points(p, ToolSettings.repeat(this.state.options, sprite)))) {
      rect = PixelTools.union(rect, PixelTools.stampWith(image, point, this.state.brush, (pixel: PixelPoint, current: number) => Inks.index(ink, pixel, current)))
    }
    if (rect !== null) this.state.commit(SpriteStructure.patch(at, rect, { before, after: image }), true)
  }
}
