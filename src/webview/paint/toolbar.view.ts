/**
 * The toolbar of the Paint webview: the tools with their keys (B pencil, E eraser, G fill, I eyedropper, L line,
 * R rectangle, O ellipse, K curve, P polygon, D filled contour, M select, Q lasso, W magic wand, V move), the brush
 * size (`[` and `]`) and shape, the zoom.
 *
 * @module
 */
import { PixelTools } from '../../domain/model/paint/pixel-tools.model'
import type { BrushShape } from '../../domain/model/paint/pixel-tools.model'
import { element } from './dom'
import type { EditorState } from './editor.state'
import type { ToolName } from './tool-options'

const TOOLS: readonly (readonly [ToolName, string, string])[] = [
  ['pencil', 'Pencil', 'B'], ['eraser', 'Eraser', 'E'], ['fill', 'Fill', 'G'], ['eyedropper', 'Eyedropper', 'I'],
  ['line', 'Line', 'L'], ['rectangle', 'Rectangle', 'R'], ['ellipse', 'Ellipse', 'O'], ['curve', 'Curve', 'K'], ['polygon', 'Polygon', 'P'], ['contour', 'Filled contour', 'D'],
  ['select', 'Select', 'M'], ['lasso', 'Lasso', 'Q'], ['wand', 'Magic wand', 'W'], ['move', 'Move', 'V']
]

/** Draws the toolbar and listens to the tool keys. */
export class ToolbarView {
  /**
   * Creates the toolbar.
   *
   * @param state - The editor state.
   * @param root - The toolbar's element.
   * @param cancel - Forgets a shape in progress when the tool changes.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement, private readonly cancel: () => void) {
    window.addEventListener('keydown', (event: KeyboardEvent) => { this.key(event) })
  }

  /** Draws the toolbar again. */
  public draw(): void {
    const tools: HTMLElement[] = TOOLS.map(([tool, label, key]) => element('button', {
      className: tool === this.state.tool ? 'tool active' : 'tool', text: this.state.text(label), title: `${this.state.text(label)} (${key})`,
      onClick: () => { this.choose(tool) }
    }))
    this.root.replaceChildren(...tools, this.size(), this.shape(), element('span', { className: 'zoom', text: `${this.state.text('Zoom')} ${String(this.state.zoom * 100)}%` }))
  }

  private choose(tool: ToolName): void {
    this.cancel()
    this.state.tool = tool
    this.state.changed()
  }

  private size(): HTMLElement {
    const input: HTMLInputElement = element('input', { attributes: { type: 'number', min: '1', max: String(PixelTools.MAX_BRUSH), value: String(this.state.brush.size) } })
    input.addEventListener('change', () => { this.resize(Number(input.value)) })
    return element('label', { text: `${this.state.text('Brush')} ` }, [input])
  }

  private shape(): HTMLElement {
    const select: HTMLSelectElement = element('select', {}, (['square', 'round'] as const).map((shape) => element('option', {
      text: this.state.text(shape === 'square' ? 'Square' : 'Round'), attributes: { value: shape }
    })))
    select.value = this.state.brush.shape === 'circle' ? 'round' : 'square'
    select.addEventListener('change', () => {
      const shape: BrushShape = select.value === 'round' ? 'circle' : 'square'
      this.state.brush = { ...this.state.brush, shape }
      this.state.changed()
    })
    return select
  }

  private resize(size: number): void {
    this.state.brush = { ...this.state.brush, size: Math.min(PixelTools.MAX_BRUSH, Math.max(1, Math.round(size) || 1)) }
    this.state.changed()
  }

  private static ignored(event: KeyboardEvent): boolean {
    return event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey || event.altKey
  }

  private key(event: KeyboardEvent): void {
    if (ToolbarView.ignored(event)) return
    const tool: ToolName | undefined = TOOLS.find(([, , key]) => `Key${key}` === event.code)?.[0]
    if (tool !== undefined) this.choose(tool)
    if (event.key === '[' || event.key === ']') this.resize(this.state.brush.size + (event.key === ']' ? 1 : -1))
  }
}
