/**
 * Applying and reverting the {@link domain/model/paint/sprite/sprite-edit.model!SpriteEdit}s on a sprite: the one piece of
 * code both the webview and the extension host run, so the two copies of a sprite never drift apart.
 *
 * @module
 */
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { CelPosition, Sprite, SpriteCel } from '@/domain/model/paint/sprite/sprite.model'
import type {
  BatchEdit, CelEdit, GridEdit, PropertiesEdit, FrameEdit, FramePropertiesEdit, LayerEdit, LayerPropertiesEdit, PaletteEdit, PixelPatch, ResizeEdit, SpriteEdit, TagEdit
} from '@/domain/model/paint/sprite/sprite-edit.model'

type Handler<TEdit> = (sprite: Sprite, edit: TEdit, forward: boolean) => void

type Cel = SpriteCel<PixelImage> | null

/** Runs the edits on a sprite, in place. */
export class SpriteEdits {
  private static readonly HANDLERS: { [K in SpriteEdit['kind']]: Handler<Extract<SpriteEdit, { kind: K }>> } = {
    pixels: (sprite: Sprite, edit: PixelPatch, forward: boolean): void => { SpriteEdits.patch(sprite, edit, forward) },
    layer: (sprite: Sprite, edit: LayerEdit, forward: boolean): void => { SpriteEdits.layer(sprite, edit, edit.insert === forward) },
    frame: (sprite: Sprite, edit: FrameEdit, forward: boolean): void => { SpriteEdits.frame(sprite, edit, edit.insert === forward) },
    cel: (sprite: Sprite, edit: CelEdit, forward: boolean): void => {
      Sprites.setCel(sprite, edit, forward ? edit.after : edit.before)
    },
    layerProperties: (sprite: Sprite, edit: LayerPropertiesEdit, forward: boolean): void => {
      sprite.layers[edit.index] = { ...(forward ? edit.after : edit.before) }
    },
    frameProperties: (sprite: Sprite, edit: FramePropertiesEdit, forward: boolean): void => {
      sprite.frames[edit.index] = { ...(forward ? edit.after : edit.before) }
    },
    tags: (sprite: Sprite, edit: TagEdit, forward: boolean): void => {
      sprite.tags = (forward ? edit.after : edit.before).map((tag) => ({ ...tag }))
    },
    palette: (sprite: Sprite, edit: PaletteEdit, forward: boolean): void => { sprite.palette = forward ? edit.after : edit.before },
    resize: (sprite: Sprite, edit: ResizeEdit, forward: boolean): void => { SpriteEdits.resize(sprite, edit, forward) },
    grid: (sprite: Sprite, edit: GridEdit, forward: boolean): void => { sprite.grid = forward ? edit.after : edit.before },
    properties: (sprite: Sprite, edit: PropertiesEdit, forward: boolean): void => { sprite.properties = { ...(forward ? edit.after : edit.before) } },
    batch: (sprite: Sprite, edit: BatchEdit, forward: boolean): void => {
      for (const part of forward ? edit.edits : [...edit.edits].reverse()) SpriteEdits.run(sprite, part, forward)
    }
  }

  /**
   * Applies an edit (do, or redo).
   *
   * @param sprite - The sprite, changed in place.
   * @param edit - The edit.
   */
  public static apply(sprite: Sprite, edit: SpriteEdit): void {
    SpriteEdits.run(sprite, edit, true)
  }

  /**
   * Reverts an edit (undo).
   *
   * @param sprite - The sprite, changed in place.
   * @param edit - The edit, the last one applied.
   */
  public static revert(sprite: Sprite, edit: SpriteEdit): void {
    SpriteEdits.run(sprite, edit, false)
  }

  /**
   * Reads the bytes of a rectangle of a cel, for the `before` of a {@link domain/model/paint/sprite/sprite-edit.model!PixelPatch}.
   *
   * @param sprite - The sprite.
   * @param at - The layer and frame (a link is followed).
   * @param rect - The rectangle, inside the canvas.
   * @returns The indexes row by row; transparent where the cel is empty.
   */
  public static read(sprite: Sprite, at: CelPosition, rect: PixelRect): Uint32Array {
    const bytes: Uint32Array = new Uint32Array(rect.width * rect.height)
    const image: PixelImage | undefined = Sprites.imageCel(sprite, at.layer, at.frame)?.image
    if (image === undefined) return bytes
    for (let row = 0; row < rect.height; row++) {
      const start: number = (rect.y + row) * image.width + rect.x
      bytes.set(image.pixels.subarray(start, start + rect.width), row * rect.width)
    }
    return bytes
  }

  private static run(sprite: Sprite, edit: SpriteEdit, forward: boolean): void {
    const handler: Handler<SpriteEdit> = SpriteEdits.HANDLERS[edit.kind] as Handler<SpriteEdit>
    handler(sprite, edit, forward)
  }

  private static patch(sprite: Sprite, edit: PixelPatch, forward: boolean): void {
    const image: PixelImage = Sprites.drawable(sprite, edit).image
    const bytes: Uint32Array = forward ? edit.after : edit.before
    for (let row = 0; row < edit.rect.height; row++) {
      const line: Uint32Array = bytes.subarray(row * edit.rect.width, (row + 1) * edit.rect.width)
      image.pixels.set(line, (edit.rect.y + row) * image.width + edit.rect.x)
    }
  }

  private static layer(sprite: Sprite, edit: LayerEdit, insert: boolean): void {
    if (insert) {
      sprite.layers.splice(edit.index, 0, { ...edit.layer })
      sprite.cels.splice(edit.index, 0, [...edit.cels])
    } else {
      sprite.layers.splice(edit.index, 1)
      sprite.cels.splice(edit.index, 1)
    }
  }

  private static frame(sprite: Sprite, edit: FrameEdit, insert: boolean): void {
    if (insert) {
      SpriteEdits.shiftLinks(sprite, edit.index, 1)
      sprite.frames.splice(edit.index, 0, { ...edit.frame })
      sprite.cels.forEach((row: Cel[], layer: number) => { row.splice(edit.index, 0, edit.cels[layer] ?? null) })
    } else {
      sprite.frames.splice(edit.index, 1)
      sprite.cels.forEach((row: Cel[]) => { row.splice(edit.index, 1) })
      SpriteEdits.shiftLinks(sprite, edit.index, -1)
    }
  }

  private static shiftLinks(sprite: Sprite, from: number, delta: number): void {
    for (const row of sprite.cels) {
      for (const cel of row) {
        if (cel?.kind === 'linked' && cel.frame >= from) cel.frame += delta
      }
    }
  }

  private static resize(sprite: Sprite, edit: ResizeEdit, forward: boolean): void {
    const canvas: ResizeEdit['after'] = forward ? edit.after : edit.before
    sprite.width = canvas.width
    sprite.height = canvas.height
    sprite.cels = canvas.cels.map((row: readonly Cel[]) => [...row])
  }
}
