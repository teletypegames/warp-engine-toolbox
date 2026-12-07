/**
 * The selection commands of the Paint webview with their icons, for the context bar, and their keys: Ctrl+C copy,
 * Ctrl+X cut, Ctrl+V paste, Delete clear, Ctrl+D deselect, Enter drop the moved pixels, Escape forget a shape in
 * progress.
 *
 * @module
 */
import { Transforms } from '@/domain/model/paint/editor/transform.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { EditorState } from '@/webview/paint/editor.state'
import { FloatActions } from '@/webview/paint/tools/float.actions'
import { SelectionActions } from '@/webview/paint/tools/selection.actions'

/** A command run from the context bar. */
export type Action = (state: EditorState, event: MouseEvent) => void

/** A selection command: its English label, its icon, the command. */
export type ActionEntry = readonly [string, string, Action]

const transform = (change: (image: PixelImage) => PixelImage): Action => (state: EditorState): void => { FloatActions.transform(state, change) }

/** The selection commands, in the order the context bar shows them. */
export const SELECTION_ACTIONS: readonly ActionEntry[] = [
  ['Copy', 'copy', (state: EditorState): void => { SelectionActions.copy(state) }],
  ['Cut', 'cut', (state: EditorState): void => { SelectionActions.cut(state) }],
  ['Paste', 'paste', (state: EditorState): void => { FloatActions.paste(state) }],
  ['Delete', 'delete', (state: EditorState): void => { SelectionActions.clear(state) }],
  ['Deselect', 'deselect', (state: EditorState): void => { SelectionActions.deselect(state) }],
  ['Flip horizontally', 'flip-h', transform((image: PixelImage) => Transforms.flipX(image))],
  ['Flip vertically', 'flip-v', transform((image: PixelImage) => Transforms.flipY(image))],
  ['Rotate 90°', 'rotate', transform((image: PixelImage) => Transforms.rotate(image))],
  ['Scale ×2', 'scale', transform((image: PixelImage) => Transforms.scale(image, 2))],
  ['Scale2x', 'scale2x', transform((image: PixelImage) => Transforms.scale2x(image))],
  ['Brush from selection', 'brush', (state: EditorState): void => { SelectionActions.brushFromSelection(state) }],
  ['Mask by Color', 'mask-color', (state: EditorState): void => { SelectionActions.maskByColor(state) }],
  ['Replace Color (Shift: every layer and frame)', 'replace-color', (state: EditorState, event: MouseEvent): void => { SelectionActions.replaceColor(state, event.shiftKey) }],
  ['Autocrop', 'autocrop', (state: EditorState): void => { SelectionActions.crop(state, false) }],
  ['Crop to selection', 'crop', (state: EditorState): void => { SelectionActions.crop(state, true) }],
  ['New sprite from selection', 'new-sprite', (state: EditorState): void => { SelectionActions.newSprite(state) }],
  ['Selection as grid', 'grid', (state: EditorState): void => { SelectionActions.selectionAsGrid(state) }]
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
  ['KeyX', (state: EditorState): void => { [state.primary, state.secondary] = [state.secondary, state.primary]; state.changed() }]
])

/** Listens to the command keys. */
export class ActionKeys {
  /**
   * Starts listening.
   *
   * @param state - The editor state.
   * @param cancel - Forgets a shape in progress (Escape).
   */
  public constructor(private readonly state: EditorState, private readonly cancel: () => void) {
    window.addEventListener('keydown', (event: KeyboardEvent) => { this.key(event) })
  }

  private key(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement) return
    if (event.code === 'Escape') {
      this.cancel()
      return
    }
    const command: boolean = event.ctrlKey || event.metaKey
    const run: KeyAction | undefined = (command ? COMMAND_KEYS : PLAIN_KEYS).get(event.code)
    if (run === undefined || (!command && event.altKey)) return
    event.preventDefault()
    run(this.state)
  }
}
