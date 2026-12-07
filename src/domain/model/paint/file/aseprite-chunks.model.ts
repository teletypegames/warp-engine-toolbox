/**
 * Reading the chunks of an Aseprite file into a raw state — layers, cels, palette, tags, user data — that
 * {@link domain/model/paint/file/aseprite-assembly.model!AsepriteAssembly} turns into a sprite.
 *
 * @module
 */
import { AsepriteUserDatas } from '@/domain/model/paint/file/aseprite-user-data.model'
import type { AsepriteHeader } from '@/domain/model/paint/file/aseprite-header.model'
import type { AsepriteUserData } from '@/domain/model/paint/file/aseprite-user-data.model'
import type { ByteReader } from '@/domain/model/paint/file/byte-reader.model'
import type { Inflate } from '@/domain/model/paint/file/compression.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { SpriteProperty, SpriteTag, TagDirection } from '@/domain/model/paint/sprite/sprite.model'

/** A layer chunk as read. */
export interface RawLayer {
  /** The layer name. */
  readonly name: string
  /** The flags: 1 visible, 2 editable, 8 background, 64 reference. */
  readonly flags: number
  /** 0 image, 1 group, 2 tilemap. */
  readonly type: number
  /** The opacity, 0–255. */
  readonly opacity: number
  /** The blend mode, 0 for Normal. */
  readonly blend: number
}

/** A cel chunk as read: a link, or pixels in the file's depth at a position. */
export interface RawCel {
  /** The layer index among all layer chunks. */
  readonly layer: number
  /** The frame index. */
  readonly frame: number
  /** The left edge on the canvas. */
  readonly x: number
  /** The top edge on the canvas. */
  readonly y: number
  /** The opacity, 0–255. */
  readonly opacity: number
  /** The frame linked to, or `null` for a cel with pixels. */
  readonly link: number | null
  /** The pixel width (0 for a link). */
  readonly width: number
  /** The pixel height (0 for a link). */
  readonly height: number
  /** The pixels, `depth / 8` bytes each, row by row. */
  readonly pixels: Uint8Array
}

/** What the chunks of a file add up to while they are read. */
export interface AsepriteReadState {
  /** The file header. */
  readonly header: AsepriteHeader
  /** Decompresses cel data. */
  readonly inflate: Inflate
  /** The frame being read. */
  frame: number
  /** The durations of the frames read so far, in milliseconds. */
  readonly durations: number[]
  /** The layers in file order. */
  readonly layers: RawLayer[]
  /** The cels of every frame. */
  readonly cels: RawCel[]
  /** The palette entries. */
  readonly palette: PaletteColor[]
  /** `true` once a new palette chunk (`0x2019`) was read: the old ones are ignored from then. */
  newPalette: boolean
  /** The tags. */
  readonly tags: SpriteTag[]
  /** What the next user data chunk belongs to. */
  target: 'sprite' | 'tags' | 'other'
  /** The tag the next user data belongs to, after a tags chunk. */
  tagCursor: number
  /** The sprite's user properties. */
  properties: Record<string, SpriteProperty>
  /** What the file has that Paint does not keep: `groups`, `tilemaps`, `slices`, `blend`. */
  readonly dropped: Set<string>
}

type ChunkHandler = (reader: ByteReader, state: AsepriteReadState) => void

const DIRECTIONS: readonly TagDirection[] = ['forward', 'reverse', 'pingPong', 'pingPongReverse']

/** Reads one chunk into the state. */
export class AsepriteChunks {
  private static readonly HANDLERS: ReadonlyMap<number, ChunkHandler> = new Map<number, ChunkHandler>([
    [0x0004, (reader: ByteReader, state: AsepriteReadState): void => { AsepriteChunks.oldPalette(reader, state) }],
    [0x2019, (reader: ByteReader, state: AsepriteReadState): void => { AsepriteChunks.palette(reader, state) }],
    [0x2004, (reader: ByteReader, state: AsepriteReadState): void => { AsepriteChunks.layer(reader, state) }],
    [0x2005, (reader: ByteReader, state: AsepriteReadState): void => { AsepriteChunks.cel(reader, state) }],
    [0x2018, (reader: ByteReader, state: AsepriteReadState): void => { AsepriteChunks.tags(reader, state) }],
    [0x2020, (reader: ByteReader, state: AsepriteReadState): void => { AsepriteChunks.userData(AsepriteUserDatas.read(reader), state) }],
    [0x2022, (_reader: ByteReader, state: AsepriteReadState): void => { state.dropped.add('slices') }],
    [0x2023, (_reader: ByteReader, state: AsepriteReadState): void => { state.dropped.add('tilemaps') }]
  ])

  /**
   * Reads a chunk; an unknown type is passed over.
   *
   * @param type - The chunk type.
   * @param reader - The chunk's data (after its size and type).
   * @param state - The state, changed.
   */
  public static read(type: number, reader: ByteReader, state: AsepriteReadState): void {
    AsepriteChunks.HANDLERS.get(type)?.(reader, state)
  }

  private static oldPalette(reader: ByteReader, state: AsepriteReadState): void {
    state.target = 'sprite'
    if (state.newPalette) return
    let index = 0
    const packets: number = reader.word()
    for (let packet = 0; packet < packets; packet++) {
      index += reader.byte()
      const count: number = reader.byte() || 256
      for (let color = 0; color < count; color++) state.palette[index++] = { red: reader.byte(), green: reader.byte(), blue: reader.byte(), alpha: 255 }
    }
  }

  private static palette(reader: ByteReader, state: AsepriteReadState): void {
    reader.dword()
    const from: number = reader.dword()
    const to: number = reader.dword()
    reader.skip(8)
    for (let index: number = from; index <= to; index++) {
      const flags: number = reader.word()
      state.palette[index] = { red: reader.byte(), green: reader.byte(), blue: reader.byte(), alpha: reader.byte() }
      if ((flags & 1) !== 0) reader.string()
    }
    state.newPalette = true
    state.target = 'sprite'
  }

  private static layer(reader: ByteReader, state: AsepriteReadState): void {
    const flags: number = reader.word()
    const type: number = reader.word()
    reader.skip(6)
    const blend: number = reader.word()
    const opacity: number = reader.byte()
    reader.skip(3)
    state.layers.push({ name: reader.string(), flags, type, opacity, blend })
    state.target = 'other'
    if (type === 1) state.dropped.add('groups')
    if (type === 2) state.dropped.add('tilemaps')
    if (blend !== 0) state.dropped.add('blend')
  }

  private static cel(reader: ByteReader, state: AsepriteReadState): void {
    state.target = 'other'
    const layer: number = reader.word()
    const x: number = reader.short()
    const y: number = reader.short()
    const opacity: number = reader.byte()
    const type: number = reader.word()
    reader.skip(7)
    const at: Pick<RawCel, 'layer' | 'frame' | 'x' | 'y' | 'opacity'> = { layer, frame: state.frame, x, y, opacity }
    if (type === 1) state.cels.push({ ...at, link: reader.word(), width: 0, height: 0, pixels: new Uint8Array(0) })
    else if (type === 0 || type === 2) state.cels.push({ ...at, ...AsepriteChunks.pixels(reader, state, type === 2) })
  }

  private static pixels(reader: ByteReader, state: AsepriteReadState, compressed: boolean): Pick<RawCel, 'link' | 'width' | 'height' | 'pixels'> {
    const width: number = reader.word()
    const height: number = reader.word()
    const data: Uint8Array = reader.take(compressed ? reader.remaining : width * height * (state.header.depth / 8))
    return { link: null, width, height, pixels: compressed ? state.inflate(data) : data }
  }

  private static tags(reader: ByteReader, state: AsepriteReadState): void {
    const count: number = reader.word()
    reader.skip(8)
    for (let tag = 0; tag < count; tag++) {
      const from: number = reader.word()
      const to: number = reader.word()
      const direction: TagDirection = DIRECTIONS[reader.byte()] ?? 'forward'
      const repeat: number = reader.word()
      reader.skip(6)
      const rgb: Uint8Array = reader.take(3)
      reader.skip(1)
      const color: string = Array.from(rgb, (value: number) => value.toString(16).padStart(2, '0')).join('')
      state.tags.push({ name: reader.string(), from, to, direction, repeat, color })
    }
    state.target = 'tags'
    state.tagCursor = 0
  }

  private static userData(data: AsepriteUserData, state: AsepriteReadState): void {
    if (state.target === 'sprite') {
      state.properties = data.properties
      state.target = 'other'
    } else if (state.target === 'tags') {
      const tag: SpriteTag | undefined = state.tags[state.tagCursor++]
      if (tag !== undefined && data.color !== null) tag.color = data.color
    }
  }
}

