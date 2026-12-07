/**
 * Reading an Aseprite file (`.aseprite`, `.ase`) into the sprite WarpEngine Paint edits: an indexed file in the indexed
 * color mode, an RGBA or grayscale one in the RGB color mode.
 *
 * @module
 */
import { AsepriteAssembly } from '@/domain/model/paint/file/aseprite-assembly.model'
import { AsepriteChunks } from '@/domain/model/paint/file/aseprite-chunks.model'
import { AsepriteHeaders } from '@/domain/model/paint/file/aseprite-header.model'
import { ByteReader } from '@/domain/model/paint/file/byte-reader.model'
import type { Message } from '@/domain/model/shared/message.model'
import type { AsepriteReadState } from '@/domain/model/paint/file/aseprite-chunks.model'
import type { AsepriteDepth, AsepriteFrameHeader, AsepriteHeader } from '@/domain/model/paint/file/aseprite-header.model'
import type { Inflate } from '@/domain/model/paint/file/compression.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** An Aseprite file as read: a sprite Paint edits, indexed or RGB. */
export interface AsepriteFile {
  /** The sprite: indexed for a file of depth 8, RGB for an RGBA or grayscale one. */
  readonly sprite: Sprite
  /** The file's color depth, which a save keeps. */
  readonly depth: AsepriteDepth
  /** What a save would not keep (group layers, tilemaps, slices, blend modes). */
  readonly warnings: readonly Message[]
}

/** Reads Aseprite files. */
export class AsepriteReader {
  /**
   * Reads a file.
   *
   * @param bytes - The file's content.
   * @param inflate - Decompresses the cels.
   * @returns The sprite and what a save would lose.
   * @throws {@link domain/model/shared/message.model!DomainError} When the data is not an Aseprite file, uses an unknown depth or is cut short.
   */
  public static read(bytes: Uint8Array, inflate: Inflate): AsepriteFile {
    const reader: ByteReader = new ByteReader(bytes)
    const header: AsepriteHeader = AsepriteHeaders.read(reader)
    const state: AsepriteReadState = AsepriteReader.state(header, inflate)
    for (let frame = 0; frame < header.frames; frame++) {
      state.frame = frame
      AsepriteReader.frame(reader, state)
    }
    const warnings: Message[] = AsepriteAssembly.warnings(state)
    return { sprite: header.depth === 8 ? AsepriteAssembly.indexed(state) : AsepriteAssembly.rgb(state), depth: header.depth, warnings }
  }

  private static state(header: AsepriteHeader, inflate: Inflate): AsepriteReadState {
    return {
      header, inflate, frame: 0, durations: [], layers: [], cels: [], palette: [], newPalette: false, tags: [],
      target: 'other', tagCursor: 0, properties: {}, dropped: new Set<string>()
    }
  }

  private static frame(reader: ByteReader, state: AsepriteReadState): void {
    const start: number = reader.position
    const frame: AsepriteFrameHeader = AsepriteHeaders.readFrame(reader)
    state.durations.push(frame.duration)
    for (let chunk = 0; chunk < frame.chunks; chunk++) {
      const size: number = reader.dword()
      const type: number = reader.word()
      AsepriteChunks.read(type, new ByteReader(reader.take(Math.max(0, size - 6))), state)
    }
    reader.seek(start + frame.size)
  }
}
