/**
 * The floating pixels of the Paint webview: dropping them back as one patch, pasting the clipboard as floating
 * pixels, and transforming the selected pixels in place (flip, rotate, scale, Scale2x).
 *
 * @module
 */
import { IndexedImages } from '../../domain/model/paint/indexed-image.model'
import { Selections } from '../../domain/model/paint/selection.model'
import { Sprites } from '../../domain/model/paint/sprite.model'
import { SpriteStructure } from '../../domain/model/paint/sprite-structure.model'
import { Transforms } from '../../domain/model/paint/transform.model'
import type { IndexedImage } from '../../domain/model/paint/indexed-image.model'
import type { PixelMask } from '../../domain/model/paint/selection.model'
import type { CelPosition, Sprite } from '../../domain/model/paint/sprite.model'
import type { FloatingPixels } from '../../domain/model/paint/transform.model'
import type { EditorState, Float } from './editor.state'

/** Acts on floating pixels. */
export class FloatActions {
  /**
   * Drops the floating pixels onto their cel as one patch; the selection follows them.
   *
   * @param state - The editor state.
   */
  public static drop(state: EditorState): void {
    const [sprite, floating] = [state.sprite, state.floating]
    if (sprite === null || floating === null) return
    state.floating = null
    const image: IndexedImage = Sprites.drawable(sprite, floating.at).image
    Transforms.drop(image, floating.pixels)
    state.selection = FloatActions.maskOf(sprite, floating.pixels)
    state.commit(SpriteStructure.patch(floating.at, { x: 0, y: 0, width: sprite.width, height: sprite.height }, { before: floating.before, after: image }), true)
  }

  /**
   * Pastes the clipboard as floating pixels at the selection's corner (or the canvas's), for the move tool.
   *
   * @param state - The editor state.
   */
  public static paste(state: EditorState): void {
    const [sprite, clipboard] = [state.sprite, state.clipboard]
    if (sprite === null || clipboard === null || !state.editable) return
    FloatActions.drop(state)
    const at: CelPosition = { layer: state.layer, frame: state.frame }
    const before: IndexedImage = IndexedImages.clone(Sprites.drawable(sprite, at).image)
    const corner: { readonly x: number, readonly y: number } = FloatActions.corner(state.selection)
    state.floating = { pixels: { image: IndexedImages.clone(clipboard), x: corner.x, y: corner.y }, at, before }
    state.tool = 'move'
    state.changed()
  }

  /**
   * Transforms the selected pixels (or the floating ones) in place: they are lifted, changed, and dropped where their
   * top-left corner was.
   *
   * @param state - The editor state.
   * @param change - What happens to the pixels.
   */
  public static transform(state: EditorState, change: (image: IndexedImage) => IndexedImage): void {
    const floating: Float | null = state.floating ?? FloatActions.liftSelection(state)
    if (floating === null) return
    floating.pixels = { ...floating.pixels, image: change(floating.pixels.image) }
    state.floating = floating
    FloatActions.drop(state)
  }

  private static corner(selection: PixelMask | null): { readonly x: number, readonly y: number } {
    const bounds = selection === null ? null : Selections.bounds(selection)
    return { x: bounds?.x ?? 0, y: bounds?.y ?? 0 }
  }

  private static liftSelection(state: EditorState): Float | null {
    const sprite: Sprite | null = state.sprite
    if (sprite === null || !state.editable) return null
    const at: CelPosition = { layer: state.layer, frame: state.frame }
    const image: IndexedImage = Sprites.drawable(sprite, at).image
    const mask: PixelMask = state.selection ?? { width: sprite.width, height: sprite.height, bits: new Uint8Array(sprite.width * sprite.height).fill(1) }
    const before: IndexedImage = IndexedImages.clone(image)
    const pixels: FloatingPixels | null = Transforms.lift(image, mask, true)
    return pixels === null ? null : { pixels, at, before }
  }

  private static maskOf(sprite: Sprite, pixels: FloatingPixels): PixelMask | null {
    const bits: Uint8Array = new Uint8Array(sprite.width * sprite.height)
    pixels.image.pixels.forEach((index: number, offset: number) => {
      const [x, y] = [pixels.x + (offset % pixels.image.width), pixels.y + Math.floor(offset / pixels.image.width)]
      if (index !== 0 && x >= 0 && y >= 0 && x < sprite.width && y < sprite.height) bits[y * sprite.width + x] = 1
    })
    const mask: PixelMask = { width: sprite.width, height: sprite.height, bits }
    return Selections.bounds(mask) === null ? null : mask
  }
}
