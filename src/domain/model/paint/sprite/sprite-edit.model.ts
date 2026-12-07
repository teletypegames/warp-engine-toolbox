/**
 * The edits of a WarpEngine Paint sprite: plain data that carries both its before and its after, so the same edit is
 * applied, reverted (VS Code undo and redo) and sent between the webview and the extension host.
 *
 * @module
 */
import type { PixelImage, PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Palette } from '@/domain/model/paint/sprite/palette.model'
import type { SpriteCel, SpriteFrame, SpriteLayer, SpriteProperty, SpriteTag } from '@/domain/model/paint/sprite/sprite.model'

/** Pixels changed in one rectangle of one cel: a brush stroke, a fill, a shape. */
export interface PixelPatch {
  /** Tells the edits apart. */
  readonly kind: 'pixels'
  /** The layer index. */
  readonly layer: number
  /** The frame index; on a linked cel the change lands on its source. */
  readonly frame: number
  /** The rectangle the bytes cover. */
  readonly rect: PixelRect
  /** The indexes in the rectangle before, row by row. */
  readonly before: Uint32Array
  /** The indexes in the rectangle after, row by row. */
  readonly after: Uint32Array
}

/** A layer inserted (or, reverted, removed) with its cels. */
export interface LayerEdit {
  /** Tells the edits apart. */
  readonly kind: 'layer'
  /** Where the layer goes, bottom first. */
  readonly index: number
  /** The layer. */
  readonly layer: SpriteLayer
  /** Its cels, by frame. */
  readonly cels: readonly (SpriteCel<PixelImage> | null)[]
  /** `true`: applying inserts it; `false`: applying removes it. */
  readonly insert: boolean
}

/** A frame inserted (or, reverted, removed) with its cels. */
export interface FrameEdit {
  /** Tells the edits apart. */
  readonly kind: 'frame'
  /** Where the frame goes. */
  readonly index: number
  /** The frame. */
  readonly frame: SpriteFrame
  /** Its cels, by layer. */
  readonly cels: readonly (SpriteCel<PixelImage> | null)[]
  /** `true`: applying inserts it; `false`: applying removes it. */
  readonly insert: boolean
}

/** One cel replaced: a link made or broken, a cel emptied or created. */
export interface CelEdit {
  /** Tells the edits apart. */
  readonly kind: 'cel'
  /** The layer index. */
  readonly layer: number
  /** The frame index. */
  readonly frame: number
  /** The cel before. */
  readonly before: SpriteCel<PixelImage> | null
  /** The cel after. */
  readonly after: SpriteCel<PixelImage> | null
}

/** A layer's name, visibility, lock, opacity or flags changed. */
export interface LayerPropertiesEdit {
  /** Tells the edits apart. */
  readonly kind: 'layerProperties'
  /** The layer index. */
  readonly index: number
  /** The layer before. */
  readonly before: SpriteLayer
  /** The layer after. */
  readonly after: SpriteLayer
}

/** A frame's duration changed. */
export interface FramePropertiesEdit {
  /** Tells the edits apart. */
  readonly kind: 'frameProperties'
  /** The frame index. */
  readonly index: number
  /** The frame before. */
  readonly before: SpriteFrame
  /** The frame after. */
  readonly after: SpriteFrame
}

/** The tags replaced. */
export interface TagEdit {
  /** Tells the edits apart. */
  readonly kind: 'tags'
  /** The tags before. */
  readonly before: readonly SpriteTag[]
  /** The tags after. */
  readonly after: readonly SpriteTag[]
}

/** The palette replaced. */
export interface PaletteEdit {
  /** Tells the edits apart. */
  readonly kind: 'palette'
  /** The palette before. */
  readonly before: Palette
  /** The palette after. */
  readonly after: Palette
}

/** The canvas size and every cel replaced: a resize or a crop. */
export interface ResizeEdit {
  /** Tells the edits apart. */
  readonly kind: 'resize'
  /** The canvas before. */
  readonly before: SpriteCanvas
  /** The canvas after. */
  readonly after: SpriteCanvas
}

/** A canvas size and the cels on it, for {@link ResizeEdit}. */
export interface SpriteCanvas {
  /** The width in pixels. */
  readonly width: number
  /** The height in pixels. */
  readonly height: number
  /** The cels by layer, then by frame. */
  readonly cels: readonly (readonly (SpriteCel<PixelImage> | null)[])[]
}

/** The tile grid changed (Selection as Grid). */
export interface GridEdit {
  /** Tells the edits apart. */
  readonly kind: 'grid'
  /** The grid before, or `null` for none. */
  readonly before: PixelRect | null
  /** The grid after, or `null` for none. */
  readonly after: PixelRect | null
}

/** The sprite's properties replaced (the reference image's path, the `warpengine.*` settings). */
export interface PropertiesEdit {
  /** Tells the edits apart. */
  readonly kind: 'properties'
  /** The properties before. */
  readonly before: Readonly<Record<string, SpriteProperty>>
  /** The properties after. */
  readonly after: Readonly<Record<string, SpriteProperty>>
}

/** Several edits as one step: applied in order, reverted in reverse (a layer moved, a frame duplicated). */
export interface BatchEdit {
  /** Tells the edits apart. */
  readonly kind: 'batch'
  /** The edits, in the order they apply. */
  readonly edits: readonly SpriteEdit[]
}

/** Every edit of a sprite. */
export type SpriteEdit = PixelPatch | LayerEdit | FrameEdit | CelEdit | LayerPropertiesEdit | FramePropertiesEdit | TagEdit | PaletteEdit | ResizeEdit | GridEdit | PropertiesEdit | BatchEdit
