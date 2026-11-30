/**
 * The commands bar of the Paint webview and its keys: Ctrl+C copy, Ctrl+X cut, Ctrl+V paste, Delete clear,
 * Ctrl+D deselect, Enter drop the moved pixels, Escape forget a shape in progress.
 *
 * @module
 */
import { Transforms } from '../../domain/model/paint/transform.model'
import type { IndexedImage } from '../../domain/model/paint/indexed-image.model'
import { element } from './dom'
import type { EditorState } from './editor.state'
import { FloatActions } from './float.actions'
import { SelectionActions } from './selection.actions'

type Action = (state: EditorState, event: MouseEvent) => void

const transform = (change: (image: IndexedImage) => IndexedImage): Action => (state: EditorState): void => { FloatActions.transform(state, change) }

const ACTIONS: readonly (readonly [string, Action])[] = [
  ['Copy', (state: EditorState): void => { SelectionActions.copy(state) }],
  ['Cut', (state: EditorState): void => { SelectionActions.cut(state) }],
  ['Paste', (state: EditorState): void => { FloatActions.paste(state) }],
  ['Delete', (state: EditorState): void => { SelectionActions.clear(state) }],
  ['Deselect', (state: EditorState): void => { SelectionActions.deselect(state) }],
  ['Flip horizontally', transform((image: IndexedImage) => Transforms.flipX(image))],
  ['Flip vertically', transform((image: IndexedImage) => Transforms.flipY(image))],
  ['Rotate 90°', transform((image: IndexedImage) => Transforms.rotate(image))],
  ['Scale ×2', transform((image: IndexedImage) => Transforms.scale(image, 2))],
  ['Scale2x', transform((image: IndexedImage) => Transforms.scale2x(image))],
  ['Brush from selection', (state: EditorState): void => { SelectionActions.brushFromSelection(state) }],
  ['Mask by Color', (state: EditorState): void => { SelectionActions.maskByColor(state) }],
  ['Replace Color', (state: EditorState, event: MouseEvent): void => { SelectionActions.replaceColor(state, event.shiftKey) }],
  ['Autocrop', (state: EditorState): void => { SelectionActions.crop(state, false) }],
  ['Crop to selection', (state: EditorState): void => { SelectionActions.crop(state, true) }],
  ['New sprite from selection', (state: EditorState): void => { SelectionActions.newSprite(state) }],
  ['Selection as grid', (state: EditorState): void => { SelectionActions.selectionAsGrid(state) }]
]

type KeyAction = (state: EditorState) => void

const COMMAND_KEYS: ReadonlyMap<string, KeyAction> = new Map<string, KeyAction>([
  ['KeyC', (state: EditorState): void => { SelectionActions.copy(state) }],
  ['KeyX', (state: EditorState): void => { SelectionActions.cut(state) }],
  ['KeyV', (state: EditorState): void => { FloatActions.paste(state) }],
  ['KeyD', (state: EditorState): void => { SelectionActions.deselect(state) }]
])

const PLAIN_KEYS: ReadonlyMap<string, KeyAction> = new Map<string, KeyAction>([
  ['Delete', (state: EditorState): void => { SelectionActions.clear(state) }],
  ['Backspace', (state: EditorState): void => { SelectionActions.clear(state) }],
  ['Enter', (state: EditorState): void => { FloatActions.drop(state) }],
  ['Escape', (): void => undefined]
])

/** Draws the commands bar and listens to the command keys. */
export class ActionsView {
  /**
   * Creates the bar.
   *
   * @param state - The editor state.
   * @param root - The bar's element.
   * @param cancel - Forgets a shape in progress (Escape).
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement, private readonly cancel: () => void) {
    window.addEventListener('keydown', (event: KeyboardEvent) => { this.key(event) })
  }

  /** Draws the bar again; it shows only for an editable sprite. */
  public draw(): void {
    this.root.hidden = this.state.sprite === null || !this.state.editable
    this.root.replaceChildren(...ACTIONS.map(([label, action]) => element('button', {
      text: this.state.text(label), title: label === 'Replace Color' ? this.state.text('Replace Color (Shift: every layer and frame)') : this.state.text(label),
      onClick: (event: MouseEvent) => { action(this.state, event) }
    })))
  }

  private key(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement) return
    const command: boolean = event.ctrlKey || event.metaKey
    const run: ((state: EditorState) => void) | undefined = (command ? COMMAND_KEYS : PLAIN_KEYS).get(event.code)
    if (run === undefined) return
    event.preventDefault()
    if (!command && event.code === 'Escape') this.cancel()
    else run(this.state)
  }
}
