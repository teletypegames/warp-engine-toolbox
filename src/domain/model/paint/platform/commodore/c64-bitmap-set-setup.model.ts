/**
 * The settings of a C64 bitmap set as `we.paint.json` keeps them: the region of cells it writes, the base frame, the
 * parts animated on their own, the smaller unions inside a part and the blocks that go into files of their own.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import type { BitmapSetOptions } from '@/domain/model/paint/format/paint-codec.model'

/** Named frames: a part, or a union inside one. */
export interface FrameGroup {
  /** The name, part of the block labels. */
  readonly name: string
  /** The frames, in the order given. */
  readonly frames: readonly number[]
}

/** A part and the smaller unions of its frames. */
export interface BitmapPart extends FrameGroup {
  /** The unions inside the part, in the order given. */
  readonly unions: readonly FrameGroup[]
}

/** A bitmap set's settings, read and checked. */
export interface BitmapSetup {
  /** The cells written. */
  readonly region: {
    /** The first column. */
    readonly column: number
    /** The first row. */
    readonly row: number
    /** The columns. */
    readonly width: number
    /** The rows. */
    readonly height: number
  }
  /** The frame the others are compared with. */
  readonly base: number
  /** The parts. */
  readonly parts: readonly BitmapPart[]
  /** The file suffix of a block, by the block's name without the label; a block not named stays in the main file. */
  readonly files: ReadonlyMap<string, string>
}

const GROUP = /^([a-z][a-z0-9_]*):(.+)$/
const BASE_BLOCKS: readonly string[] = ['base_bmp', 'base_scr', 'base_col']

/** Reads a bitmap set's settings. */
export class BitmapSetups {
  /** No settings: the whole screen, frame 0 as the base, one part of every frame. */
  public static readonly NONE: BitmapSetOptions = { region: null, base: null, parts: null, unions: null, files: null }

  /**
   * Reads and checks the settings against the sprite's size.
   *
   * @param options - The settings as text.
   * @param size - The sprite in cells and frames.
   * @returns The settings.
   * @throws {@link domain/model/shared/message.model!DomainError} When a setting cannot be read or does not fit the sprite.
   */
  public static read(options: BitmapSetOptions, size: { readonly columns: number, readonly rows: number, readonly frames: number }): BitmapSetup {
    const base = Number(options.base ?? 0)
    if (!Number.isInteger(base) || base < 0 || base >= size.frames) throw BitmapSetups.bad('base', String(options.base))
    const every = `scene:0-${String(size.frames - 1)}`
    const unions: FrameGroup[] = BitmapSetups.groups('unions', options.unions ?? '', size.frames)
    const parts: BitmapPart[] = BitmapSetups.parts(BitmapSetups.groups('parts', options.parts ?? every, size.frames), unions)
    BitmapSetups.unique([...parts, ...unions])
    BitmapSetups.assigned(parts, { base, frames: size.frames })
    return { region: BitmapSetups.region(options.region, size), base, parts, files: BitmapSetups.files(options.files ?? '') }
  }

  private static region(text: string | null, size: { readonly columns: number, readonly rows: number }): BitmapSetup['region'] {
    if (text === null) return { column: 0, row: 0, width: size.columns, height: size.rows }
    const match: RegExpExecArray | null = /^(\d+),(\d+),([1-9]\d*),([1-9]\d*)$/.exec(text)
    const [column, row, width, height] = (match?.slice(1) ?? ['0', '0', '0', '0']).map(Number) as [number, number, number, number]
    if (match === null || column + width > size.columns || row + height > size.rows) throw BitmapSetups.bad('region', text)
    return { column, row, width, height }
  }

  private static groups(key: string, text: string, frames: number): FrameGroup[] {
    return BitmapSetups.words(text).map((word: string) => {
      const [, name, list] = GROUP.exec(word) ?? []
      if (name === undefined || list === undefined) throw BitmapSetups.bad(key, word)
      return { name, frames: list.split(',').flatMap((range: string) => BitmapSetups.range(key, range, frames)) }
    })
  }

  private static range(key: string, text: string, frames: number): number[] {
    const match: RegExpExecArray | null = /^(\d+)(?:-(\d+))?$/.exec(text)
    const first = Number(match?.[1] ?? Number.NaN)
    const last = Number(match?.[2] ?? first)
    if (match === null || last < first || last >= frames) throw BitmapSetups.bad(key, text)
    return Array.from({ length: last - first + 1 }, (_unused: unknown, at: number) => first + at)
  }

  private static parts(parts: readonly FrameGroup[], unions: readonly FrameGroup[]): BitmapPart[] {
    const owner = (union: FrameGroup): FrameGroup | undefined => parts.find((part: FrameGroup) => union.frames.every((frame: number) => part.frames.includes(frame)))
    const stray: FrameGroup | undefined = unions.find((union: FrameGroup) => owner(union) === undefined)
    if (stray !== undefined) throw new DomainError(msg('The union {0} is not inside one part.', stray.name))
    return parts.map((part: FrameGroup) => ({ ...part, unions: unions.filter((union: FrameGroup) => owner(union) === part) }))
  }

  private static unique(groups: readonly FrameGroup[]): void {
    const twice: FrameGroup | undefined = groups.find((group: FrameGroup, at: number) => group.name === 'base' || groups.findIndex((other: FrameGroup) => other.name === group.name) !== at)
    if (twice !== undefined) throw new DomainError(msg('The name {0} is used twice or is reserved.', twice.name))
  }

  private static assigned(parts: readonly FrameGroup[], sprite: { readonly base: number, readonly frames: number }): void {
    const listed: number[] = parts.flatMap((part: FrameGroup) => part.frames)
    for (let frame = 0; frame < sprite.frames; frame++) {
      const times: number = listed.filter((other: number) => other === frame).length
      if (times > 1 || (times === 0 && frame !== sprite.base)) throw new DomainError(msg('Frame {0} must be in exactly one part; it is in {1}.', frame, times))
    }
  }

  private static files(text: string): Map<string, string> {
    const entries: [string, string][] = BitmapSetups.words(text).flatMap((word: string) => {
      const [, suffix, list] = GROUP.exec(word) ?? []
      if (suffix === undefined || list === undefined) throw BitmapSetups.bad('files', word)
      return list.split(',').flatMap((block: string) => (block === 'base' ? BASE_BLOCKS : [block])).map((block: string): [string, string] => [block, suffix])
    })
    const twice: [string, string] | undefined = entries.find(([block]: [string, string], at: number) => entries.findIndex(([other]: [string, string]) => other === block) !== at)
    if (twice !== undefined) throw BitmapSetups.bad('files', twice[0])
    return new Map<string, string>(entries)
  }

  private static words(text: string): string[] {
    return text.split(/\s+/).filter((word: string) => word !== '')
  }

  private static bad(key: string, value: string): DomainError {
    return new DomainError(msg('The bitmap set cannot read its setting {0}: {1}', key, value))
  }
}
