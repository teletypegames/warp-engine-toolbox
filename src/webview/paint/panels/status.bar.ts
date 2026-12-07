/**
 * The status bar of the Paint webview: the pixel under the pointer and its value (a palette index or a color), the canvas size, the
 * selection's size, the zoom, the frame and the layer.
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { PixelValues } from '@/domain/model/paint/sprite/pixel-value.model'
import { Selections } from '@/domain/model/paint/editor/selection.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import { element } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'

/** Draws the status bar. */
export class StatusBar {
  /**
   * Creates the bar.
   *
   * @param state - The editor state.
   * @param root - The bar's element.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement) {}

  /** Draws the bar again. */
  public draw(): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) {
      this.root.replaceChildren()
      return
    }
    const selection: PixelRect | null = this.state.selection === null ? null : Selections.bounds(this.state.selection)
    const parts: string[] = [
      this.cursor(sprite),
      `${String(sprite.width)}×${String(sprite.height)}${sprite.pixelRatio.width === sprite.pixelRatio.height ? '' : ` (${String(sprite.pixelRatio.width)}:${String(sprite.pixelRatio.height)})`}`,
      ...(selection === null ? [] : [`${this.state.text('Selection')} ${String(selection.width)}×${String(selection.height)}`]),
      `${this.state.text('Frame')} ${String(this.state.frame + 1)}/${String(sprite.frames.length)}`,
      `${this.state.text('Layer')} ${sprite.layers[this.state.layer]?.name ?? ''}`,
      `${String(this.state.zoom * 100)}%`
    ]
    this.root.replaceChildren(...parts.map((text: string) => element('span', { text })))
  }

  private cursor(sprite: Sprite): string {
    const point = this.state.cursor
    if (point === null || point.x < 0 || point.y < 0 || point.x >= sprite.width || point.y >= sprite.height) return '—'
    const image: PixelImage | undefined = Sprites.imageCel(sprite, this.state.layer, this.state.frame)?.image
    const index: number = image === undefined ? 0 : PixelImages.get(image, point.x, point.y)
    return `${String(point.x)}, ${String(point.y)} · ${PixelValues.label(sprite, index)}`
  }
}
