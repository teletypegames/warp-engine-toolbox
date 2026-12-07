/**
 * The TIC-80 text cart for WarpEngine Paint: a sprite's place in a bank (section, bank, first tile), its frames as
 * 8×8 tiles side by side from that tile, the `-- <TILES>` rows (one hex digit a pixel, left to right; an empty tile
 * has no row), replacing only the sprite's own rows in a `.lua` file, and the hash that tells whether the cart changed
 * since the last export.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { Composite } from '@/domain/model/paint/sprite/composite.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** Where a sprite's tiles go. */
export interface Tic80Place {
  /** `TILES` (ids 0–255) or `SPRITES` (ids 256–511). */
  readonly section: 'TILES' | 'SPRITES'
  /** The bank, 0–7. */
  readonly bank: number
  /** The first tile of the first frame, 0–255. */
  readonly tile: number
}

const COLUMNS = 16

/** The id `spr()` takes for the first frame, and the step to the next frame. */
export interface SprId {
  /** The id of the first frame's top-left tile. */
  readonly id: number
  /** How much the id grows from one frame to the next. */
  readonly step: number
}

/** Reads and writes the tiles of a text cart. */
export class Tic80Carts {
  /**
   * Reads a place written as `TILES:0:17`.
   *
   * @param text - The property's text.
   * @returns The place, or `null` when the text is no place.
   */
  public static parsePlace(text: unknown): Tic80Place | null {
    const match: RegExpExecArray | null = typeof text === 'string' ? /^(TILES|SPRITES):([0-7]):(\d{1,3})$/.exec(text) : null
    const [section, bank, tile] = [match?.[1], Number(match?.[2]), Number(match?.[3])]
    return (section === 'TILES' || section === 'SPRITES') && tile <= 255 ? { section, bank, tile } : null
  }

  /**
   * Writes a place as `TILES:0:17`.
   *
   * @param place - The place.
   * @returns The text.
   */
  public static formatPlace(place: Tic80Place): string {
    return `${place.section}:${String(place.bank)}:${String(place.tile)}`
  }

  /**
   * The tile id `spr()` takes for a frame: `id + frame * width-in-tiles`.
   *
   * @param sprite - The sprite.
   * @param place - Its place.
   * @returns The id of the first frame and the step between frames.
   */
  public static sprId(sprite: Sprite, place: Tic80Place): SprId {
    return { id: place.tile + (place.section === 'SPRITES' ? 256 : 0), step: Math.ceil(sprite.width / 8) }
  }

  /**
   * The sprite's tiles as cart rows: every frame's 8×8 tiles, the frames side by side in one band of the bank.
   *
   * @param sprite - The sprite (a multiple of 8 wide and tall).
   * @param place - Its place.
   * @returns The rows by tile index (all of the sprite's tiles, empty ones as all zeros).
   * @throws {@link domain/model/shared/message.model!DomainError} When the size is no multiple of 8 or the frames do not fit in the band.
   */
  public static rows(sprite: Sprite, place: Tic80Place): Map<number, string> {
    const [across, down] = Tic80Carts.tilesOf(sprite, place)
    const rows: Map<number, string> = new Map<number, string>()
    sprite.frames.forEach((_frame: unknown, frame: number) => {
      const pixels: Uint32Array = Composite.values(sprite, frame)
      for (let ty = 0; ty < down; ty++) {
        for (let tx = 0; tx < across; tx++) rows.set(place.tile + frame * across + ty * COLUMNS + tx, Tic80Carts.tile(pixels, sprite.width, tx * 8, ty * 8))
      }
    })
    return rows
  }

  /**
   * The cart's version of a sprite: the frames read back from the rows at its place (hardware color 0 transparent,
   * color n as palette index n + 1).
   *
   * @param sprite - The sprite (its size, frame count and palette).
   * @param place - Its place.
   * @param rows - The section's rows.
   * @returns A copy of the sprite with one layer holding the cart's pixels.
   */
  public static fromCart(sprite: Sprite, place: Tic80Place, rows: ReadonlyMap<number, string>): Sprite {
    const [across, down] = Tic80Carts.tilesOf(sprite, place)
    const cels = sprite.frames.map((_frame: unknown, frame: number) => {
      const pixels: Uint32Array = new Uint32Array(sprite.width * sprite.height)
      for (let ty = 0; ty < down; ty++) {
        for (let tx = 0; tx < across; tx++) Tic80Carts.untile(rows.get(place.tile + frame * across + ty * COLUMNS + tx) ?? '', { pixels, width: sprite.width, left: tx * 8, top: ty * 8 })
      }
      return { kind: 'image' as const, opacity: 255, image: { width: sprite.width, height: sprite.height, pixels } }
    })
    return { ...sprite, layers: [{ name: 'Cart', visible: true, editable: true, background: false, reference: false, opacity: 255 }], cels: [cels], frames: sprite.frames.map((frame) => ({ ...frame })) }
  }

  /**
   * The tile indexes a sprite takes at its place.
   *
   * @param sprite - The sprite.
   * @param place - Its place.
   * @returns The indexes.
   */
  public static ids(sprite: Sprite, place: Tic80Place): number[] {
    return [...Tic80Carts.rows(sprite, place).keys()]
  }

  /**
   * Reads the rows of a section of a text cart.
   *
   * @param lua - The cart's text.
   * @param name - The section (`TILES`, `TILES1`, `SPRITES`, `MAP`…).
   * @param length - The hex digits of a row (64 for a tile, 480 for a map row).
   * @returns The rows by index; empty when the section is missing.
   */
  public static read(lua: string, name: string, length: number = 64): Map<number, string> {
    const rows: Map<number, string> = new Map<number, string>()
    const body: string | undefined = Tic80Carts.body(lua, name)
    for (const match of (body ?? '').matchAll(new RegExp(`^-- (\\d{3}):([0-9a-f]{${String(length)}})$`, 'gm'))) rows.set(Number(match[1]), match[2] ?? '')
    return rows
  }

  /**
   * Writes rows into a section of a text cart, keeping every other row and everything outside the section; empty
   * tiles lose their row, as TIC-80 writes them. A missing section is added at the end.
   *
   * @param lua - The cart's text.
   * @param name - The section.
   * @param changes - The rows to set, by index.
   * @param length - The hex digits of a row (64 for a tile, 480 for a map row).
   * @returns The new text.
   */
  public static write(lua: string, name: string, changes: ReadonlyMap<number, string>, length: number = 64): string {
    const rows = new Map<number, string>([...Tic80Carts.read(lua, name, length), ...changes])
    const lines: string[] = [...rows.entries()].filter(([, hex]) => /[^0]/.test(hex)).sort(([a], [b]) => a - b).map(([index, hex]) => `-- ${String(index).padStart(3, '0')}:${hex}`)
    const section: string = lines.length === 0 ? '' : `-- <${name}>\n${lines.join('\n')}\n-- </${name}>\n`
    const pattern = new RegExp(`-- <${name}>\\n[\\s\\S]*?-- </${name}>\\n?`)
    if (pattern.test(lua)) return lua.replace(pattern, section)
    return section === '' ? lua : `${lua.replace(/\n*$/, '\n')}\n${section}`
  }

  /**
   * A short hash of some rows, to tell whether the cart changed since the export wrote them.
   *
   * @param rows - All rows of a section.
   * @param ids - The tile indexes that matter.
   * @returns The hash, 8 hex digits.
   */
  public static hash(rows: ReadonlyMap<number, string>, ids: readonly number[]): string {
    let hash = 0x811c9dc5
    for (const char of ids.map((id: number) => `${String(id)}:${rows.get(id) ?? ''};`).join('')) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0
    return hash.toString(16).padStart(8, '0')
  }

  /**
   * The section name of a place: `TILES`, `TILES1`…, `SPRITES`, `SPRITES1`….
   *
   * @param place - The place.
   * @returns The name.
   */
  public static section(place: Tic80Place): string {
    return place.bank === 0 ? place.section : `${place.section}${String(place.bank)}`
  }

  private static tilesOf(sprite: Sprite, place: Tic80Place): [number, number] {
    if (sprite.width % 8 !== 0 || sprite.height % 8 !== 0) throw new DomainError(msg('A TIC-80 sprite is a multiple of 8 pixels wide and tall; this one is {0}×{1}.', sprite.width, sprite.height))
    const [across, down] = [sprite.width / 8, sprite.height / 8]
    if ((place.tile % COLUMNS) + across * sprite.frames.length > COLUMNS || Math.floor(place.tile / COLUMNS) + down > COLUMNS) {
      throw new DomainError(msg('{0} frames of {1}×{2} tiles do not fit in the bank from tile {3}: pick a tile further left or up.', sprite.frames.length, across, down, place.tile))
    }
    return [across, down]
  }

  private static tile(pixels: Uint32Array, width: number, left: number, top: number): string {
    let hex = ''
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) hex += Math.max(0, Math.min(15, (pixels[(top + y) * width + left + x] ?? 0) - 1)).toString(16)
    }
    return hex
  }

  private static untile(hex: string, at: { readonly pixels: Uint32Array, readonly width: number, readonly left: number, readonly top: number }): void {
    for (let pixel = 0; pixel < 64 && pixel < hex.length; pixel++) {
      const value: number = Number.parseInt(hex.charAt(pixel), 16)
      at.pixels[(at.top + Math.floor(pixel / 8)) * at.width + at.left + (pixel % 8)] = value === 0 || Number.isNaN(value) ? 0 : value + 1
    }
  }

  private static body(lua: string, name: string): string | undefined {
    return new RegExp(`-- <${name}>\\n([\\s\\S]*?)-- </${name}>`).exec(lua)?.[1]
  }
}
