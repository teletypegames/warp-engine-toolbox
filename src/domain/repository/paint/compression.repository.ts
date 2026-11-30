/**
 * Port to zlib, for the image data inside Aseprite and PNG files.
 *
 * @module
 */
/** Port to zlib compression. */
export interface CompressionRepository {
  /**
   * Compresses bytes into a zlib stream.
   *
   * @param bytes - The data.
   * @returns The zlib stream.
   */
  deflate(bytes: Uint8Array): Uint8Array
  /**
   * Decompresses a zlib stream.
   *
   * @param bytes - The zlib stream.
   * @returns The data.
   * @throws When the stream is damaged.
   */
  inflate(bytes: Uint8Array): Uint8Array
}
