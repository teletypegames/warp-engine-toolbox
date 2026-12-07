/**
 * The inverse of {@link domain/model/paint/platform/commodore/c64-screens.model!C64Screens}: a screen set's export read back, by its info
 * block, into its bands, row colors and character codes, and drawn into one picture a frame.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { ScreenSets } from '@/domain/model/paint/platform/commodore/c64-screen-set.model'
import type { DecodeJob } from '@/domain/model/paint/format/paint-codec.model'
import type { RowColors, ScreenChar } from '@/domain/model/paint/platform/commodore/c64-screen-set.model'
import type { ScreenOptions } from '@/domain/model/paint/format/paint-codec.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'

/** A band as read: its rows, its first code and its characters by code. */
export interface ReadBand {
  /** How many character rows. */
  readonly rows: number
  /** The code of its first character. */
  readonly first: number
  /** Its characters, from the first code on. */
  readonly chars: readonly ScreenChar[]
}

/** A screen set's export, read. */
export interface ScreenSetData {
  /** The bands, top to bottom. */
  readonly bands: readonly ReadBand[]
  /** The colors of every character row. */
  readonly rows: readonly RowColors[]
  /** The character codes of every frame, row by row. */
  readonly maps: readonly (readonly number[])[]
  /** The color RAM values of every frame, cell by cell, or `null` when each character has its color. */
  readonly colorMaps: readonly (readonly number[])[] | null
}

/** Where one cell is drawn from and to. */
interface CellAt {
  readonly data: ScreenSetData
  readonly owner: readonly ReadBand[]
  readonly frame: number
  readonly cell: number
  readonly code: number
  readonly columns: number
  readonly width: number
}

/** Reads screen sets back. */
export class C64ScreensDecoder {
  /**
   * Reads a screen set's export.
   *
   * @param bytes - The blocks one after the other, the info block first.
   * @param columns - The cells of a character row.
   * @returns The data.
   * @throws {@link domain/model/shared/message.model!DomainError} When the data ends early or goes on.
   */
  public static read(bytes: Uint8Array, columns: number): ScreenSetData {
    const reader = new Reader(bytes)
    const [count, frames, flags] = reader.take(3)
    const heads: number[][] = Array.from({ length: count ?? 0 }, () => reader.take(3))
    const cellColors: boolean = ((flags ?? 0) & ScreenSets.FLAG_CELL_COLORS) !== 0
    const bands: ReadBand[] = heads.map(([rows, first, size]) => C64ScreensDecoder.band(reader, { rows: rows ?? 0, first: first ?? 0, count: size === 0 ? 256 : size ?? 0 }, cellColors))
    const charRows: number = bands.reduce((sum: number, band: ReadBand) => sum + band.rows, 0)
    const rows: RowColors[] = Array.from({ length: charRows }, (): RowColors => {
      const [background, d022, d023] = reader.take(3)
      return [background ?? 0, d022 ?? 0, d023 ?? 0]
    })
    const raw: boolean = ((flags ?? 0) & ScreenSets.FLAG_RAW_MAP) !== 0
    const maps: number[][] = []
    const colorMaps: number[][] = []
    for (let frame = 0; frame < (frames ?? 0); frame++) {
      maps.push(reader.values(charRows * columns, raw))
      if (cellColors) colorMaps.push(reader.values(charRows * columns, raw))
    }
    reader.end()
    return { bands, rows, maps, colorMaps: cellColors ? colorMaps : null }
  }

  /**
   * Draws every frame of a screen set's export.
   *
   * @param job - The data and the preset's canvas.
   * @returns One picture a frame, as palette indexes (the hardware color plus one).
   * @throws {@link domain/model/shared/message.model!DomainError} When the data does not fit the canvas.
   */
  public static decode(job: DecodeJob): PixelImage[] {
    const columns: number = job.size.width / 4
    const data: ScreenSetData = C64ScreensDecoder.read(job.bytes, columns)
    if (data.rows.length * 8 !== job.size.height) throw new DomainError(msg('The screen set has {0} character rows; this preset\'s canvas has {1}.', data.rows.length, job.size.height / 8))
    const owner: ReadBand[] = data.bands.flatMap((band: ReadBand) => Array.from({ length: band.rows }, () => band))
    return data.maps.map((codes: readonly number[], frame: number) => {
      const pixels: Uint32Array = new Uint32Array(job.size.width * job.size.height)
      codes.forEach((code: number, cell: number) => {
        C64ScreensDecoder.cell(pixels, { data, owner, frame, cell, code, columns, width: job.size.width })
      })
      return { width: job.size.width, height: job.size.height, pixels }
    })
  }

  /**
   * The settings that write a screen set's export back the same: its bands (each may grow to code 255), its row
   * colors, stable codes with the data as the current export, and its color and map forms.
   *
   * @param bytes - The export's blocks one after the other.
   * @param columns - The cells of a character row.
   * @returns The settings.
   * @throws {@link domain/model/shared/message.model!DomainError} When the data is not a screen set.
   */
  public static options(bytes: Uint8Array, columns: number): ScreenOptions {
    const data: ScreenSetData = C64ScreensDecoder.read(bytes, columns)
    const flags: number = bytes[2] ?? 0
    return {
      bands: data.bands.map((band: ReadBand) => `${String(band.rows)}:${String(band.first)}:${String(256 - band.first)}`).join(' '),
      rows: data.rows.map((colors: RowColors) => colors.join(',')).join(' '),
      codes: 'stable', fixed: null, colors: (flags & ScreenSets.FLAG_CELL_COLORS) === 0 ? null : 'cell', map: (flags & ScreenSets.FLAG_RAW_MAP) === 0 ? null : 'raw', previous: bytes
    }
  }

  private static cell(pixels: Uint32Array, at: CellAt): void {
    const row: number = Math.floor(at.cell / at.columns)
    const char: ScreenChar = C64ScreensDecoder.charAt(at, row)
    const colors: number[] = [...(at.data.rows[row] ?? [0, 0, 0]), C64ScreensDecoder.own(at, char)]
    C64ScreensDecoder.paint(pixels, { width: at.width, x: (at.cell % at.columns) * 4, y: row * 8 }, char.bitmap, colors)
  }

  private static charAt(at: CellAt, row: number): ScreenChar {
    const band: ReadBand | undefined = at.owner[row]
    return band?.chars[at.code - band.first] ?? { bitmap: [], color: 0 }
  }

  private static own(at: CellAt, char: ScreenChar): number {
    const map: readonly number[] | undefined = at.data.colorMaps?.[at.frame]
    return map === undefined ? Math.max(0, char.color) : (map[at.cell] ?? 0) & 7
  }

  private static band(reader: Reader, head: { readonly rows: number, readonly first: number, readonly count: number }, cellColors: boolean): ReadBand {
    const bitmaps: number[][] = Array.from({ length: head.count }, () => reader.take(8))
    const colors: number[] = cellColors ? [] : reader.take(head.count)
    const chars: ScreenChar[] = bitmaps.map((bitmap: number[], at: number) => ({ bitmap, color: !cellColors && ScreenSets.usesOwn(bitmap) ? (colors[at] ?? 0) & 7 : -1 }))
    return { rows: head.rows, first: head.first, chars }
  }

  private static paint(pixels: Uint32Array, at: { readonly width: number, readonly x: number, readonly y: number }, bitmap: readonly number[], colors: readonly number[]): void {
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 4; x++) pixels[(at.y + y) * at.width + at.x + x] = (colors[((bitmap[y] ?? 0) >> (6 - 2 * x)) & 3] ?? 0) + 1
    }
  }
}

/** Takes bytes from the front of the data. */
class Reader {
  private at = 0

  /**
   * Starts at the first byte.
   *
   * @param bytes - The data.
   */
  public constructor(private readonly bytes: Uint8Array) {}

  /**
   * Takes bytes.
   *
   * @param count - How many.
   * @returns The bytes.
   * @throws {@link domain/model/shared/message.model!DomainError} When the data ends first.
   */
  public take(count: number): number[] {
    if (this.at + count > this.bytes.length) throw new DomainError(msg('The screen set ends early, at byte {0}.', this.bytes.length))
    const taken: number[] = Array.from(this.bytes.subarray(this.at, this.at + count))
    this.at += count
    return taken
  }

  /**
   * Takes values: unpacked, or packed by runs (a byte below $80: that many plus one values follow; $80 or more: the
   * next value repeated b - $7D times).
   *
   * @param count - How many values.
   * @param raw - `true` when they are not packed.
   * @returns The values.
   */
  public values(count: number, raw: boolean): number[] {
    if (raw) return this.take(count)
    const out: number[] = []
    while (out.length < count) {
      const [head] = this.take(1)
      if ((head ?? 0) < 0x80) out.push(...this.take((head ?? 0) + 1))
      else out.push(...Array<number>((head ?? 0) - 0x7d).fill(this.take(1)[0] ?? 0))
    }
    return out.slice(0, count)
  }

  /**
   * Fails when bytes are left.
   *
   * @throws {@link domain/model/shared/message.model!DomainError} When the data goes on.
   */
  public end(): void {
    if (this.at !== this.bytes.length) throw new DomainError(msg('The screen set goes on after its last frame, at byte {0}.', this.at))
  }
}
