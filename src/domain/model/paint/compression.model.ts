/**
 * The zlib functions the file codecs of WarpEngine Paint take as arguments: the model has no zlib of its own, the
 * service hands in the one of {@link domain/repository/paint/compression.repository!CompressionRepository}.
 *
 * @module
 */
/** Compresses bytes into a zlib stream. */
export type Deflate = (bytes: Uint8Array) => Uint8Array

/** Decompresses a zlib stream. */
export type Inflate = (bytes: Uint8Array) => Uint8Array

/** The two zlib functions together. */
export interface Zlib {
  /** Compresses. */
  readonly deflate: Deflate
  /** Decompresses. */
  readonly inflate: Inflate
}
