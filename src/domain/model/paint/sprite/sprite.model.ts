/**
 * The sprite of WarpEngine Paint as plain data — layers, frames, cels, tags, palette and properties — and the rules on
 * it. It mirrors the indexed Aseprite file and crosses the webview boundary unchanged.
 *
 * @module
 */
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PixelImage, PixelRect, RgbaImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Palette } from '@/domain/model/paint/sprite/palette.model'

/** The animation direction of a tag, as Aseprite has it. */
export type TagDirection = 'forward' | 'reverse' | 'pingPong' | 'pingPongReverse'

/** A value of the sprite's properties (Aseprite user properties). */
export type SpriteProperty = string | number | boolean

/** One layer. */
export interface SpriteLayer {
  /** The name shown in the layer list. */
  name: string
  /** `false` hides it in the editor and in the export. */
  visible: boolean
  /** `false` locks it against drawing. */
  editable: boolean
  /** The opaque bottom layer (Aseprite's Background flag). */
  background: boolean
  /** A reference layer: drawn in the editor, never exported. */
  reference: boolean
  /** The preview opacity, 0–255; the export ignores it. */
  opacity: number
}

/** One frame of the animation. */
export interface SpriteFrame {
  /** How long it shows, in milliseconds. */
  duration: number
}

/** A named range of frames: one animation. */
export interface SpriteTag {
  /** The name, e.g. `run`. */
  name: string
  /** The first frame, from 0. */
  from: number
  /** The last frame, inclusive. */
  to: number
  /** How the range plays. */
  direction: TagDirection
  /** How many times it plays; 0 leaves it to the player. */
  repeat: number
  /** The tag's color in the timeline, `rrggbb`. */
  color: string
}

/** A cel with its own pixels, the size of the canvas. */
export interface ImageCel<TImage> {
  /** Tells the cel kinds apart. */
  readonly kind: 'image'
  /** The cel's opacity, 0–255 (preview only). */
  opacity: number
  /** The pixels. */
  image: TImage
}

/** A cel that shows the cel of another frame on the same layer (Aseprite linked cel). */
export interface LinkedCel {
  /** Tells the cel kinds apart. */
  readonly kind: 'linked'
  /** The frame whose cel this one shows. */
  frame: number
}

/** The content of one layer in one frame. */
export type SpriteCel<TImage> = ImageCel<TImage> | LinkedCel

/**
 * How a sprite's pixel values are read: `indexed` as palette indexes (the palette is the colors), `rgb` as packed
 * colors (the palette is only a set of swatches), as Aseprite's and LibreSprite's color modes.
 */
export type ColorMode = 'indexed' | 'rgb'

/** A sprite whose cels hold images of one kind. */
export interface SpriteOf<TImage> {
  /** How the pixel values are read. */
  colorMode: ColorMode
  /** The canvas width in pixels. */
  width: number
  /** The canvas height in pixels. */
  height: number
  /** The pixel aspect ratio, e.g. 2:1 for C64 multicolor. */
  pixelRatio: PixelRatio
  /** The tile grid, or `null` for none. */
  grid: PixelRect | null
  /** The palette; index 0 is transparent. In an RGB sprite it is a set of swatches only. */
  palette: Palette
  /** The layers, bottom first. */
  layers: SpriteLayer[]
  /** The frames, in order. */
  frames: SpriteFrame[]
  /** The cels by layer, then by frame; `null` where the layer is empty in that frame. */
  cels: (SpriteCel<TImage> | null)[][]
  /** The tags. */
  tags: SpriteTag[]
  /** The sprite's properties: the `warpengine.*` settings (profile, exports, placement). */
  properties: Record<string, SpriteProperty>
}

/** The pixel aspect ratio of a sprite. */
export interface PixelRatio {
  /** The relative width of a pixel. */
  readonly width: number
  /** The relative height of a pixel. */
  readonly height: number
}

/** A sprite of pixel values: what Paint edits, indexed or RGB. */
export type Sprite = SpriteOf<PixelImage>

/** A true-color sprite of RGBA bytes: what an imported image or sprite sheet reads as, before it is indexed. */
export type TrueColorSprite = SpriteOf<RgbaImage>

/** What {@link Sprites.create} needs. */
export interface NewSprite {
  /** The canvas width in pixels. */
  readonly width: number
  /** The canvas height in pixels. */
  readonly height: number
  /** The palette. */
  readonly palette: Palette
  /** The pixel aspect ratio. */
  readonly pixelRatio: PixelRatio
}

/** The rules on a {@link Sprite}. */
export class Sprites {
  /** The duration of a new frame, in milliseconds. */
  public static readonly FRAME_DURATION: number = 100

  /**
   * Creates a sprite with one empty layer and one frame.
   *
   * @param input - The size, palette and pixel ratio.
   * @returns The sprite.
   */
  public static create(input: NewSprite): Sprite {
    return {
      colorMode: 'indexed', width: input.width, height: input.height, pixelRatio: input.pixelRatio, grid: null, palette: input.palette,
      layers: [Sprites.layer('Layer 1')],
      frames: [{ duration: Sprites.FRAME_DURATION }],
      cels: [[{ kind: 'image', opacity: 255, image: PixelImages.create(input.width, input.height) }]],
      tags: [], properties: {}
    }
  }

  /**
   * Creates a visible, editable layer.
   *
   * @param name - The name.
   * @returns The layer.
   */
  public static layer(name: string): SpriteLayer {
    return { name, visible: true, editable: true, background: false, reference: false, opacity: 255 }
  }

  /**
   * Reads a cel as stored, a link left unresolved.
   *
   * @param sprite - The sprite.
   * @param layer - The layer index.
   * @param frame - The frame index.
   * @returns The cel, or `null` when the layer is empty there.
   */
  public static cel<TImage>(sprite: SpriteOf<TImage>, layer: number, frame: number): SpriteCel<TImage> | null {
    return sprite.cels[layer]?.[frame] ?? null
  }

  /**
   * Reads the cel a layer shows in a frame, a link followed to its source.
   *
   * @param sprite - The sprite.
   * @param layer - The layer index.
   * @param frame - The frame index.
   * @returns The cel with pixels, or `null` when the layer is empty there or the link points nowhere.
   */
  public static imageCel<TImage>(sprite: SpriteOf<TImage>, layer: number, frame: number): ImageCel<TImage> | null {
    const cel: SpriteCel<TImage> | null = Sprites.cel(sprite, layer, frame)
    if (cel === null) return null
    if (cel.kind === 'image') return cel
    const source: SpriteCel<TImage> | null = Sprites.cel(sprite, layer, cel.frame)
    return source?.kind === 'image' ? source : null
  }

  /**
   * Writes a cel.
   *
   * @param sprite - The sprite, changed in place.
   * @param at - The layer and frame.
   * @param cel - The cel, or `null` to empty it.
   */
  public static setCel<TImage>(sprite: SpriteOf<TImage>, at: CelPosition, cel: SpriteCel<TImage> | null): void {
    const row: (SpriteCel<TImage> | null)[] | undefined = sprite.cels[at.layer]
    if (row !== undefined) row[at.frame] = cel
  }

  /**
   * Gives an empty cel an image, so it can be drawn on.
   *
   * @param sprite - The sprite, changed in place.
   * @param at - The layer and frame.
   * @returns The cel with pixels that drawing there changes (a link's source for a linked cel).
   */
  public static drawable(sprite: Sprite, at: CelPosition): ImageCel<PixelImage> {
    const existing: ImageCel<PixelImage> | null = Sprites.imageCel(sprite, at.layer, at.frame)
    if (existing !== null) return existing
    const created: ImageCel<PixelImage> = { kind: 'image', opacity: 255, image: PixelImages.create(sprite.width, sprite.height) }
    Sprites.setCel(sprite, at, created)
    return created
  }
}

/** A cel's place: its layer and frame. */
export interface CelPosition {
  /** The layer index, bottom first. */
  readonly layer: number
  /** The frame index. */
  readonly frame: number
}
