/**
 * The Aseprite user data chunk (`0x2020`): a text, a color and a properties map. Paint keeps the color (of a tag) and
 * the user properties of the sprite (its `warpengine.*` settings); other property types are read past and dropped.
 *
 * @module
 */
import type { ByteReader } from '@/domain/model/paint/file/byte-reader.model'
import type { ByteWriter } from '@/domain/model/paint/file/byte-writer.model'
import type { SpriteProperty } from '@/domain/model/paint/sprite/sprite.model'

/** What Paint keeps of a user data chunk. */
export interface AsepriteUserData {
  /** The color as `rrggbb`, or `null` when the chunk has none. */
  readonly color: string | null
  /** The user properties (properties map key 0) Paint can hold. */
  readonly properties: Record<string, SpriteProperty>
}

const HAS_TEXT = 1
const HAS_COLOR = 2
const HAS_PROPERTIES = 4

const FIXED_SIZES: ReadonlyMap<number, number> = new Map([[1, 1], [2, 1], [3, 1], [4, 2], [5, 2], [6, 4], [7, 4], [8, 8], [9, 8], [10, 4], [11, 4], [12, 8], [14, 8], [15, 8], [16, 16], [19, 16]])

type ValueReader = (reader: ByteReader) => SpriteProperty

const VALUE_READERS: ReadonlyMap<number, ValueReader> = new Map<number, ValueReader>([
  [1, (reader: ByteReader): SpriteProperty => reader.byte() !== 0],
  [2, (reader: ByteReader): SpriteProperty => (reader.byte() << 24) >> 24],
  [3, (reader: ByteReader): SpriteProperty => reader.byte()],
  [4, (reader: ByteReader): SpriteProperty => reader.short()],
  [5, (reader: ByteReader): SpriteProperty => reader.word()],
  [6, (reader: ByteReader): SpriteProperty => reader.long()],
  [7, (reader: ByteReader): SpriteProperty => reader.dword()],
  [10, (reader: ByteReader): SpriteProperty => reader.long() / 65536],
  [12, (reader: ByteReader): SpriteProperty => reader.double()],
  [13, (reader: ByteReader): SpriteProperty => reader.string()]
])

/** Reads and writes the user data chunk. */
export class AsepriteUserDatas {
  /**
   * Reads a user data chunk.
   *
   * @param reader - The chunk's data.
   * @returns The color and the user properties.
   */
  public static read(reader: ByteReader): AsepriteUserData {
    const flags: number = reader.dword()
    if ((flags & HAS_TEXT) !== 0) reader.string()
    const color: string | null = (flags & HAS_COLOR) !== 0 ? AsepriteUserDatas.color(reader.take(4)) : null
    const properties: Record<string, SpriteProperty> = (flags & HAS_PROPERTIES) !== 0 ? AsepriteUserDatas.maps(reader) : {}
    return { color, properties }
  }

  /**
   * Writes a user data chunk's data.
   *
   * @param writer - Where to.
   * @param data - The color and the properties; an empty map is left out.
   */
  public static write(writer: ByteWriter, data: AsepriteUserData): void {
    const hasProperties: boolean = Object.keys(data.properties).length > 0
    writer.dword((data.color === null ? 0 : HAS_COLOR) | (hasProperties ? HAS_PROPERTIES : 0))
    if (data.color !== null) AsepriteUserDatas.writeColor(writer, data.color)
    if (hasProperties) AsepriteUserDatas.writeMaps(writer, data.properties)
  }

  private static color(rgba: Uint8Array): string {
    return [rgba[0] ?? 0, rgba[1] ?? 0, rgba[2] ?? 0].map((value: number) => value.toString(16).padStart(2, '0')).join('')
  }

  private static writeColor(writer: ByteWriter, hex: string): void {
    for (const at of [0, 2, 4]) writer.byte(Number.parseInt(hex.slice(at, at + 2), 16) || 0)
    writer.byte(255)
  }

  private static maps(reader: ByteReader): Record<string, SpriteProperty> {
    reader.dword()
    const count: number = reader.dword()
    let user: Record<string, SpriteProperty> = {}
    for (let map = 0; map < count; map++) {
      const key: number = reader.dword()
      const properties: Record<string, SpriteProperty> = AsepriteUserDatas.properties(reader, reader.dword())
      if (key === 0) user = properties
    }
    return user
  }

  private static properties(reader: ByteReader, count: number): Record<string, SpriteProperty> {
    const properties: Record<string, SpriteProperty> = {}
    for (let index = 0; index < count; index++) {
      const name: string = reader.string()
      const value: SpriteProperty | null = AsepriteUserDatas.value(reader, reader.word())
      if (value !== null) properties[name] = value
    }
    return properties
  }

  private static value(reader: ByteReader, type: number): SpriteProperty | null {
    const read: ValueReader | undefined = VALUE_READERS.get(type)
    if (read !== undefined) return read(reader)
    AsepriteUserDatas.skip(reader, type)
    return null
  }

  private static skip(reader: ByteReader, type: number): void {
    const size: number | undefined = FIXED_SIZES.get(type)
    if (size !== undefined) reader.skip(size)
    else if (type === 13) reader.string()
    else if (type === 17) AsepriteUserDatas.skipVector(reader)
    else if (type === 18) AsepriteUserDatas.properties(reader, reader.dword())
  }

  private static skipVector(reader: ByteReader): void {
    const count: number = reader.dword()
    const type: number = reader.word()
    for (let index = 0; index < count; index++) AsepriteUserDatas.skip(reader, type === 0 ? reader.word() : type)
  }

  private static writeMaps(writer: ByteWriter, properties: Record<string, SpriteProperty>): void {
    const start: number = writer.position
    writer.dword(0)
    writer.dword(1)
    writer.dword(0)
    writer.dword(Object.keys(properties).length)
    for (const [name, value] of Object.entries(properties)) AsepriteUserDatas.writeProperty(writer, name, value)
    writer.patchDword(start, writer.position - start)
  }

  private static writeProperty(writer: ByteWriter, name: string, value: SpriteProperty): void {
    writer.string(name)
    if (typeof value === 'boolean') {
      writer.word(1)
      writer.byte(value ? 1 : 0)
    } else if (typeof value === 'string') {
      writer.word(13)
      writer.string(value)
    } else if (Number.isInteger(value) && Math.abs(value) < 2 ** 31) {
      writer.word(6)
      writer.long(value)
    } else {
      writer.word(12)
      writer.double(value)
    }
  }
}

