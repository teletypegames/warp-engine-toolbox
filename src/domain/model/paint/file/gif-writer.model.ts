/**
 * Writing an animated GIF (GIF89a) of an indexed sprite: the palette as the global color table, index 0 transparent,
 * each frame at its duration and a whole-number zoom, LZW-compressed, looping forever. Indexed in, indexed out: no
 * color is lost.
 *
 * @module
 */
import { ByteWriter } from '@/domain/model/paint/file/byte-writer.model'
import { Composite } from '@/domain/model/paint/sprite/composite.model'
import { Lzw } from '@/domain/model/paint/file/lzw.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** What {@link GifWriter.write} writes. */
export interface GifJob {
  /** The frames, in playing order. */
  readonly frames: readonly number[]
  /** The whole-number zoom, 1 or more. */
  readonly scale: number
}

/** Writes GIF files. */
export class GifWriter {
  /**
   * Writes an animated GIF.
   *
   * @param sprite - The sprite.
   * @param job - The frames and the zoom.
   * @returns The file's content.
   */
  public static write(sprite: Sprite, job: GifJob): Uint8Array {
    const scale: number = Math.max(1, Math.round(job.scale))
    const [width, height] = [sprite.width * sprite.pixelRatio.width * scale, sprite.height * sprite.pixelRatio.height * scale]
    const bits: number = Math.max(1, Math.ceil(Math.log2(Math.max(2, sprite.palette.colors.length))))
    const writer: ByteWriter = new ByteWriter()
    writer.put(new TextEncoder().encode('GIF89a'))
    for (const value of [width, height]) writer.word(value)
    writer.byte(0x80 | ((bits - 1) << 4) | (bits - 1))
    writer.zeros(2)
    GifWriter.table(writer, sprite, 1 << bits)
    writer.put(new Uint8Array([0x21, 0xff, 11, ...new TextEncoder().encode('NETSCAPE2.0'), 3, 1, 0, 0, 0]))
    for (const frame of job.frames) GifWriter.frame(writer, sprite, { frame, scale, bits })
    writer.byte(0x3b)
    return writer.bytes()
  }

  private static table(writer: ByteWriter, sprite: Sprite, size: number): void {
    for (let index = 0; index < size; index++) {
      const color = sprite.palette.colors[index]
      writer.put(new Uint8Array([color?.red ?? 0, color?.green ?? 0, color?.blue ?? 0]))
    }
  }

  private static frame(writer: ByteWriter, sprite: Sprite, at: { readonly frame: number, readonly scale: number, readonly bits: number }): void {
    const image: GifImage = GifWriter.flatten(sprite, at.frame, at.scale)
    const delay: number = Math.round((sprite.frames[at.frame]?.duration ?? Sprites.FRAME_DURATION) / 10)
    writer.put(new Uint8Array([0x21, 0xf9, 4, 0x09, delay & 0xff, delay >> 8, 0, 0, 0x2c]))
    writer.zeros(4)
    writer.word(image.width)
    writer.word(image.height)
    writer.byte(0)
    const minimum: number = Math.max(2, at.bits)
    writer.byte(minimum)
    const data: Uint8Array = Lzw.encode(image.pixels, minimum)
    for (let offset = 0; offset < data.length; offset += 255) {
      const block: Uint8Array = data.subarray(offset, offset + 255)
      writer.byte(block.length)
      writer.put(block)
    }
    writer.byte(0)
  }

  private static flatten(sprite: Sprite, frame: number, scale: number): GifImage {
    const [sx, sy] = [sprite.pixelRatio.width * scale, sprite.pixelRatio.height * scale]
    const top: Uint32Array = Composite.values(sprite, frame)
    const width: number = sprite.width * sx
    const pixels: Uint8Array = new Uint8Array(width * sprite.height * sy)
    pixels.forEach((_value: number, at: number) => { pixels[at] = top[Math.floor(Math.floor(at / width) / sy) * sprite.width + Math.floor((at % width) / sx)] ?? 0 })
    return { width, height: sprite.height * sy, pixels }
  }
}

/** A frame's palette indexes, scaled, one byte per pixel. */
interface GifImage {
  readonly width: number
  readonly height: number
  readonly pixels: Uint8Array
}
