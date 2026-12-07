/**
 * The 128-byte header of an Aseprite file and the 16-byte header of its frames.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import type { ByteReader } from '@/domain/model/paint/file/byte-reader.model'
import type { ByteWriter } from '@/domain/model/paint/file/byte-writer.model'
import type { PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PixelRatio } from '@/domain/model/paint/sprite/sprite.model'

/** The color depth of an Aseprite file. */
export type AsepriteDepth = 8 | 16 | 32

/** What the file header says. */
export interface AsepriteHeader {
  /** The number of frames. */
  readonly frames: number
  /** The canvas width. */
  readonly width: number
  /** The canvas height. */
  readonly height: number
  /** 8 indexed, 16 grayscale, 32 RGBA. */
  readonly depth: AsepriteDepth
  /** The header flags (4: layers carry a UUID). */
  readonly flags: number
  /** The palette index that is transparent on non-background layers (indexed files). */
  readonly transparentIndex: number
  /** The pixel aspect ratio. */
  readonly pixelRatio: PixelRatio
  /** The grid, or `null` for none. */
  readonly grid: PixelRect | null
}

/** What a frame header says. */
export interface AsepriteFrameHeader {
  /** The frame's size in bytes, header included. */
  readonly size: number
  /** How many chunks follow. */
  readonly chunks: number
  /** The duration in milliseconds. */
  readonly duration: number
}

const FILE_MAGIC = 0xa5e0
const FRAME_MAGIC = 0xf1fa
const DEPTHS: readonly number[] = [8, 16, 32]

/** Reads and writes the headers. */
export class AsepriteHeaders {
  /** The header flag: layers carry a UUID. */
  public static readonly LAYER_UUIDS: number = 4

  /**
   * Reads the file header.
   *
   * @param reader - At the start of the file; left after the header.
   * @returns The header.
   * @throws {@link domain/model/shared/message.model!DomainError} When the data is not an Aseprite file or its depth is unknown.
   */
  public static read(reader: ByteReader): AsepriteHeader {
    reader.dword()
    if (reader.word() !== FILE_MAGIC) throw new DomainError(msg('This is not an Aseprite file.'))
    const frames: number = reader.word()
    const width: number = reader.word()
    const height: number = reader.word()
    const depth: number = reader.word()
    if (!DEPTHS.includes(depth)) throw new DomainError(msg('This Aseprite file has a color depth Paint cannot read ({0} bits).', depth))
    const flags: number = reader.dword()
    reader.skip(10)
    const transparentIndex: number = reader.byte()
    reader.skip(5)
    return { frames, width, height, depth: depth as AsepriteDepth, flags, transparentIndex, ...AsepriteHeaders.geometry(reader) }
  }

  /**
   * Writes the file header of an indexed file; the file size is patched in by {@link AsepriteHeaders.finish}.
   *
   * @param writer - At the start of the file.
   * @param header - The header; `depth` is written as given.
   * @param colors - The number of palette entries.
   */
  public static write(writer: ByteWriter, header: AsepriteHeader, colors: number): void {
    writer.dword(0)
    writer.word(FILE_MAGIC)
    for (const value of [header.frames, header.width, header.height, header.depth]) writer.word(value)
    writer.dword(header.flags)
    writer.word(100)
    writer.zeros(8)
    writer.byte(header.transparentIndex)
    writer.zeros(3)
    writer.word(colors)
    writer.byte(header.pixelRatio.width)
    writer.byte(header.pixelRatio.height)
    const grid: PixelRect = header.grid ?? { x: 0, y: 0, width: 0, height: 0 }
    writer.short(grid.x)
    writer.short(grid.y)
    writer.word(grid.width)
    writer.word(grid.height)
    writer.zeros(84)
  }

  /**
   * Writes the file size into the header once everything is written.
   *
   * @param writer - The whole file.
   */
  public static finish(writer: ByteWriter): void {
    writer.patchDword(0, writer.position)
  }

  /**
   * Reads a frame header.
   *
   * @param reader - At the start of the frame.
   * @returns The header.
   * @throws {@link domain/model/shared/message.model!DomainError} When the frame's magic number is wrong.
   */
  public static readFrame(reader: ByteReader): AsepriteFrameHeader {
    const size: number = reader.dword()
    if (reader.word() !== FRAME_MAGIC) throw new DomainError(msg('A frame of this Aseprite file is damaged.'))
    const oldChunks: number = reader.word()
    const duration: number = reader.word()
    reader.skip(2)
    const newChunks: number = reader.dword()
    return { size, chunks: newChunks === 0 ? oldChunks : newChunks, duration }
  }

  /**
   * Starts a frame: writes its header with the size and chunk count left to {@link AsepriteHeaders.endFrame}.
   *
   * @param writer - Where the frame starts.
   * @param duration - The frame's duration in milliseconds.
   * @returns The position of the frame, for {@link AsepriteHeaders.endFrame}.
   */
  public static startFrame(writer: ByteWriter, duration: number): number {
    const start: number = writer.position
    writer.dword(0)
    writer.word(FRAME_MAGIC)
    writer.word(0)
    writer.word(duration)
    writer.zeros(2)
    writer.dword(0)
    return start
  }

  /**
   * Ends a frame: patches its size and chunk count.
   *
   * @param writer - The file, at the end of the frame.
   * @param start - What {@link AsepriteHeaders.startFrame} returned.
   * @param chunks - How many chunks the frame has.
   */
  public static endFrame(writer: ByteWriter, start: number, chunks: number): void {
    writer.patchDword(start, writer.position - start)
    writer.patchWord(start + 6, Math.min(chunks, 0xffff))
    writer.patchDword(start + 12, chunks)
  }

  private static geometry(reader: ByteReader): Pick<AsepriteHeader, 'pixelRatio' | 'grid'> {
    const pixelWidth: number = reader.byte()
    const pixelHeight: number = reader.byte()
    const x: number = reader.short()
    const y: number = reader.short()
    const width: number = reader.word()
    const height: number = reader.word()
    reader.skip(84)
    const square: boolean = pixelWidth === 0 || pixelHeight === 0
    return {
      pixelRatio: square ? { width: 1, height: 1 } : { width: pixelWidth, height: pixelHeight },
      grid: width === 0 || height === 0 ? null : { x, y, width, height }
    }
  }
}
