/**
 * The {@link domain/repository/paint/compression.repository!CompressionRepository} port implemented with `node:zlib`.
 *
 * @module
 */
import { deflateSync, inflateSync } from 'node:zlib'
import type { CompressionRepository } from '../../../domain/repository/paint/compression.repository'

/** Compresses and decompresses with Node's zlib, synchronously. */
export class ZlibCompressionRepository implements CompressionRepository {
  /**
   * Compresses bytes into a zlib stream.
   *
   * @param bytes - The data.
   * @returns The zlib stream.
   */
  public deflate(bytes: Uint8Array): Uint8Array {
    return new Uint8Array(deflateSync(bytes))
  }

  /**
   * Decompresses a zlib stream.
   *
   * @param bytes - The zlib stream.
   * @returns The data.
   * @throws When the stream is damaged.
   */
  public inflate(bytes: Uint8Array): Uint8Array {
    return new Uint8Array(inflateSync(bytes))
  }
}
