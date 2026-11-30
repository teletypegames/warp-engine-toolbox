/**
 * The canvas of the Paint webview: the current frame composited and drawn at the zoom and the pixel ratio, the pixel
 * and cell grids, Ctrl+wheel zoom, Space+drag pan, and the pointer handed to the tools.
 *
 * @module
 */
import { Composite } from '../../domain/model/paint/composite.model'
import type { PixelPoint } from '../../domain/model/paint/pixel-tools.model'
import type { Sprite } from '../../domain/model/paint/sprite.model'
import type { EditorState } from './editor.state'
import { ToolEngine } from './tool.engine'

const MIN_ZOOM = 1
const MAX_ZOOM = 64
const PIXEL_GRID_ZOOM = 4

/** Draws the sprite and turns the pointer into tool calls. */
export class CanvasView {
  private readonly context: CanvasRenderingContext2D
  private readonly frame: HTMLCanvasElement
  private readonly tools: ToolEngine
  private panning: boolean

  /**
   * Creates the view and listens to the pointer, the wheel and the keyboard.
   *
   * @param state - The editor state.
   * @param stage - The scrolling area around the canvas.
   * @param canvas - The canvas.
   */
  public constructor(private readonly state: EditorState, private readonly stage: HTMLElement, private readonly canvas: HTMLCanvasElement) {
    this.context = CanvasView.context2d(canvas)
    this.frame = document.createElement('canvas')
    this.tools = new ToolEngine(state, () => { this.draw() })
    this.panning = false
    this.listen()
  }

  /** Draws the current frame. */
  public draw(): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) return
    const scale: PixelPoint = this.scale(sprite)
    this.canvas.width = sprite.width * scale.x
    this.canvas.height = sprite.height * scale.y
    this.frame.width = sprite.width
    this.frame.height = sprite.height
    CanvasView.context2d(this.frame).putImageData(new ImageData(Composite.frame(sprite, this.state.frame), sprite.width, sprite.height), 0, 0)
    this.context.imageSmoothingEnabled = false
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.context.drawImage(this.frame, 0, 0, this.canvas.width, this.canvas.height)
    if (Math.min(scale.x, scale.y) >= PIXEL_GRID_ZOOM) this.grid(sprite, { x: 1, y: 1 }, 'rgba(128, 128, 128, 0.25)')
    if (sprite.grid !== null) this.grid(sprite, { x: sprite.grid.width, y: sprite.grid.height }, 'rgba(128, 128, 255, 0.6)')
  }

  private scale(sprite: Sprite): PixelPoint {
    return { x: this.state.zoom * sprite.pixelRatio.width, y: this.state.zoom * sprite.pixelRatio.height }
  }

  private grid(sprite: Sprite, step: PixelPoint, color: string): void {
    const scale: PixelPoint = this.scale(sprite)
    this.context.strokeStyle = color
    this.context.beginPath()
    for (let x: number = step.x; x < sprite.width; x += step.x) this.line({ x: x * scale.x + 0.5, y: 0 }, { x: x * scale.x + 0.5, y: this.canvas.height })
    for (let y: number = step.y; y < sprite.height; y += step.y) this.line({ x: 0, y: y * scale.y + 0.5 }, { x: this.canvas.width, y: y * scale.y + 0.5 })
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
    return { x: Math.floor(event.offsetX / scale.x), y: Math.floor(event.offsetY / scale.y) }
  }

  private static context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const context: CanvasRenderingContext2D | null = canvas.getContext('2d')
    if (context === null) throw new Error('The canvas has no 2D context.')
    return context
  }
}
