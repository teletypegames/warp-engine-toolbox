/**
 * The preview of the Paint webview: a small canvas with its own zoom that plays the loop section, the selected tag
 * (in its direction) or every frame, at the frames' durations; play, pause and step.
 *
 * @module
 */
import { Composite } from '@/domain/model/paint/sprite/composite.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import { AnimationSettingsRules } from '@/webview/paint/timeline/animation-settings'
import { element, iconButton } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'
import { tip } from '@/webview/paint/tooltip'

/** Draws and plays the preview. */
export class PreviewPanel {
  private readonly canvas: HTMLCanvasElement
  private readonly frame: HTMLCanvasElement
  private position: number
  private zoom: number
  private timer: number | null

  /**
   * Creates the panel.
   *
   * @param state - The editor state.
   * @param root - The panel's element.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement) {
    this.canvas = element('canvas', { className: 'preview' })
    this.frame = document.createElement('canvas')
    ;[this.position, this.zoom, this.timer] = [0, 2, null]
  }

  /** Draws the panel again (the shown frame, the buttons). */
  public draw(): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) {
      this.root.replaceChildren()
      return
    }
    const play: HTMLElement = iconButton({ icon: this.timer === null ? 'play' : 'pause', title: tip(this.state, this.timer === null ? 'Play' : 'Pause'), onClick: () => { this.toggle() } })
    const step: HTMLElement = iconButton({ icon: 'step', title: tip(this.state, 'Step'), onClick: () => { this.step(1) } })
    const zoom: HTMLSelectElement = element('select', { title: tip(this.state, 'Preview zoom') }, [1, 2, 3, 4].map((value: number) => element('option', { text: `${String(value * 100)}%`, attributes: { value: String(value) } })))
    zoom.value = String(this.zoom)
    zoom.addEventListener('change', () => { this.zoom = Number(zoom.value); this.paint() })
    const gif: HTMLElement = iconButton({ icon: 'gif', title: tip(this.state, 'Save as GIF…'), onClick: () => { this.state.send({ kind: 'exportGif', frames: AnimationSettingsRules.playOrder(this.state.animation, sprite), scale: this.zoom }) } })
    for (const only of [play, step, gif]) only.classList.add('anim-only')
    this.root.replaceChildren(element('h2', { text: this.state.text('Preview') }), this.canvas, element('div', { className: 'buttons' }, [play, step, zoom, gif]))
    this.paint()
  }

  private toggle(): void {
    if (this.timer === null) this.schedule()
    else {
      window.clearTimeout(this.timer)
      this.timer = null
    }
    this.draw()
  }

  private schedule(): void {
    const sprite: Sprite | null = this.state.sprite
    const order: number[] = sprite === null ? [] : AnimationSettingsRules.playOrder(this.state.animation, sprite)
    const frame: number | undefined = order[this.position % Math.max(1, order.length)]
    this.timer = window.setTimeout(() => {
      this.step(1)
      if (this.timer !== null) this.schedule()
    }, frame === undefined ? 100 : sprite?.frames[frame]?.duration ?? 100)
  }

  private step(by: number): void {
    this.position += by
    this.paint()
  }

  private paint(): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) return
    const order: number[] = AnimationSettingsRules.playOrder(this.state.animation, sprite)
    const frame: number = order[this.position % Math.max(1, order.length)] ?? 0
    this.frame.width = sprite.width
    this.frame.height = sprite.height
    PreviewPanel.context(this.frame).putImageData(new ImageData(Composite.frame(sprite, frame), sprite.width, sprite.height), 0, 0)
    this.canvas.width = sprite.width * sprite.pixelRatio.width * this.zoom
    this.canvas.height = sprite.height * sprite.pixelRatio.height * this.zoom
    const context: CanvasRenderingContext2D = PreviewPanel.context(this.canvas)
    context.imageSmoothingEnabled = false
    context.drawImage(this.frame, 0, 0, this.canvas.width, this.canvas.height)
  }

  private static context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const context: CanvasRenderingContext2D | null = canvas.getContext('2d')
    if (context === null) throw new Error('The canvas has no 2D context.')
    return context
  }
}
