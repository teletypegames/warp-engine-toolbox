/**
 * The selection tools of the Paint webview: the rectangle (snapping to the grid when asked), the lasso, the magic
 * wand — Shift adds to the selection, Alt takes from it — and the move tool, which lifts the selected pixels (or the
 * whole cel) and drops them where the drag ends.
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { Selections } from '@/domain/model/paint/editor/selection.model'
import { ShapeTools } from '@/domain/model/paint/editor/shape-tools.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import { Transforms } from '@/domain/model/paint/editor/transform.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PixelPoint } from '@/domain/model/paint/editor/pixel-tools.model'
import type { PixelMask, SelectionMode } from '@/domain/model/paint/editor/selection.model'
import type { CelPosition, Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { FloatingPixels } from '@/domain/model/paint/editor/transform.model'
import type { EditorState } from '@/webview/paint/editor.state'
import { FloatActions } from '@/webview/paint/tools/float.actions'
import type { Tool, ToolPress } from '@/webview/paint/tools/tool'
import { ToolSettings } from '@/webview/paint/tools/tool-options'

/** Makes selections and moves pixels. */
export class SelectTool implements Tool {
  private points: PixelPoint[]
  private mode: SelectionMode
  private sprite: Sprite | null
  private grab: PixelPoint | null

  /**
   * Creates the tool.
   *
   * @param state - The editor state.
   * @param redraw - Draws the canvas again with the outline.
   */
  public constructor(private readonly state: EditorState, private readonly redraw: () => void) {
    ;[this.points, this.mode, this.sprite, this.grab] = [[], 'replace', null, null]
  }

  /**
   * Starts a selection, picks with the wand, or grabs pixels to move.
   *
   * @param press - Where, which button and which keys.
   * @param sprite - The sprite.
   */
  public down(press: ToolPress, sprite: Sprite): void {
    this.sprite = sprite
    this.mode = press.shift ? 'add' : press.alt ? 'subtract' : 'replace'
    if (this.state.tool === 'move') this.startMove(sprite, press.point)
    else if (this.state.tool === 'wand') this.wand(sprite, press.point)
    else this.points = [press.point, press.point]
    this.outline()
  }

  /**
   * Follows the pointer: the rectangle's corner, the lasso's path, the moved pixels.
   *
   * @param point - The pixel under the pointer.
   */
  public move(point: PixelPoint): void {
    if (this.state.tool === 'move') this.drag(point)
    else if (this.state.tool === 'lasso') this.points.push(point)
    else if (this.points.length > 0) this.points[1] = point
    this.outline()
  }

  /** Ends the selection, or drops the moved pixels. */
  public up(): void {
    if (this.state.tool === 'move') {
      this.grab = null
      FloatActions.drop(this.state)
      return
    }
    const mask: PixelMask | null = this.mask()
    this.points = []
    this.state.preview = []
    if (mask !== null) this.state.selection = Selections.combine(this.state.selection, mask, this.mode)
    this.state.changed()
  }

  private mask(): PixelMask | null {
    const [sprite, a, b] = [this.sprite, this.points[0], this.points[1]]
    if (sprite === null || a === undefined || b === undefined) return null
    const size: PixelRect = { x: 0, y: 0, width: sprite.width, height: sprite.height }
    if (this.state.tool === 'lasso') return Selections.polygon(size, this.points)
    const [from, to] = this.state.options.snap ? ToolSettings.snap(sprite.grid, a, b) : [a, b]
    return Selections.rectangle(size, from, to)
  }

  private wand(sprite: Sprite, point: PixelPoint): void {
    const image: PixelImage = Sprites.imageCel(sprite, this.state.layer, this.state.frame)?.image ?? PixelImages.create(sprite.width, sprite.height)
    this.state.selection = Selections.combine(this.state.selection, Selections.wand(image, point, false), this.mode)
    this.state.changed()
  }

  private startMove(sprite: Sprite, point: PixelPoint): void {
    this.grab = point
    if (this.state.floating !== null) return
    const at: CelPosition = { layer: this.state.layer, frame: this.state.frame }
    const image: PixelImage = Sprites.drawable(sprite, at).image
    const mask: PixelMask = this.state.selection ?? { width: sprite.width, height: sprite.height, bits: new Uint8Array(sprite.width * sprite.height).fill(1) }
    const before: PixelImage = PixelImages.clone(image)
    const pixels: FloatingPixels | null = Transforms.lift(image, mask, true)
    if (pixels !== null) this.state.floating = { pixels, at, before }
  }

  private drag(point: PixelPoint): void {
    const [grab, floating] = [this.grab, this.state.floating]
    if (grab === null || floating === null) return
    const step: PixelPoint = this.state.options.snap && this.sprite?.grid ? { x: this.sprite.grid.width, y: this.sprite.grid.height } : { x: 1, y: 1 }
    const [dx, dy] = [Math.round((point.x - grab.x) / step.x) * step.x, Math.round((point.y - grab.y) / step.y) * step.y]
    if (dx === 0 && dy === 0) return
    floating.pixels = { ...floating.pixels, x: floating.pixels.x + dx, y: floating.pixels.y + dy }
    this.grab = { x: grab.x + dx, y: grab.y + dy }
  }

  private outline(): void {
    const [a, b] = [this.points[0], this.points[1]]
    if (this.state.tool === 'lasso') this.state.preview = ShapeTools.polyline(this.points)
    else if (a !== undefined && b !== undefined) this.state.preview = ShapeTools.rectangle(a, b, false)
    this.redraw()
  }
}
