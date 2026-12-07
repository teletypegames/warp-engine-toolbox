/**
 * The canvas of the Paint webview: the current frame composited and drawn at the zoom and the pixel ratio, the pixel
 * and cell grids and the transparency checkerboard when they are switched on, Ctrl+wheel zoom, Space+drag pan, and the pointer handed to the tools.
 *
 * @module
 */
import { Composite } from '@/domain/model/paint/sprite/composite.model'
import type { PixelPoint } from '@/domain/model/paint/editor/pixel-tools.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { EditorState } from '@/webview/paint/editor.state'
import { OverlayRenderer } from '@/webview/paint/canvas/overlay.renderer'
import type { OverlayPlace } from '@/webview/paint/canvas/overlay.renderer'
import { ToolEngine } from '@/webview/paint/tools/tool.engine'

const MIN_ZOOM = 1
const MAX_ZOOM = 64

/** Draws the sprite and turns the pointer into tool calls. */
export class CanvasView {
  private readonly context: CanvasRenderingContext2D
  private readonly frame: HTMLCanvasElement
  private readonly scratch: HTMLCanvasElement
  private readonly tools: ToolEngine
  private panning: boolean

  /**
   * Creates the view and listens to the pointer, the wheel and the keyboard.
   *
   * @param state - The editor state.
   * @param stage - The scrolling area around the canvas.
   * @param canvas - The canvas.
   * @param hover - Redraws what follows the pointer (the status bar).
   */
  public constructor(private readonly state: EditorState, private readonly stage: HTMLElement, private readonly canvas: HTMLCanvasElement, private readonly hover: () => void) {
    this.context = CanvasView.context2d(canvas)
    this.frame = document.createElement('canvas')
    this.scratch = document.createElement('canvas')
    this.tools = new ToolEngine(state, () => { this.draw() })
    this.panning = false
    this.listen()
  }

  /** Forgets a shape in progress (another tool, Escape). */
  public cancel(): void {
    this.tools.cancel()
  }

  /** Draws the current frame, repeated around in tiled mode, with the grids and the overlays. */
  public draw(): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) return
    if (this.state.fitPending) this.fit(sprite)
    const [scale, tiles] = [this.scale(sprite), this.tiles()]
    this.canvas.width = sprite.width * tiles.x * scale.x
    this.canvas.height = sprite.height * tiles.y * scale.y
    this.composeFrame(sprite)
    this.context.imageSmoothingEnabled = false
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height)
    if (this.state.options.checker) this.checker()
    this.reference(sprite, scale)
    for (let tx = 0; tx < tiles.x; tx++) {
      for (let ty = 0; ty < tiles.y; ty++) this.context.drawImage(this.frame, tx * sprite.width * scale.x, ty * sprite.height * scale.y, sprite.width * scale.x, sprite.height * scale.y)
    }
    if (this.state.options.grid) this.grids(sprite, scale)
    const place: OverlayPlace = { scale, origin: this.origin(sprite) }
    OverlayRenderer.cells(this.context, this.state, place)
    if (this.state.options.guides) OverlayRenderer.guides(this.context, this.state, place)
    OverlayRenderer.preview(this.context, this.state, place)
    OverlayRenderer.selection(this.context, this.state.selection, place, this.state.prefs.selectionColors)
  }

  private grids(sprite: Sprite, scale: PixelPoint): void {
    if (Math.min(scale.x, scale.y) >= this.state.prefs.pixelGridZoom) this.grid(sprite, { x: 1, y: 1 }, this.state.prefs.gridColor)
    if (sprite.grid !== null) this.grid(sprite, { x: sprite.grid.width, y: sprite.grid.height }, this.state.prefs.tileGridColor)
  }

  private checker(): void {
    const { checkerColors: [light, dark], checkerSize: size } = this.state.prefs
    this.context.fillStyle = light
    this.context.fillRect(0, 0, this.canvas.width, this.canvas.height)
    this.context.fillStyle = dark
    for (let y = 0; y < this.canvas.height; y += size) {
      for (let x: number = (y / size) % 2 === 0 ? 0 : size; x < this.canvas.width; x += 2 * size) this.context.fillRect(x, y, size, size)
    }
  }

  private reference(sprite: Sprite, scale: PixelPoint): void {
    const image: HTMLImageElement | null = this.state.reference
    if (!image?.complete) return
    const origin: PixelPoint = this.origin(sprite)
    this.context.globalAlpha = 0.5
    this.context.drawImage(image, -origin.x * scale.x, -origin.y * scale.y, sprite.width * scale.x, sprite.height * scale.y)
    this.context.globalAlpha = 1
  }

  private composeFrame(sprite: Sprite): void {
    this.frame.width = sprite.width
    this.frame.height = sprite.height
    const context: CanvasRenderingContext2D = CanvasView.context2d(this.frame)
    context.clearRect(0, 0, sprite.width, sprite.height)
    const { onionBefore, onionAfter, onionOpacity } = this.state.animation
    for (let step: number = onionBefore; step >= 1; step--) this.onion(sprite, { frame: this.state.frame - step, tint: this.state.prefs.tintBefore, alpha: onionOpacity / step })
    for (let step: number = onionAfter; step >= 1; step--) this.onion(sprite, { frame: this.state.frame + step, tint: this.state.prefs.tintAfter, alpha: onionOpacity / step })
    this.layer(context, Composite.frame(sprite, this.state.frame), 1)
    OverlayRenderer.floating(context, this.state, sprite)
  }

  private onion(sprite: Sprite, look: { readonly frame: number, readonly tint: readonly [number, number, number], readonly alpha: number }): void {
    if (look.frame < 0 || look.frame >= sprite.frames.length) return
    const rgba: Uint8ClampedArray<ArrayBuffer> = Composite.frame(sprite, look.frame)
    Composite.tint(rgba, look.tint, 0.5)
    this.layer(CanvasView.context2d(this.frame), rgba, look.alpha)
  }

  private layer(context: CanvasRenderingContext2D, rgba: Uint8ClampedArray<ArrayBuffer>, alpha: number): void {
    this.scratch.width = this.frame.width
    this.scratch.height = this.frame.height
    CanvasView.context2d(this.scratch).putImageData(new ImageData(rgba, this.frame.width, this.frame.height), 0, 0)
    context.globalAlpha = alpha
    context.drawImage(this.scratch, 0, 0)
    context.globalAlpha = 1
  }

  private tiles(): PixelPoint {
    return { x: this.state.options.tileX ? 3 : 1, y: this.state.options.tileY ? 3 : 1 }
  }

  private origin(sprite: Sprite): PixelPoint {
    return { x: this.state.options.tileX ? -sprite.width : 0, y: this.state.options.tileY ? -sprite.height : 0 }
  }

  private fit(sprite: Sprite): void {
    const room: HTMLElement | null = this.canvas.parentElement
    if (room === null || room.clientWidth === 0) return
    const style: CSSStyleDeclaration = getComputedStyle(room)
    const space: PixelPoint = { x: room.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), y: room.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) }
    const [width, height] = [sprite.width * sprite.pixelRatio.width, sprite.height * sprite.pixelRatio.height]
    let zoom: number = MIN_ZOOM
    while (zoom * 2 <= MAX_ZOOM && width * zoom * 2 <= space.x && height * zoom * 2 <= space.y) zoom *= 2
    this.state.zoom = zoom
    this.state.fitPending = false
  }

  private scale(sprite: Sprite): PixelPoint {
    return { x: this.state.zoom * sprite.pixelRatio.width, y: this.state.zoom * sprite.pixelRatio.height }
  }

  private grid(sprite: Sprite, step: PixelPoint, color: string): void {
    const scale: PixelPoint = this.scale(sprite)
    this.context.strokeStyle = color
    this.context.beginPath()
    const [columns, rows] = [this.canvas.width / scale.x, this.canvas.height / scale.y]
    for (let x: number = step.x; x < columns; x += step.x) this.line({ x: x * scale.x + 0.5, y: 0 }, { x: x * scale.x + 0.5, y: this.canvas.height })
    for (let y: number = step.y; y < rows; y += step.y) this.line({ x: 0, y: y * scale.y + 0.5 }, { x: this.canvas.width, y: y * scale.y + 0.5 })
    this.context.stroke()
  }

  private line(from: PixelPoint, to: PixelPoint): void {
    this.context.moveTo(from.x, from.y)
    this.context.lineTo(to.x, to.y)
  }

  private listen(): void {
    this.canvas.addEventListener('pointerdown', (event: PointerEvent) => { this.press(event) })
    this.canvas.addEventListener('pointermove', (event: PointerEvent) => { this.moved(event) })
    this.canvas.addEventListener('pointerup', () => { this.release() })
    this.canvas.addEventListener('pointercancel', () => { this.release() })
    this.canvas.addEventListener('contextmenu', (event: MouseEvent) => { event.preventDefault() })
    this.stage.addEventListener('wheel', (event: WheelEvent) => { this.wheel(event) }, { passive: false })
    window.addEventListener('keydown', (event: KeyboardEvent) => { if (event.code === 'Space') this.panning = true })
    window.addEventListener('keyup', (event: KeyboardEvent) => { if (event.code === 'Space') this.panning = false })
  }

  private press(event: PointerEvent): void {
    this.canvas.setPointerCapture(event.pointerId)
    if (this.panning) return
    this.tools.down({ point: this.pixel(event), secondary: event.button === 2, alt: event.altKey, shift: event.shiftKey })
  }

  private moved(event: PointerEvent): void {
    this.state.cursor = this.pixel(event)
    this.hover()
    if (event.buttons === 0) return
    if (this.panning) {
      this.stage.scrollBy(-event.movementX, -event.movementY)
      return
    }
    this.tools.move(this.pixel(event))
  }

  private release(): void {
    this.tools.up()
  }

  private wheel(event: WheelEvent): void {
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    const zoom: number = event.deltaY < 0 ? this.state.zoom * 2 : this.state.zoom / 2
    this.state.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
    this.state.changed()
  }

  private pixel(event: MouseEvent): PixelPoint {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) return { x: -1, y: -1 }
    const scale: PixelPoint = this.scale(sprite)
    const origin: PixelPoint = this.origin(sprite)
    return { x: Math.floor(event.offsetX / scale.x) + origin.x, y: Math.floor(event.offsetY / scale.y) + origin.y }
  }

  private static context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const context: CanvasRenderingContext2D | null = canvas.getContext('2d')
    if (context === null) throw new Error('The canvas has no 2D context.')
    return context
  }
}
