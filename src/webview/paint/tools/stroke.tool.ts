/**
 * The pencil and the eraser of the Paint webview: a stroke drawn live through the ink, mirrored and wrapped by the
 * stroke repeat, the pixel-perfect rule taking back L corners, or a custom brush from the selection; one patch when the
 * button is released.
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { Inks } from '@/domain/model/paint/editor/ink.model'
import { PixelTools } from '@/domain/model/paint/editor/pixel-tools.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import { SpriteStructure } from '@/domain/model/paint/editor/sprite-structure.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Ink, StrokeRepeat } from '@/domain/model/paint/editor/ink.model'
import type { PixelPoint } from '@/domain/model/paint/editor/pixel-tools.model'
import type { CelPosition, Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { EditorState } from '@/webview/paint/editor.state'
import type { Tool, ToolPress } from '@/webview/paint/tools/tool'
import { ToolSettings } from '@/webview/paint/tools/tool-options'

/** A stroke in progress. */
interface Stroke {
  readonly at: CelPosition
  readonly before: PixelImage
  readonly image: PixelImage
  readonly ink: Ink
  readonly repeat: StrokeRepeat
  readonly trail: PixelPoint[]
  rect: PixelRect | null
}

/** Draws pencil and eraser strokes. */
export class StrokeTool implements Tool {
  private stroke: Stroke | null

  /**
   * Creates the tool.
   *
   * @param state - The editor state.
   * @param redraw - Draws the canvas again during the stroke.
   */
  public constructor(private readonly state: EditorState, private readonly redraw: () => void) {
    this.stroke = null
  }

  /**
   * Starts a stroke.
   *
   * @param press - Where, which button and which keys.
   * @param sprite - The sprite drawn on.
   */
  public down(press: ToolPress, sprite: Sprite): void {
    const at: CelPosition = { layer: this.state.layer, frame: this.state.frame }
    const image: PixelImage = Sprites.drawable(sprite, at).image
    const [index, other] = press.secondary ? [this.state.secondary, this.state.primary] : [this.state.primary, this.state.secondary]
    const erase: number = sprite.layers[at.layer]?.background === true ? this.state.cellRule?.background ?? this.state.secondary : 0
    const ink: Ink = this.state.tool === 'eraser' ? { kind: 'paint', index: erase, other: erase, level: 0, ramp: [], back: false } : ToolSettings.ink(this.state.options, { index, other, back: press.secondary }, sprite)
    this.stroke = { at, before: PixelImages.clone(image), image, ink, repeat: ToolSettings.repeat(this.state.options, sprite), trail: [press.point], rect: null }
    this.stamp(this.stroke, press.point)
    this.redraw()
  }

  /**
   * Draws a line to the pointer.
   *
   * @param point - The pixel under the pointer.
   */
  public move(point: PixelPoint): void {
    const stroke: Stroke | null = this.stroke
    const last: PixelPoint | undefined = stroke?.trail[stroke.trail.length - 1]
    if (stroke === null || last === undefined) return
    for (const step of PixelTools.line(last, point).slice(1)) {
      stroke.trail.push(step)
      this.takeBackCorner(stroke)
      this.stamp(stroke, step)
    }
    this.redraw()
  }

  /** Ends the stroke: one patch for everything it touched. */
  public up(): void {
    const stroke: Stroke | null = this.stroke
    this.stroke = null
    const rect: PixelRect | null = stroke?.rect ?? null
    if (stroke !== null && rect !== null) this.state.commit(SpriteStructure.patch(stroke.at, rect, { before: stroke.before, after: stroke.image }), true)
  }

  private stamp(stroke: Stroke, point: PixelPoint): void {
    for (const at of Inks.points(point, stroke.repeat)) {
      const brush: PixelImage | null = this.state.brushImage
      const rect: PixelRect = brush === null
        ? PixelTools.stampWith(stroke.image, at, this.state.brush, (pixel: PixelPoint, current: number) => Inks.index(stroke.ink, pixel, current))
        : StrokeTool.stampImage(stroke.image, at, brush)
      stroke.rect = PixelTools.union(stroke.rect, rect)
    }
  }

  private takeBackCorner(stroke: Stroke): void {
    const [before, middle, after] = stroke.trail.slice(-3)
    if (!this.perfect() || before === undefined || middle === undefined || after === undefined) return
    if (!Inks.isCorner(before, middle, after)) return
    for (const at of Inks.points(middle, stroke.repeat)) PixelImages.set(stroke.image, at.x, at.y, PixelImages.get(stroke.before, at.x, at.y))
    stroke.trail.splice(stroke.trail.length - 2, 1)
  }

  private perfect(): boolean {
    return this.state.options.pixelPerfect && this.state.brush.size === 1 && this.state.brushImage === null
  }

  private static stampImage(image: PixelImage, at: PixelPoint, brush: PixelImage): PixelRect {
    const corner: PixelPoint = { x: at.x - Math.floor(brush.width / 2), y: at.y - Math.floor(brush.height / 2) }
    PixelImages.blit(image, brush, { x: corner.x, y: corner.y, skipTransparent: true })
    return PixelImages.clip(image, { x: corner.x, y: corner.y, width: brush.width, height: brush.height })
  }
}
