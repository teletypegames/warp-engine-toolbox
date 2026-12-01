/**
 * The Info panel of the Paint webview: the sprite's profile, preset, palette and shared color set, and its export
 * settings from the project's `we.paint.json` (target and form, a sheet's frames per row, padding and extrusion, and
 * how many tiles a character set exports),
 * with *Change export…*.
 *
 * @module
 */
import type { InfoMessage } from '../../domain/model/paint/sprite-message.model'
import { element } from './dom'
import type { EditorState } from './editor.state'

const SHEET_KEYS: readonly (readonly [string, string])[] = [['columns', 'Columns'], ['padding', 'Padding'], ['extrude', 'Extrude'], ['count', 'Tiles']]

/** Draws the Info panel from what the host sent. */
export class InfoPanel {
  private info: InfoMessage | null

  /**
   * Creates the panel.
   *
   * @param state - The editor state (texts, whether the sprite can be edited, the messages to the host).
   * @param root - The panel's element.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement) {
    this.info = null
  }

  /**
   * Takes the host's info and draws the panel.
   *
   * @param info - What the host sent.
   */
  public show(info: InfoMessage): void {
    this.info = info
    this.draw()
  }

  /** Draws the panel again; empty until the host sent the info, or without a sprite. */
  public draw(): void {
    const info: InfoMessage | null = this.info
    if (info === null || this.state.sprite === null) {
      this.root.replaceChildren()
      return
    }
    const rows: HTMLElement[] = [
      this.row('Profile', info.profile), this.row('Preset', info.preset), this.row('Palette', info.palette),
      ...(info.colorSet === null ? [] : [this.row('Color set', info.colorSet)]), ...this.exportRows(info)
    ]
    const change: HTMLButtonElement = element('button', { text: this.state.text('Change export…'), onClick: () => { this.state.send({ kind: 'changeExport' }) } })
    change.disabled = !info.changeable || !this.state.editable
    this.root.replaceChildren(element('h2', { text: this.state.text('Info') }), element('dl', { className: 'info' }, rows), element('div', { className: 'buttons' }, [change]))
  }

  private exportRows(info: InfoMessage): HTMLElement[] {
    const entry = info.export
    if (entry === null) return [this.row('Export', this.state.text('No export yet'))]
    const target: string = [entry['path'], entry['wrapper']].filter((value) => value !== undefined).map(String).join(' · ')
    const sheet: HTMLElement[] = SHEET_KEYS.flatMap(([key, label]) => (entry[key] === undefined ? [] : [this.row(label, String(entry[key]))]))
    return [this.row('Export', target === '' ? this.state.text('No export yet') : target), ...sheet]
  }

  private row(label: string, value: string | null): HTMLElement {
    return element('div', { className: 'row' }, [element('dt', { text: this.state.text(label) }), element('dd', { text: value ?? '—' })])
  }
}
