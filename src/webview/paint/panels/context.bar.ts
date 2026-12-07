/**
 * The context bar of the Paint webview, at the top as LibreSprite's context bar and Pixelorama's tool options: the
 * current tool's name and only its settings — the brush, the ink, filled shapes, pixel-perfect, the selection commands
 * — then the switches every tool shares (mirror, tile, snap, the grid, the checkerboard and the guides shown) and the zoom.
 *
 * @module
 */
import { PixelTools } from '@/domain/model/paint/editor/pixel-tools.model'
import type { InkKind } from '@/domain/model/paint/editor/ink.model'
import { SELECTION_ACTIONS } from '@/webview/paint/actions.view'
import type { ActionEntry } from '@/webview/paint/actions.view'
import { element, icon, iconButton } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'
import type { ToolName, ToolOptions } from '@/webview/paint/tools/tool-options'
import { tip } from '@/webview/paint/tooltip'

const BRUSH: readonly ToolName[] = ['pencil', 'eraser', 'line', 'rectangle', 'ellipse', 'curve', 'polygon']
const INK: readonly ToolName[] = ['pencil', 'line', 'rectangle', 'ellipse', 'curve', 'polygon', 'contour']
const FILLED: readonly ToolName[] = ['rectangle', 'ellipse', 'polygon']
const SELECTING: readonly ToolName[] = ['select', 'lasso', 'wand', 'move']
const NAMES: Readonly<Record<ToolName, string>> = {
  pencil: 'Pencil', eraser: 'Eraser', fill: 'Fill', eyedropper: 'Eyedropper', line: 'Line', rectangle: 'Rectangle', ellipse: 'Ellipse', curve: 'Curve',
  polygon: 'Polygon', contour: 'Filled contour', select: 'Select', lasso: 'Lasso', wand: 'Magic wand', move: 'Move'
}
const INKS: readonly (readonly [InkKind, string])[] = [['paint', 'Paint'], ['dither', 'Dither'], ['shading', 'Shading']]
const ACTION_KEYS: Readonly<Record<string, string>> = { 'Copy': 'Ctrl/⌘+C', 'Cut': 'Ctrl/⌘+X', 'Paste': 'Ctrl/⌘+V', 'Delete': 'Delete', 'Deselect': 'Ctrl/⌘+D' }
type Flag = 'mirrorX' | 'mirrorY' | 'tileX' | 'tileY' | 'snap' | 'grid' | 'checker' | 'guides'
const SWITCHES: readonly (readonly [Flag, string, string])[] = [
  ['mirrorX', 'mirror-x', 'Mirror X'], ['mirrorY', 'mirror-y', 'Mirror Y'], ['tileX', 'tile-x', 'Tile X'], ['tileY', 'tile-y', 'Tile Y'], ['snap', 'snap', 'Snap to grid'],
  ['grid', 'grid', 'Show grid'], ['checker', 'checker', 'Show transparency checkerboard'], ['guides', 'guides', 'Show the project\'s guides']
]

/** Draws the context bar. */
export class ContextBar {
  /**
   * Creates the bar.
   *
   * @param state - The editor state.
   * @param root - The bar's element.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement) {
    window.addEventListener('keydown', (event: KeyboardEvent) => { this.key(event) })
  }

  /** Draws the bar again, with the current tool's settings. */
  public draw(): void {
    const tool: ToolName = this.state.tool
    const parts: HTMLElement[] = [
      element('span', { className: 'tool-name', text: this.state.text(NAMES[tool]) }),
      ...(BRUSH.includes(tool) ? [this.brush()] : []),
      ...(INK.includes(tool) ? [this.ink(tool)] : []),
      ...(FILLED.includes(tool) ? [this.toggle('filled', 'filled', 'Filled')] : []),
      ...(SELECTING.includes(tool) || this.state.selection !== null ? [this.actions()] : [])
    ]
    this.root.replaceChildren(...parts, element('span', { className: 'spacer' }), this.layout(), this.switches(), this.zoom(), this.export())
  }

  private brush(): HTMLElement {
    const size: HTMLInputElement = element('input', { title: tip(this.state, 'Brush'), attributes: { type: 'number', min: '1', max: String(PixelTools.MAX_BRUSH), value: String(this.state.brush.size) } })
    size.addEventListener('change', () => { this.resize(Number(size.value)) })
    const round: boolean = this.state.brush.shape === 'circle'
    const custom: HTMLElement[] = this.state.brushImage === null ? [] : [iconButton({ icon: 'brush', title: tip(this.state, 'Custom brush'), active: true, onClick: () => { this.state.brushImage = null; this.state.changed() } })]
    return element('div', { className: 'section' }, [
      element('label', { title: tip(this.state, 'Brush') }, [icon('pencil'), size]),
      iconButton({ icon: 'rectangle', title: tip(this.state, 'Square'), active: !round, onClick: () => { this.shape('square') } }),
      iconButton({ icon: 'ellipse', title: tip(this.state, 'Round'), active: round, onClick: () => { this.shape('circle') } }), ...custom
    ])
  }

  private ink(tool: ToolName): HTMLElement {
    const select: HTMLSelectElement = element('select', { title: tip(this.state, 'Ink') }, INKS.map(([ink, label]) => element('option', { text: this.state.text(label), attributes: { value: ink } })))
    select.value = this.state.options.ink
    select.addEventListener('change', () => { this.set({ ink: INKS.find(([ink]) => ink === select.value)?.[0] ?? 'paint' }) })
    const level: HTMLElement[] = this.state.options.ink === 'dither' ? [this.level()] : []
    const perfect: HTMLElement[] = tool === 'pencil' ? [this.toggle('pixelPerfect', 'pixel-perfect', 'Pixel-perfect')] : []
    return element('div', { className: 'section' }, [select, ...level, ...perfect])
  }

  private level(): HTMLElement {
    const range: HTMLInputElement = element('input', { title: tip(this.state, 'Dither level'), attributes: { type: 'range', min: '0', max: '16', value: String(this.state.options.ditherLevel) } })
    range.addEventListener('change', () => { this.set({ ditherLevel: Number(range.value) }) })
    return range
  }

  private actions(): HTMLElement {
    return element('div', { className: 'section' }, SELECTION_ACTIONS.map(([label, name, action]: ActionEntry) => iconButton({
      icon: name, title: tip(this.state, label, ACTION_KEYS[label]), disabled: !this.state.editable, onClick: (event: MouseEvent) => { action(this.state, event) }
    })))
  }

  private layout(): HTMLElement {
    const on: boolean = this.state.animation.timeline
    return element('div', { className: 'section' }, [iconButton({ icon: 'film', title: tip(this.state, 'Animation'), active: on, onClick: () => {
      this.state.animation = { ...this.state.animation, timeline: !on }
      this.state.changed()
    } })])
  }

  private export(): HTMLElement {
    const button: HTMLButtonElement = element('button', { className: 'primary export', title: tip(this.state, 'Export'), onClick: () => { this.state.send({ kind: 'runCommand', command: 'export' }) } }, [icon('export'), element('span', { text: this.state.text('Export') })])
    button.disabled = this.state.sprite === null
    return button
  }

  private switches(): HTMLElement {
    return element('div', { className: 'section' }, SWITCHES.map(([flag, name, label]) => this.toggle(flag, name, label)))
  }

  private toggle(flag: 'filled' | 'pixelPerfect' | Flag, name: string, label: string): HTMLButtonElement {
    return iconButton({ icon: name, title: tip(this.state, label), active: this.state.options[flag], onClick: () => { this.flip(flag) } })
  }

  private flip(flag: 'filled' | 'pixelPerfect' | Flag): void {
    const on = !this.state.options[flag]
    this.set({ [flag]: on })
    if (flag === 'grid' || flag === 'checker' || flag === 'guides') this.state.send({ kind: 'viewSwitch', name: flag, on })
  }

  private zoom(): HTMLElement {
    const step = (factor: number): void => {
      this.state.zoom = Math.min(64, Math.max(1, this.state.zoom * factor))
      this.state.changed()
    }
    return element('div', { className: 'section' }, [
      iconButton({ icon: 'remove', title: tip(this.state, 'Zoom out'), onClick: () => { step(0.5) } }),
      element('span', { className: 'zoom', text: `${String(this.state.zoom * 100)}%` }),
      iconButton({ icon: 'add', title: tip(this.state, 'Zoom in'), onClick: () => { step(2) } })
    ])
  }

  private shape(shape: 'square' | 'circle'): void {
    this.state.brush = { ...this.state.brush, shape }
    this.state.changed()
  }

  private resize(size: number): void {
    this.state.brush = { ...this.state.brush, size: Math.min(PixelTools.MAX_BRUSH, Math.max(1, Math.round(size) || 1)) }
    this.state.changed()
  }

  private set(changes: Partial<ToolOptions>): void {
    this.state.options = { ...this.state.options, ...changes }
    this.state.changed()
  }

  private key(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey) return
    if (event.key === '[' || event.key === ']') this.resize(this.state.brush.size + (event.key === ']' ? 1 : -1))
  }
}
