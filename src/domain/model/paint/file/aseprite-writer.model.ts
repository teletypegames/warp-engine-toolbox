/**
 * Writing a WarpEngine Paint sprite as an Aseprite file: indexed (color depth 8, transparent index 0), RGBA (32) or
 * grayscale (16), as the file was; the header, the color profile, palette, sprite user data, layers and tags in the
 * first frame, then the cels of every frame.
 *
 * @module
 */
import { AsepriteHeaders } from '@/domain/model/paint/file/aseprite-header.model'
import { AsepriteUserDatas } from '@/domain/model/paint/file/aseprite-user-data.model'
import { PixelValues } from '@/domain/model/paint/sprite/pixel-value.model'
import { ByteWriter } from '@/domain/model/paint/file/byte-writer.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import type { AsepriteDepth } from '@/domain/model/paint/file/aseprite-header.model'
import type { Deflate } from '@/domain/model/paint/file/compression.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { Sprite, SpriteCel, SpriteLayer, SpriteTag, TagDirection } from '@/domain/model/paint/sprite/sprite.model'

const DIRECTIONS: readonly TagDirection[] = ['forward', 'reverse', 'pingPong', 'pingPongReverse']

const CHUNK = { colorProfile: 0x2007, palette: 0x2019, userData: 0x2020, layer: 0x2004, tags: 0x2018, cel: 0x2005 } as const

/** Writes Aseprite files. */
export class AsepriteWriter {
  /**
   * Writes a sprite.
   *
   * @param sprite - The sprite.
   * @param deflate - Compresses the cels.
   * @param wanted - The color depth: 8 indexed (an RGB sprite is written as 32 instead); 32 (RGBA) or 16 (grayscale)
   * write every pixel's color and the palette without its transparent entry.
   * @returns The file's content.
   */
  public static write(sprite: Sprite, deflate: Deflate, wanted: AsepriteDepth = 8): Uint8Array {
    const depth: AsepriteDepth = sprite.colorMode === 'rgb' && wanted === 8 ? 32 : wanted
    const writer: ByteWriter = new ByteWriter()
    const colors: readonly PaletteColor[] = depth === 8 ? sprite.palette.colors : sprite.palette.colors.slice(1)
    AsepriteHeaders.write(writer, {
      frames: sprite.frames.length, width: sprite.width, height: sprite.height, depth, flags: 1,
      transparentIndex: 0, pixelRatio: sprite.pixelRatio, grid: sprite.grid
    }, colors.length)
    sprite.frames.forEach((frame: { duration: number }, index: number) => {
      const start: number = AsepriteHeaders.startFrame(writer, frame.duration)
      const chunks: number = (index === 0 ? AsepriteWriter.firstFrame(writer, sprite, colors) : 0) + AsepriteWriter.cels(writer, sprite, { frame: index, deflate, depth })
      AsepriteHeaders.endFrame(writer, start, chunks)
    })
    AsepriteHeaders.finish(writer)
    return writer.bytes()
  }

  private static firstFrame(writer: ByteWriter, sprite: Sprite, colors: readonly PaletteColor[]): number {
    AsepriteWriter.chunk(writer, CHUNK.colorProfile, () => {
      writer.word(1)
      writer.word(0)
      writer.dword(0)
      writer.zeros(8)
    })
    AsepriteWriter.chunk(writer, CHUNK.palette, () => { AsepriteWriter.palette(writer, colors) })
    AsepriteWriter.chunk(writer, CHUNK.userData, () => { AsepriteUserDatas.write(writer, { color: null, properties: sprite.properties }) })
    for (const layer of sprite.layers) AsepriteWriter.chunk(writer, CHUNK.layer, () => { AsepriteWriter.layer(writer, layer) })
    return 3 + sprite.layers.length + AsepriteWriter.tags(writer, sprite.tags)
  }

  private static palette(writer: ByteWriter, colors: readonly PaletteColor[]): void {
    writer.dword(colors.length)
    writer.dword(0)
    writer.dword(Math.max(0, colors.length - 1))
    writer.zeros(8)
    for (const color of colors) {
      writer.word(0)
      for (const value of [color.red, color.green, color.blue, color.alpha]) writer.byte(value)
    }
  }

  private static layer(writer: ByteWriter, layer: SpriteLayer): void {
    writer.word((layer.visible ? 1 : 0) | (layer.editable ? 2 : 0) | (layer.background ? 8 : 0) | (layer.reference ? 64 : 0))
    writer.zeros(10)
    writer.byte(layer.opacity)
    writer.zeros(3)
    writer.string(layer.name)
  }

  private static tags(writer: ByteWriter, tags: readonly SpriteTag[]): number {
    if (tags.length === 0) return 0
    AsepriteWriter.chunk(writer, CHUNK.tags, () => {
      writer.word(tags.length)
      writer.zeros(8)
      for (const tag of tags) AsepriteWriter.tag(writer, tag)
    })
    for (const tag of tags) AsepriteWriter.chunk(writer, CHUNK.userData, () => { AsepriteUserDatas.write(writer, { color: tag.color, properties: {} }) })
    return 1 + tags.length
  }

  private static tag(writer: ByteWriter, tag: SpriteTag): void {
    writer.word(tag.from)
    writer.word(tag.to)
    writer.byte(Math.max(0, DIRECTIONS.indexOf(tag.direction)))
    writer.word(tag.repeat)
    writer.zeros(6)
    for (const at of [0, 2, 4]) writer.byte(Number.parseInt(tag.color.slice(at, at + 2), 16) || 0)
    writer.byte(0)
    writer.string(tag.name)
  }

  private static cels(writer: ByteWriter, sprite: Sprite, at: CelTarget): number {
    let count = 0
    sprite.layers.forEach((_layer: SpriteLayer, layer: number) => {
      const cel: SpriteCel<PixelImage> | null = Sprites.cel(sprite, layer, at.frame)
      if (cel === null) return
      AsepriteWriter.chunk(writer, CHUNK.cel, () => { AsepriteWriter.cel(writer, { layer, cel, deflate: (image: PixelImage) => at.deflate(AsepriteWriter.bytes(sprite, image, at.depth)) }) })
      count++
    })
    return count
  }

  private static cel(writer: ByteWriter, input: { readonly layer: number, readonly cel: SpriteCel<PixelImage>, readonly deflate: (image: PixelImage) => Uint8Array }): void {
    writer.word(input.layer)
    writer.short(0)
    writer.short(0)
    writer.byte(input.cel.kind === 'image' ? input.cel.opacity : 255)
    writer.word(input.cel.kind === 'image' ? 2 : 1)
    writer.zeros(7)
    if (input.cel.kind === 'linked') {
      writer.word(input.cel.frame)
      return
    }
    writer.word(input.cel.image.width)
    writer.word(input.cel.image.height)
    writer.put(input.deflate(input.cel.image))
  }

  private static bytes(sprite: Sprite, image: PixelImage, depth: AsepriteDepth): Uint8Array {
    if (depth === 8) return Uint8Array.from(image.pixels)
    const size: number = depth === 32 ? 4 : 2
    const bytes: Uint8Array = new Uint8Array(image.pixels.length * size)
    image.pixels.forEach((value: number, pixel: number) => {
      const color: PaletteColor = PixelValues.color(sprite, value)
      bytes.set(size === 4 ? [color.red, color.green, color.blue, color.alpha] : [Math.round(color.red * 0.299 + color.green * 0.587 + color.blue * 0.114), color.alpha], pixel * size)
    })
    return bytes
  }

  private static chunk(writer: ByteWriter, type: number, body: () => void): void {
    const start: number = writer.position
    writer.dword(0)
    writer.word(type)
    body()
    writer.patchDword(start, writer.position - start)
  }
}

/** Which frame's cels to write, and how. */
interface CelTarget {
  readonly frame: number
  readonly deflate: Deflate
  readonly depth: AsepriteDepth
}
