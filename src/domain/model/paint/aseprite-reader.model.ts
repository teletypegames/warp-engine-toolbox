/**
 * Reading an Aseprite file (`.aseprite`, `.ase`) into a WarpEngine Paint sprite: an indexed file into a sprite Paint
 * edits, an RGBA or grayscale one into a true-color sprite to convert.
 *
 * @module
 */
import { AsepriteAssembly } from './aseprite-assembly.model'
import { AsepriteChunks } from './aseprite-chunks.model'
import { AsepriteHeaders } from './aseprite-header.model'
import { ByteReader } from './byte-reader.model'
import type { Message } from '../shared/message.model'
import type { AsepriteReadState } from './aseprite-chunks.model'
import type { AsepriteDepth, AsepriteFrameHeader, AsepriteHeader } from './aseprite-header.model'
import type { Inflate } from './compression.model'
import type { Sprite, TrueColorSprite } from './sprite.model'

/** An indexed Aseprite file as read, or a true-color one on its own colors: a sprite Paint can edit. */
export interface IndexedAsepriteFile {
  /** Tells the file kinds apart. */
  readonly kind: 'indexed'
  /** The sprite. */
  readonly sprite: Sprite
  /** The file's color depth, which a save keeps. */
  readonly depth: AsepriteDepth
  /** What a save would not keep (group layers, tilemaps, slices, blend modes). */
  readonly warnings: readonly Message[]
}

/** An RGBA or grayscale Aseprite file as read. */
export interface TrueColorAsepriteFile {
  /** Tells the file kinds apart. */
  readonly kind: 'trueColor'
  /** The sprite, in RGBA. */
  readonly sprite: TrueColorSprite
  /** The file's color depth. */
  readonly depth: AsepriteDepth
  /** What a conversion and save would not keep. */
  readonly warnings: readonly Message[]
}

/** An Aseprite file as read. */
export type AsepriteFile = IndexedAsepriteFile | TrueColorAsepriteFile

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
    return header.depth === 8
      ? { kind: 'indexed', sprite: AsepriteAssembly.indexed(state), depth: 8, warnings }
      : { kind: 'trueColor', sprite: AsepriteAssembly.trueColor(state), depth: header.depth, warnings }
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
