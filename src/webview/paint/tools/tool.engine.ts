/**
 * Hands the pointer to the current tool of the Paint webview, and runs the two one-click tools itself: the fill
 * (Shift: every pixel of that index on the layer; kept inside the selection) and the eyedropper (also Alt with a
 * drawing tool).
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { PixelTools } from '@/domain/model/paint/editor/pixel-tools.model'
import { Selections } from '@/domain/model/paint/editor/selection.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import { SpriteStructure } from '@/domain/model/paint/editor/sprite-structure.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PixelPoint } from '@/domain/model/paint/editor/pixel-tools.model'
import type { CelPosition, Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { EditorState } from '@/webview/paint/editor.state'
import { SelectTool } from '@/webview/paint/tools/select.tool'
import { ShapeTool } from '@/webview/paint/tools/shape.tool'
import { StrokeTool } from '@/webview/paint/tools/stroke.tool'
import type { Tool, ToolPress } from '@/webview/paint/tools/tool'

const SELECTING: readonly string[] = ['select', 'lasso', 'wand', 'move']

/** Runs the tools. */
export class ToolEngine {
  private readonly tools: Readonly<Record<'stroke' | 'shape' | 'select', Tool>>
  private readonly shapes: ShapeTool
  private active: Tool | null

  /**
   * Creates the engine.
   *
   * @param state - The editor state.
   * @param redraw - Draws the canvas again (during a stroke, without redrawing the panels).
   */
  public constructor(private readonly state: EditorState, redraw: () => void) {
    this.shapes = new ShapeTool(state, redraw)
    this.tools = { stroke: new StrokeTool(state, redraw), shape: this.shapes, select: new SelectTool(state, redraw) }
    this.active = null
  }

  /**
   * The pointer was pressed.
   *
   * @param press - Where, which button and which keys.
   */
  public down(press: ToolPress): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) return
    const selecting: boolean = SELECTING.includes(this.state.tool)
    if (this.state.tool === 'eyedropper' || (press.alt && !selecting)) {
      this.pick(sprite, press)
      return
    }
    if (!this.allowed(sprite, selecting)) return
    if (this.state.tool === 'fill') this.fill(sprite, press)
    else this.start(press, sprite)
  }

  /**
   * The pointer moved with a button down.
   *
   * @param point - The sprite pixel under the pointer.
   */
  public move(point: PixelPoint): void {
    this.active?.move(point)
  }

  /** The pointer was released. */
  public up(): void {
    this.active?.up()
    this.active = null
  }

  /** Forgets a curve or polygon in progress (another tool, Escape). */
  public cancel(): void {
    this.shapes.cancel()
  }

  private allowed(sprite: Sprite, selecting: boolean): boolean {
    return this.state.editable && (selecting || sprite.layers[this.state.layer]?.editable === true)
  }

  private start(press: ToolPress, sprite: Sprite): void {
    const tool: string = this.state.tool
    this.active = tool === 'pencil' || tool === 'eraser' ? this.tools.stroke : SELECTING.includes(tool) ? this.tools.select : this.tools.shape
    this.active.down(press, sprite)
  }

  private fill(sprite: Sprite, press: ToolPress): void {
    const at: CelPosition = { layer: this.state.layer, frame: this.state.frame }
    const image: PixelImage = Sprites.drawable(sprite, at).image
    const before: PixelImage = PixelImages.clone(image)
    const target: number = PixelImages.get(image, press.point.x, press.point.y)
    const index: number = press.secondary ? this.state.secondary : this.state.primary
    const rect: PixelRect | null = press.shift ? PixelTools.replace(image, target, index) : PixelTools.floodFill(image, press.point, index)
    if (rect === null) return
    image.pixels.forEach((_index: number, offset: number) => {
      if (!Selections.has(this.state.selection, offset % image.width, Math.floor(offset / image.width))) image.pixels[offset] = before.pixels[offset] ?? 0
    })
    this.state.commit(SpriteStructure.patch(at, rect, { before, after: image }), true)
  }

  private pick(sprite: Sprite, press: ToolPress): void {
    for (let layer: number = sprite.layers.length - 1; layer >= 0; layer--) {
      const image: PixelImage | undefined = sprite.layers[layer]?.visible === true ? Sprites.imageCel(sprite, layer, this.state.frame)?.image : undefined
      const index: number = image === undefined ? 0 : PixelImages.get(image, press.point.x, press.point.y)
      if (index === 0) continue
      if (press.secondary) this.state.secondary = index
      else this.state.primary = index
      this.state.changed()
      return
    }
  }
}
