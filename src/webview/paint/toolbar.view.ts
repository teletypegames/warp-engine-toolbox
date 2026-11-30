/**
 * The toolbar of the Paint webview: the tools, the brush size and shape, the zoom; and the tool keys (B pencil,
 * E eraser, G fill, I eyedropper, [ and ] the brush size).
 *
 * @module
 */
import { PixelTools } from '../../domain/model/paint/pixel-tools.model'
import type { BrushShape } from '../../domain/model/paint/pixel-tools.model'
import { element } from './dom'
import type { EditorState, ToolName } from './editor.state'

const TOOLS: readonly (readonly [ToolName, string, string])[] = [['pencil', 'Pencil', 'B'], ['eraser', 'Eraser', 'E'], ['fill', 'Fill', 'G'], ['eyedropper', 'Eyedropper', 'I']]

const KEYS: Readonly<Record<string, ToolName>> = { KeyB: 'pencil', KeyE: 'eraser', KeyG: 'fill', KeyI: 'eyedropper' }

/** Draws the toolbar and listens to the tool keys. */
export class ToolbarView {
  /**
   * Creates the toolbar.
   *
   * @param state - The editor state.
   * @param root - The toolbar's element.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement) {
    window.addEventListener('keydown', (event: KeyboardEvent) => { this.key(event) })
  }

  /** Draws the toolbar again. */
  public draw(): void {
    const tools: HTMLElement[] = TOOLS.map(([tool, label, key]) => element('button', {
      className: tool === this.state.tool ? 'tool active' : 'tool', text: this.state.text(label), title: `${this.state.text(label)} (${key})`,
      onClick: () => { this.state.tool = tool; this.state.changed() }
    }))
    this.root.replaceChildren(...tools, this.size(), this.shape(), element('span', { className: 'zoom', text: `${this.state.text('Zoom')} ${String(this.state.zoom * 100)}%` }))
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

  private key(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey) return
    const tool: ToolName | undefined = KEYS[event.code]
    if (tool !== undefined) {
      this.state.tool = tool
      this.state.changed()
    }
    if (event.key === '[' || event.key === ']') this.resize(this.state.brush.size + (event.key === ']' ? 1 : -1))
  }
}
