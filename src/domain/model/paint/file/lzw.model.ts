/**
 * The LZW compression of GIF image data: variable-length codes from the minimum code size up to 12 bits, a clear
 * code when the table is full, packed least significant bit first.
 *
 * @module
 */
/** The encoder's state. */
interface LzwState {
  readonly bytes: number[]
  buffer: number
  bitCount: number
  table: Map<string, number>
  next: number
  size: number
  prefix: string
  readonly clear: number
  readonly minimum: number
}

/** Compresses GIF image data. */
export class Lzw {
  /**
   * Compresses palette indexes.
   *
   * @param indexes - The indexes, row by row.
   * @param minimum - The minimum code size (the color table's bits, at least 2).
   * @returns The code stream, to be cut into sub-blocks.
   */
  public static encode(indexes: Uint8Array, minimum: number): Uint8Array {
    const clear: number = 1 << minimum
    const state: LzwState = { bytes: [], buffer: 0, bitCount: 0, table: new Map<string, number>(), next: clear + 2, size: minimum + 1, prefix: String(indexes[0] ?? 0), clear, minimum }
    Lzw.output(state, clear)
    for (let at = 1; at < indexes.length; at++) Lzw.step(state, indexes[at] ?? 0)
    Lzw.output(state, Lzw.code(state, state.prefix))
    Lzw.output(state, clear + 1)
    if (state.bitCount > 0) state.bytes.push(state.buffer & 0xff)
    return new Uint8Array(state.bytes)
  }

  private static step(state: LzwState, index: number): void {
    const key = `${state.prefix},${String(index)}`
    if (state.table.has(key)) {
      state.prefix = key
      return
    }
    Lzw.output(state, Lzw.code(state, state.prefix))
    if (state.next < 4096) state.table.set(key, state.next++)
    else Lzw.reset(state)
    state.prefix = String(index)
  }

  private static reset(state: LzwState): void {
    Lzw.output(state, state.clear)
    state.table = new Map<string, number>()
    state.next = state.clear + 2
    state.size = state.minimum + 1
  }

  private static code(state: LzwState, prefix: string): number {
    return state.table.get(prefix) ?? Number(prefix)
  }

  private static output(state: LzwState, code: number): void {
    state.buffer |= code << state.bitCount
    state.bitCount += state.size
    while (state.bitCount >= 8) {
      state.bytes.push(state.buffer & 0xff)
      state.buffer >>>= 8
      state.bitCount -= 8
    }
    if (state.next >= 1 << state.size && state.size < 12) state.size++
  }
}
