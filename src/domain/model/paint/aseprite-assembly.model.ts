/**
 * Turning the raw chunks of an Aseprite file into a sprite: image layers kept (groups flattened, tilemaps dropped),
 * every cel placed on a canvas-sized image, the transparent index moved to 0.
 *
 * @module
 */
import { msg } from '../shared/message.model'
import type { Message } from '../shared/message.model'
import type { AsepriteReadState, RawCel, RawLayer } from './aseprite-chunks.model'
import { Palettes } from './palette.model'
import type { IndexedImage, RgbaImage } from './indexed-image.model'
import type { SpriteCel, SpriteLayer, SpriteOf } from './sprite.model'

const WARNINGS: ReadonlyMap<string, Message> = new Map([
  ['groups', msg('Group layers are flattened when saved: their layers move to the top level.')],
  ['tilemaps', msg('Tilemap layers and tilesets are not kept when saved: Paint does not edit tilemaps.')],
  ['slices', msg('Slices are not kept when saved.')],
  ['blend', msg('Blend modes other than Normal are shown and saved as Normal.')]
])

/** Builds the sprite from what the chunks of a file read into. */
export class AsepriteAssembly {
  /**
   * Builds an indexed sprite (depth 8).
   *
   * @param state - The chunks as read.
   * @returns The sprite, its transparent index moved to 0.
   */
  public static indexed(state: AsepriteReadState): SpriteOf<IndexedImage> {
    const transparent: number = state.header.transparentIndex
    const sprite: SpriteOf<IndexedImage> = AsepriteAssembly.build(state, (cel: RawCel): IndexedImage => {
      const image: IndexedImage = { width: state.header.width, height: state.header.height, pixels: new Uint8Array(state.header.width * state.header.height).fill(transparent) }
      AsepriteAssembly.place(image.pixels, { canvasWidth: image.width, canvasHeight: image.height, bytes: 1 }, cel)
      return image
    })
    if (transparent !== 0) AsepriteAssembly.swapTransparent(sprite, transparent)
    return sprite
  }

  /**
   * Builds a true-color sprite (depth 32, or 16 expanded from grayscale).
   *
   * @param state - The chunks as read.
   * @returns The sprite.
   */
  public static trueColor(state: AsepriteReadState): SpriteOf<RgbaImage> {
    return AsepriteAssembly.build(state, (cel: RawCel): RgbaImage => {
      const image: RgbaImage = { width: state.header.width, height: state.header.height, pixels: new Uint8Array(state.header.width * state.header.height * 4) }
      const rgba: RawCel = state.header.depth === 16 ? { ...cel, pixels: AsepriteAssembly.grayToRgba(cel.pixels) } : cel
      AsepriteAssembly.place(image.pixels, { canvasWidth: image.width, canvasHeight: image.height, bytes: 4 }, rgba)
      return image
    })
  }

  /**
   * Lists what the file has that a save does not keep.
   *
   * @param state - The chunks as read.
   * @returns One message per kind of loss.
   */
  public static warnings(state: AsepriteReadState): Message[] {
    return [...state.dropped].flatMap((key: string) => WARNINGS.get(key) ?? [])
  }

  private static build<TImage>(state: AsepriteReadState, image: (cel: RawCel) => TImage): SpriteOf<TImage> {
    const kept: number[] = state.layers.flatMap((layer: RawLayer, index: number) => (layer.type === 0 ? [index] : []))
    const frames: number = state.header.frames
    const cels: (SpriteCel<TImage> | null)[][] = kept.map(() => new Array<SpriteCel<TImage> | null>(frames).fill(null))
    for (const cel of state.cels) {
      const row: (SpriteCel<TImage> | null)[] | undefined = cels[kept.indexOf(cel.layer)]
      if (row !== undefined) row[cel.frame] = cel.link === null ? { kind: 'image', opacity: cel.opacity, image: image(cel) } : { kind: 'linked', frame: cel.link }
    }
    return {
      width: state.header.width, height: state.header.height, pixelRatio: state.header.pixelRatio, grid: state.header.grid,
      palette: { colors: Array.from({ length: state.palette.length }, (_unused: unknown, index: number) => state.palette[index] ?? Palettes.CLEAR) },
      layers: kept.map((index: number) => AsepriteAssembly.layer(state.layers[index])),
      frames: AsepriteAssembly.durations(state), cels,
      tags: state.tags.map((tag) => ({ ...tag, to: Math.min(tag.to, frames - 1) })), properties: state.properties
    }
  }

  private static layer(raw: RawLayer | undefined): SpriteLayer {
    const flags: number = raw?.flags ?? 3
    return {
      name: raw?.name ?? '', visible: (flags & 1) !== 0, editable: (flags & 2) !== 0,
      background: (flags & 8) !== 0, reference: (flags & 64) !== 0, opacity: raw?.opacity ?? 255
    }
  }

  private static durations(state: AsepriteReadState): { duration: number }[] {
    return Array.from({ length: state.header.frames }, (_unused: unknown, index: number) => ({ duration: state.durations[index] ?? 100 }))
  }

  private static place(canvas: Uint8Array, target: CanvasShape, cel: RawCel): void {
    const left: number = Math.max(0, cel.x)
    const right: number = Math.min(target.canvasWidth, cel.x + cel.width)
    if (right <= left) return
    for (let row = 0; row < cel.height; row++) {
      const y: number = cel.y + row
      if (y < 0 || y >= target.canvasHeight) continue
      const from: number = (row * cel.width + (left - cel.x)) * target.bytes
      canvas.set(cel.pixels.subarray(from, from + (right - left) * target.bytes), (y * target.canvasWidth + left) * target.bytes)
    }
  }

  private static grayToRgba(gray: Uint8Array): Uint8Array {
    const rgba: Uint8Array = new Uint8Array(gray.byteLength * 2)
    for (let pixel = 0; pixel < gray.byteLength / 2; pixel++) {
      const value: number = gray[pixel * 2] ?? 0
      rgba.set([value, value, value, gray[pixel * 2 + 1] ?? 0], pixel * 4)
    }
    return rgba
  }

  private static swapTransparent(sprite: SpriteOf<IndexedImage>, transparent: number): void {
    const swap: (index: number) => number = (index: number): number => (index === transparent ? 0 : index === 0 ? transparent : index)
    for (const row of sprite.cels) {
      for (const cel of row) {
        if (cel?.kind === 'image') cel.image.pixels.forEach((index: number, at: number) => { cel.image.pixels[at] = swap(index) })
      }
    }
    const colors = [...sprite.palette.colors]
    const zero = colors[0]
    const moved = colors[transparent]
    if (zero !== undefined && moved !== undefined) [colors[0], colors[transparent]] = [{ ...moved, alpha: 0 }, zero]
    sprite.palette = { colors }
  }
}

/** The canvas a cel is placed on by {@link AsepriteAssembly}. */
interface CanvasShape {
  /** The canvas width in pixels. */
  readonly canvasWidth: number
  /** The canvas height in pixels. */
  readonly canvasHeight: number
  /** The bytes per pixel. */
  readonly bytes: number
}
