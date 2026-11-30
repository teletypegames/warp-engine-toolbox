/**
 * The tool options bar of the Paint webview: filled shapes, the ink (paint, dither with its level, shading along the
 * palette from the primary to the secondary color), pixel-perfect, the symmetry axes, the tiled mode and snapping to
 * the grid.
 *
 * @module
 */
import type { InkKind } from '../../domain/model/paint/ink.model'
import { element } from './dom'
import type { EditorState } from './editor.state'
import type { ToolOptions } from './tool-options'

type Flag = 'filled' | 'pixelPerfect' | 'mirrorX' | 'mirrorY' | 'tileX' | 'tileY' | 'snap'

const FLAGS: readonly (readonly [Flag, string])[] = [
  ['filled', 'Filled'], ['pixelPerfect', 'Pixel-perfect'], ['mirrorX', 'Mirror X'], ['mirrorY', 'Mirror Y'], ['tileX', 'Tile X'], ['tileY', 'Tile Y'], ['snap', 'Snap to grid']
]

const INKS: readonly (readonly [InkKind, string])[] = [['paint', 'Paint'], ['dither', 'Dither'], ['shading', 'Shading']]

/** Draws the options bar. */
export class OptionsView {
  /**
   * Creates the bar.
   *
   * @param state - The editor state.
   * @param root - The bar's element.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement) {}

  /** Draws the bar again. */
  public draw(): void {
    const flags: HTMLElement[] = FLAGS.map(([flag, label]) => this.flag(flag, label))
    this.root.replaceChildren(this.ink(), ...(this.state.options.ink === 'dither' ? [this.level()] : []), ...flags)
  }

  private flag(flag: Flag, label: string): HTMLElement {
    const box: HTMLInputElement = element('input', { attributes: { type: 'checkbox' } })
    box.checked = this.state.options[flag]
    box.addEventListener('change', () => { this.set({ [flag]: box.checked }) })
    return element('label', {}, [box, document.createTextNode(` ${this.state.text(label)}`)])
  }

  private ink(): HTMLElement {
    const select: HTMLSelectElement = element('select', {}, INKS.map(([ink, label]) => element('option', { text: this.state.text(label), attributes: { value: ink } })))
    select.value = this.state.options.ink
    select.addEventListener('change', () => { this.set({ ink: INKS.find(([ink]) => ink === select.value)?.[0] ?? 'paint' }) })
    return element('label', { text: `${this.state.text('Ink')} ` }, [select])
  }

  private level(): HTMLElement {
    const range: HTMLInputElement = element('input', { attributes: { type: 'range', min: '0', max: '16', value: String(this.state.options.ditherLevel) } })
    range.addEventListener('change', () => { this.set({ ditherLevel: Number(range.value) }) })
    return element('label', { text: `${this.state.text('Dither level')} ` }, [range])
  }

  private set(changes: Partial<ToolOptions>): void {
    this.state.options = { ...this.state.options, ...changes }
    this.state.changed()
  }
}
