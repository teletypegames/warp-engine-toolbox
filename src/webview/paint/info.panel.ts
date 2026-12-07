/**
 * The Info panel of the Paint webview: the sprite's profile, preset, palette and shared color set, and its export
 * settings from the project's `we.paint.json` (target and form, or for a TIC-80 sprite its cart, place and `spr()` id, a sheet's frames per row, padding and extrusion, and
 * how many tiles a character set exports) and its size,
 * with *Change export…*, *Canvas Size…* and *Sprite Size…* (on a platform that allows any size) and
 * *Remove Background…*.
 *
 * @module
 */
import type { InfoMessage, SpriteCommand, Tic80Info } from '@/domain/model/paint/editor/sprite-message.model'
import { element } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'
import { tip } from '@/webview/paint/tooltip'

const SHEET_KEYS: readonly (readonly [string, string])[] = [['columns', 'Columns'], ['padding', 'Padding'], ['extrude', 'Extrude'], ['layers', 'Layers'], ['count', 'Tiles']]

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
    const sprite = this.state.sprite
    rows.unshift(this.row('Size', `${String(sprite.width)}×${String(sprite.height)}`))
    const change: HTMLButtonElement = this.button('Change export…', () => { this.state.send({ kind: 'changeExport' }) }, info.changeable)
    this.root.replaceChildren(element('h2', { text: this.state.text('Info') }), element('dl', { className: 'info' }, rows), element('div', { className: 'buttons' }, [change, ...this.commands(info)]))
  }

  private commands(info: InfoMessage): HTMLButtonElement[] {
    const run = (command: SpriteCommand): void => { this.state.send({ kind: 'runCommand', command }) }
    return [
      ...(info.resizable ? [this.button('Canvas Size…', () => { run('canvasSize') }, true), this.button('Sprite Size…', () => { run('spriteSize') }, true)] : []),
      this.button('Remove Background…', () => { run('removeBackground') }, true)
    ]
  }

  private button(label: string, onClick: () => void, enabled: boolean): HTMLButtonElement {
    const button: HTMLButtonElement = element('button', { text: this.state.text(label), title: tip(this.state, label), onClick })
    button.disabled = !enabled || !this.state.editable
    return button
  }

  private exportRows(info: InfoMessage): HTMLElement[] {
    if (info.tic80 !== null) return this.cartRows(info.tic80)
    const entry = info.export
    if (entry === null) return [this.row('Export', this.state.text('No export yet'))]
    const target: string = [entry['path'], entry['wrapper']].filter((value) => value !== undefined).map(String).join(' · ')
    const sheet: HTMLElement[] = SHEET_KEYS.flatMap(([key, label]) => (entry[key] === undefined ? [] : [this.row(label, String(entry[key]))]))
    return [this.row('Export', target === '' ? this.state.text('No export yet') : target), ...sheet]
  }

  private cartRows(cart: Tic80Info): HTMLElement[] {
    const target: string = cart.exported && cart.cart !== null ? cart.cart : this.state.text('No export yet')
    return [this.row('Export', target), this.row('Place', cart.place), this.row('spr()', String(cart.spr))]
  }

  private row(label: string, value: string | null): HTMLElement {
    return element('div', { className: 'row' }, [element('dt', { text: this.state.text(label) }), element('dd', { text: value ?? '—' })])
  }
}
