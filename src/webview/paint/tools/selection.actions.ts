/**
 * The selection commands of the Paint webview: Copy, Cut, Delete, Deselect, Brush from Selection, Mask by Color,
 * Replace Color, Autocrop, Crop to Selection, New Sprite from Selection and Selection as Grid.
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { Selections } from '@/domain/model/paint/editor/selection.model'
import { SpriteOps } from '@/domain/model/paint/editor/sprite-ops.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import { Transforms } from '@/domain/model/paint/editor/transform.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PixelMask } from '@/domain/model/paint/editor/selection.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { SpriteEdit } from '@/domain/model/paint/sprite/sprite-edit.model'
import type { EditorState } from '@/webview/paint/editor.state'
import { FloatActions } from '@/webview/paint/tools/float.actions'

/** Runs the selection commands. */
export class SelectionActions {
  /**
   * Copies the selected pixels of the cel (all of it without a selection) to the clipboard.
   *
   * @param state - The editor state.
   */
  public static copy(state: EditorState): void {
    const [sprite, image] = [state.sprite, SelectionActions.image(state)]
    if (sprite === null || image === null) return
    state.clipboard = Transforms.lift(PixelImages.clone(image), SelectionActions.mask(state, sprite), false)?.image ?? null
  }

  /**
   * Copies the selected pixels and clears them.
   *
   * @param state - The editor state.
   */
  public static cut(state: EditorState): void {
    SelectionActions.copy(state)
    SelectionActions.clear(state)
  }

  /**
   * Clears the selected pixels (transparent).
   *
   * @param state - The editor state.
   */
  public static clear(state: EditorState): void {
    FloatActions.transform(state, (image: PixelImage) => PixelImages.create(image.width, image.height))
  }

  /**
   * Drops the selection (and drops floating pixels where they are).
   *
   * @param state - The editor state.
   */
  public static deselect(state: EditorState): void {
    FloatActions.drop(state)
    state.selection = null
    state.changed()
  }

  /**
   * Makes the selected pixels the brush; without a selection the round or square brush comes back.
   *
   * @param state - The editor state.
   */
  public static brushFromSelection(state: EditorState): void {
    const [sprite, image] = [state.sprite, SelectionActions.image(state)]
    state.brushImage = sprite === null || image === null || state.selection === null ? null : Transforms.lift(PixelImages.clone(image), state.selection, false)?.image ?? null
    state.changed()
  }

  /**
   * Selects every pixel of the primary color on the cel.
   *
   * @param state - The editor state.
   */
  public static maskByColor(state: EditorState): void {
    const image: PixelImage | null = SelectionActions.image(state)
    if (image === null) return
    const index: number = image.pixels.indexOf(state.primary)
    const at: { x: number, y: number } = index < 0 ? { x: -1, y: -1 } : { x: index % image.width, y: Math.floor(index / image.width) }
    state.selection = index < 0 ? null : Selections.wand(image, at, true)
    state.changed()
  }

  /**
   * Replaces the primary color with the secondary one: in the selection of the cel, or everywhere.
   *
   * @param state - The editor state.
   * @param everywhere - `true` for every layer and frame.
   */
  public static replaceColor(state: EditorState, everywhere: boolean): void {
    const sprite: Sprite | null = state.sprite
    if (sprite === null) return
    SelectionActions.commit(state, SpriteOps.replaceColor(sprite, { from: state.primary, to: state.secondary }, { at: { layer: state.layer, frame: state.frame }, mask: state.selection, everywhere }))
  }

  /**
   * Crops the sprite: to the selection, or (Autocrop) to what is drawn.
   *
   * @param state - The editor state.
   * @param toSelection - `true` for the selection's bounds, `false` for the content's.
   */
  public static crop(state: EditorState, toSelection: boolean): void {
    const sprite: Sprite | null = state.sprite
    if (sprite === null) return
    const rect: PixelRect | null = toSelection ? (state.selection === null ? null : Selections.bounds(state.selection)) : SpriteOps.contentBounds(sprite)
    state.selection = null
    SelectionActions.commit(state, rect === null ? null : SpriteOps.crop(sprite, rect))
  }

  /**
   * Asks the host to save the selection of the current frame as a new sprite.
   *
   * @param state - The editor state.
   */
  public static newSprite(state: EditorState): void {
    const sprite: Sprite | null = state.sprite
    const rect: PixelRect | null = state.selection === null ? null : Selections.bounds(state.selection)
    if (sprite !== null && rect !== null) state.send({ kind: 'newSprite', sprite: SpriteOps.extract(sprite, rect, state.frame) })
  }

  /**
   * Makes the selection's bounds the tile grid.
   *
   * @param state - The editor state.
   */
  public static selectionAsGrid(state: EditorState): void {
    const sprite: Sprite | null = state.sprite
    const rect: PixelRect | null = state.selection === null ? null : Selections.bounds(state.selection)
    if (sprite !== null && rect !== null) SelectionActions.commit(state, { kind: 'grid', before: sprite.grid, after: rect })
  }

  private static commit(state: EditorState, edit: SpriteEdit | null): void {
    if (edit === null) state.changed()
    else state.commit(edit, false)
  }

  private static image(state: EditorState): PixelImage | null {
    return state.sprite === null ? null : Sprites.imageCel(state.sprite, state.layer, state.frame)?.image ?? null
  }

  private static mask(state: EditorState, sprite: Sprite): PixelMask {
    return state.selection ?? { width: sprite.width, height: sprite.height, bits: new Uint8Array(sprite.width * sprite.height).fill(1) }
  }
}
