/**
 * Reading little-endian binary data field by field, for the file codecs of WarpEngine Paint.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'

/** A cursor over little-endian bytes: every read advances it, and reading past the end is a {@link domain/model/shared/message.model!DomainError}. */
export class ByteReader {
  private readonly view: DataView
  private cursor: number

  /**
   * Creates a reader.
   *
   * @param bytes - The data to read.
   * @param offset - Where the cursor starts.
   */
  public constructor(private readonly bytes: Uint8Array, offset: number = 0) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    this.cursor = offset
  }

  /** The cursor's position from the start of the data. */
  public get position(): number {
    return this.cursor
  }

  /** How many bytes are left after the cursor. */
  public get remaining(): number {
    return this.bytes.byteLength - this.cursor
  }

  /**
   * Moves the cursor.
   *
   * @param position - The new position from the start of the data.
   */
  public seek(position: number): void {
    this.cursor = position
  }

  /**
   * Skips bytes.
   *
   * @param count - How many.
   */
  public skip(count: number): void {
    this.need(count)
    this.cursor += count
  }

  /**
   * Reads an unsigned byte.
   *
   * @returns The value.
   */
  public byte(): number {
    this.need(1)
    return this.view.getUint8(this.cursor++)
  }

  /**
   * Reads an unsigned 16-bit value.
   *
   * @returns The value.
   */
  public word(): number {
    return this.advance(2, this.view.getUint16(this.cursor, true))
  }

  /**
   * Reads a signed 16-bit value.
   *
   * @returns The value.
   */
  public short(): number {
    return this.advance(2, this.view.getInt16(this.cursor, true))
  }

  /**
   * Reads an unsigned 32-bit value.
   *
   * @returns The value.
   */
  public dword(): number {
    return this.advance(4, this.view.getUint32(this.cursor, true))
  }

  /**
   * Reads a signed 32-bit value.
   *
   * @returns The value.
   */
  public long(): number {
    return this.advance(4, this.view.getInt32(this.cursor, true))
  }

  /**
   * Reads an unsigned 32-bit value in big-endian order (PNG).
   *
   * @returns The value.
   */
  public bigEndianDword(): number {
    return this.advance(4, this.view.getUint32(this.cursor, false))
  }

  /**
   * Reads a 64-bit floating point value.
   *
   * @returns The value.
   */
  public double(): number {
    return this.advance(8, this.view.getFloat64(this.cursor, true))
  }

  /**
   * Reads raw bytes.
   *
   * @param count - How many.
   * @returns A view of them (not a copy).
   */
  public take(count: number): Uint8Array {
    this.need(count)
    const part: Uint8Array = this.bytes.subarray(this.cursor, this.cursor + count)
    this.cursor += count
    return part
  }

  /**
   * Reads an Aseprite `STRING`: a 16-bit length and that many UTF-8 bytes.
   *
   * @returns The text.
   */
  public string(): string {
    return new TextDecoder().decode(this.take(this.word()))
  }

  private advance(count: number, value: number): number {
    this.need(count)
    this.cursor += count
    return value
  }

  private need(count: number): void {
    if (this.cursor + count > this.bytes.byteLength) throw new DomainError(msg('The file ends before its data does: it is damaged or cut short.'))
  }
}
