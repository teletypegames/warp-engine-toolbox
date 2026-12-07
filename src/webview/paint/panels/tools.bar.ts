/**
 * The tool bar of the Paint webview, on the left as in LibreSprite and Pixelorama: one icon button per tool in groups
 * (drawing, shapes, selection), the active one pressed, the name and key in the tooltip; and the tool keys (B pencil,
 * E eraser, G fill, I eyedropper, L line, R rectangle, O ellipse, K curve, P polygon, D filled contour, M select,
 * Q lasso, W magic wand, V move).
 *
 * @module
 */
import { element, iconButton } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'
import type { ToolName } from '@/webview/paint/tools/tool-options'
import { tip } from '@/webview/paint/tooltip'

/** One tool: its name, icon (the same), English label and key. */
type ToolEntry = readonly [ToolName, string, string]

const GROUPS: readonly (readonly ToolEntry[])[] = [
  [['pencil', 'Pencil', 'B'], ['eraser', 'Eraser', 'E'], ['fill', 'Fill', 'G'], ['eyedropper', 'Eyedropper', 'I']],
  [['line', 'Line', 'L'], ['rectangle', 'Rectangle', 'R'], ['ellipse', 'Ellipse', 'O'], ['curve', 'Curve', 'K'], ['polygon', 'Polygon', 'P'], ['contour', 'Filled contour', 'D']],
  [['select', 'Select', 'M'], ['lasso', 'Lasso', 'Q'], ['wand', 'Magic wand', 'W'], ['move', 'Move', 'V']]
]

/** Draws the tool bar and listens to the tool keys. */
export class ToolsBar {
  /**
   * Creates the bar.
   *
   * @param state - The editor state.
   * @param root - The bar's element.
   * @param cancel - Forgets a shape in progress when the tool changes.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement, private readonly cancel: () => void) {
    window.addEventListener('keydown', (event: KeyboardEvent) => { this.key(event) })
  }

  /** Draws the bar again. */
  public draw(): void {
    this.root.replaceChildren(...GROUPS.map((group: readonly ToolEntry[]) => element('div', { className: 'group' }, group.map(([tool, label, key]) => iconButton({
      icon: tool, title: tip(this.state, label, key), active: tool === this.state.tool, onClick: () => { this.choose(tool) }
    })))))
  }

  private choose(tool: ToolName): void {
    this.cancel()
    this.state.tool = tool
    this.state.changed()
  }

  private key(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey || event.altKey) return
    const tool: ToolName | undefined = GROUPS.flat().find(([, , key]) => `Key${key}` === event.code)?.[0]
    if (tool !== undefined) this.choose(tool)
  }
}
