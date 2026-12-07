/**
 * Writing little-endian binary data field by field, for the file codecs of WarpEngine Paint.
 *
 * @module
 */
/** A growing buffer of little-endian fields; {@link ByteWriter.bytes} returns what was written. */
export class ByteWriter {
  private buffer: Uint8Array = new Uint8Array(1024)
  private view: DataView = new DataView(this.buffer.buffer)
  private length: number

  /** Creates an empty writer. */
  public constructor() {
    this.length = 0
  }

  /** How many bytes are written so far: the position of the next field. */
  public get position(): number {
    return this.length
  }

  /**
   * Writes an unsigned byte.
   *
   * @param value - The value.
   */
  public byte(value: number): void {
    this.room(1)
    this.view.setUint8(this.length++, value)
  }

  /**
   * Writes an unsigned 16-bit value.
   *
   * @param value - The value.
   */
  public word(value: number): void {
    this.room(2)
    this.view.setUint16(this.length, value, true)
    this.length += 2
  }

  /**
   * Writes a signed 16-bit value.
   *
   * @param value - The value.
   */
  public short(value: number): void {
    this.room(2)
    this.view.setInt16(this.length, value, true)
    this.length += 2
  }

  /**
   * Writes an unsigned 32-bit value.
   *
   * @param value - The value.
   */
  public dword(value: number): void {
    this.room(4)
    this.view.setUint32(this.length, value, true)
    this.length += 4
  }

  /**
   * Writes a signed 32-bit value.
   *
   * @param value - The value.
   */
  public long(value: number): void {
    this.room(4)
    this.view.setInt32(this.length, value, true)
    this.length += 4
  }

  /**
   * Writes an unsigned 32-bit value in big-endian order (PNG).
   *
   * @param value - The value.
   */
  public bigEndianDword(value: number): void {
    this.room(4)
    this.view.setUint32(this.length, value, false)
    this.length += 4
  }

  /**
   * Writes a 64-bit floating point value.
   *
   * @param value - The value.
   */
  public double(value: number): void {
    this.room(8)
    this.view.setFloat64(this.length, value, true)
    this.length += 8
  }

  /**
   * Writes zero bytes.
   *
   * @param count - How many.
   */
  public zeros(count: number): void {
    this.room(count)
    this.length += count
  }

  /**
   * Writes raw bytes.
   *
   * @param bytes - The data.
   */
  public put(bytes: Uint8Array): void {
    this.room(bytes.byteLength)
    this.buffer.set(bytes, this.length)
    this.length += bytes.byteLength
  }

  /**
   * Writes an Aseprite `STRING`: a 16-bit length and the UTF-8 bytes.
   *
   * @param text - The text.
   */
  public string(text: string): void {
    const encoded: Uint8Array = new TextEncoder().encode(text)
    this.word(encoded.byteLength)
    this.put(encoded)
  }

  /**
   * Overwrites an unsigned 32-bit value already written, for sizes known only at the end.
   *
   * @param position - Where the value is.
   * @param value - The value.
   */
  public patchDword(position: number, value: number): void {
    this.view.setUint32(position, value, true)
  }

  /**
   * Overwrites an unsigned 16-bit value already written.
   *
   * @param position - Where the value is.
   * @param value - The value.
   */
  public patchWord(position: number, value: number): void {
    this.view.setUint16(position, value, true)
  }

  /**
   * Returns what was written.
   *
   * @returns A copy of the written bytes.
   */
  public bytes(): Uint8Array {
    return this.buffer.slice(0, this.length)
  }

  private room(count: number): void {
    if (this.length + count <= this.buffer.byteLength) return
    const grown: Uint8Array = new Uint8Array(Math.max(this.buffer.byteLength * 2, this.length + count))
    grown.set(this.buffer)
    this.buffer = grown
    this.view = new DataView(grown.buffer)
  }
}
