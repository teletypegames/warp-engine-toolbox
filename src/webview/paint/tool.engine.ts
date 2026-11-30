/**
 * The tools of the Paint webview on the pointer: pencil and eraser strokes drawn live and sent as one patch when the
 * button is released, the fill (Shift: every pixel of that index), and the eyedropper (also Alt with any tool).
 *
 * @module
 */
import { IndexedImages } from '../../domain/model/paint/indexed-image.model'
import { PixelTools } from '../../domain/model/paint/pixel-tools.model'
import { Sprites } from '../../domain/model/paint/sprite.model'
import { SpriteStructure } from '../../domain/model/paint/sprite-structure.model'
import type { IndexedImage, PixelRect } from '../../domain/model/paint/indexed-image.model'
import type { PixelPoint } from '../../domain/model/paint/pixel-tools.model'
import type { CelPosition, Sprite } from '../../domain/model/paint/sprite.model'
import type { EditorState } from './editor.state'

/** A pointer press on the canvas. */
export interface ToolPress {
  /** The sprite pixel under the pointer. */
  readonly point: PixelPoint
  /** `true` for the right button: it paints the secondary color. */
  readonly secondary: boolean
  /** Alt held: the eyedropper. */
  readonly alt: boolean
  /** Shift held: the fill replaces the index everywhere on the layer. */
  readonly shift: boolean
}

/** A stroke in progress. */
interface Stroke {
  readonly at: CelPosition
  readonly before: IndexedImage
  readonly image: IndexedImage
  readonly index: number
  rect: PixelRect | null
  last: PixelPoint
}

/** Runs the tools. */
export class ToolEngine {
  private stroke: Stroke | null

  /**
   * Creates the engine.
   *
   * @param state - The editor state.
   * @param redraw - Draws the canvas again (during a stroke, without redrawing the panels).
   */
  public constructor(private readonly state: EditorState, private readonly redraw: () => void) {
    this.stroke = null
  }

  /**
   * The pointer was pressed.
   *
   * @param press - Where, which button and which keys.
   */
  public down(press: ToolPress): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) return
    if (press.alt || this.state.tool === 'eyedropper') {
      this.pick(sprite, press)
      return
    }
    if (!this.drawable(sprite)) return
    if (this.state.tool === 'fill') this.fill(sprite, press, this.index(press))
    else this.begin(sprite, press.point, this.index(press))
  }

  /**
   * The pointer moved; a stroke in progress draws a line to it.
   *
   * @param point - The sprite pixel under the pointer.
   */
  public move(point: PixelPoint): void {
    const stroke: Stroke | null = this.stroke
    if (stroke === null) return
    for (const step of PixelTools.line(stroke.last, point)) this.stamp(stroke, step)
    stroke.last = point
    this.redraw()
  }

  /** The pointer was released: a stroke in progress becomes one patch. */
  public up(): void {
    const stroke: Stroke | null = this.stroke
    this.stroke = null
    const rect: PixelRect | null = stroke?.rect ?? null
    if (stroke !== null && rect !== null) this.state.commit(SpriteStructure.patch(stroke.at, rect, { before: stroke.before, after: stroke.image }), true)
  }

  private drawable(sprite: Sprite): boolean {
    return this.state.editable && sprite.layers[this.state.layer]?.editable === true
  }

  private index(press: ToolPress): number {
    if (this.state.tool === 'eraser') return 0
    return press.secondary ? this.state.secondary : this.state.primary
  }

  private begin(sprite: Sprite, point: PixelPoint, index: number): void {
    const at: CelPosition = { layer: this.state.layer, frame: this.state.frame }
    const image: IndexedImage = Sprites.drawable(sprite, at).image
    this.stroke = { at, before: IndexedImages.clone(image), image, index, rect: null, last: point }
    this.stamp(this.stroke, point)
    this.redraw()
  }

  private stamp(stroke: Stroke, point: PixelPoint): void {
    stroke.rect = PixelTools.union(stroke.rect, PixelTools.stamp(stroke.image, point, this.state.brush, stroke.index))
  }

  private fill(sprite: Sprite, press: ToolPress, index: number): void {
    const at: CelPosition = { layer: this.state.layer, frame: this.state.frame }
    const image: IndexedImage = Sprites.drawable(sprite, at).image
    const before: IndexedImage = IndexedImages.clone(image)
    const target: number = IndexedImages.get(image, press.point.x, press.point.y)
    const rect: PixelRect | null = press.shift ? PixelTools.replace(image, target, index) : PixelTools.floodFill(image, press.point, index)
    if (rect !== null) this.state.commit(SpriteStructure.patch(at, rect, { before, after: image }), true)
  }

  private pick(sprite: Sprite, press: ToolPress): void {
    for (let layer: number = sprite.layers.length - 1; layer >= 0; layer--) {
      const image: IndexedImage | undefined = sprite.layers[layer]?.visible === true ? Sprites.imageCel(sprite, layer, this.state.frame)?.image : undefined
      const index: number = image === undefined ? 0 : IndexedImages.get(image, press.point.x, press.point.y)
      if (index === 0) continue
      if (press.secondary) this.state.secondary = index
      else this.state.primary = index
      this.state.changed()
      return
    }
  }
}
