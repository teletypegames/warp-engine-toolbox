/**
 * The CRC-32 checksum (ISO-HDLC, the one of PNG chunks).
 *
 * @module
 */
/** Computes CRC-32 checksums. */
export class Crc32 {
  private static readonly TABLE: Uint32Array = Crc32.table()

  /**
   * Computes the checksum of some byte ranges, as if they were one.
   *
   * @param parts - The bytes, in order.
   * @returns The checksum, an unsigned 32-bit value.
   */
  public static of(...parts: Uint8Array[]): number {
    let crc = 0xffffffff
    for (const part of parts) {
      for (const byte of part) crc = (Crc32.TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8)
    }
    return (crc ^ 0xffffffff) >>> 0
  }

  private static table(): Uint32Array {
    const table: Uint32Array = new Uint32Array(256)
    for (let index = 0; index < 256; index++) {
      let value: number = index
      for (let bit = 0; bit < 8; bit++) value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
      table[index] = value >>> 0
    }
    return table
  }
}
