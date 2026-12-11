/**
 * The rules of *Import from File*: which form a file is read in, which of its data an import takes (all of it, or
 * the sections of chosen labels), and where the trial export first differs from the original.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import type { Message } from '@/domain/model/shared/message.model'
import type { C64Colors } from '@/domain/model/paint/format/shared-colors.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'

/** A section of a source with its data resolved (the `!bin` includes read). */
export interface ResolvedSection {
  /** The label, or `null` for the part before the first label (or a binary file). */
  readonly label: string | null
  /** The bytes. */
  readonly bytes: readonly number[]
  /** The lines of code (not data) in it. */
  readonly code: readonly number[]
  /** Why its data cannot be read (a value the import cannot evaluate), or `null`. */
  readonly error: Message | null
}

/** The data one imported sprite is made of. */
export interface ImportChoice {
  /** The label, or `null` for all the data of the file. */
  readonly label: string | null
  /** The bytes. */
  readonly bytes: Uint8Array
  /** The lines of code skipped in the chosen sections. */
  readonly skipped: readonly number[]
}

/** Where a trial export first differs from the original. */
export type ImportDifference =
  | {
    /** A source differs on a line (1-based). */
    readonly kind: 'line'
    /** The line. */
    readonly at: number
  }
  | {
    /** A binary differs at a byte offset (or one is longer). */
    readonly kind: 'offset'
    /** The offset. */
    readonly at: number
  }
  | {
    /** A TIC-80 cart's tile differs (or the export writes a tile the cart leaves empty). */
    readonly kind: 'tile'
    /** The tile's index in its section. */
    readonly at: number
  }
  | {
    /** The export would write another file: the form's extension is not the original's. */
    readonly kind: 'extension'
    /** The file the export would write, relative to the project. */
    readonly path: string
  }

const NO_COLORS: C64Colors = { background: 0, d022: 0, d023: 0, d025: 0, d026: 0 }

const SOURCE_EXTENSIONS: Readonly<Record<string, string>> = { asm: 'acme', s: 'acme', a: 'acme', inc: 'acme', src: 'acme', c: 'c', h: 'c' }

/** The rules of an import. */
export class ImportSources {
  /**
   * The form a file is read in, by its extension.
   *
   * @param path - The file.
   * @returns `acme` for an assembler source, `c` for a C source, else `bin`.
   */
  public static formOf(path: string): string {
    return SOURCE_EXTENSIONS[/\.([^./\\]+)$/.exec(path)?.[1]?.toLowerCase() ?? ''] ?? 'bin'
  }

  /**
   * The data the import takes.
   *
   * @param sections - The source's sections.
   * @param labels - The labels to import, one sprite each, or `null` for all the data of the file as one sprite.
   * @returns One choice per sprite.
   * @throws {@link domain/model/shared/message.model!DomainError} When a label is not in the source, holds no data, the file holds none, or the data taken cannot be read.
   */
  public static choose(sections: readonly ResolvedSection[], labels: readonly string[] | null): ImportChoice[] {
    const broken: ResolvedSection | undefined = sections.find((section: ResolvedSection) => section.error !== null && (labels === null || labels.includes(section.label ?? '')))
    if (broken?.error !== null && broken?.error !== undefined) throw new DomainError(broken.error)
    if (labels === null) {
      const bytes: number[] = sections.flatMap((section: ResolvedSection) => [...section.bytes])
      if (bytes.length === 0) throw new DomainError(msg('The file holds no data.'))
      return [{ label: null, bytes: Uint8Array.from(bytes), skipped: sections.flatMap((section: ResolvedSection) => [...section.code]) }]
    }
    return labels.map((label: string) => {
      const section: ResolvedSection | undefined = sections.find((item: ResolvedSection) => item.label === label)
      if (section === undefined) throw new DomainError(msg('The file has no label {0}.', label))
      if (section.bytes.length === 0) throw new DomainError(msg('The label {0} holds no data.', label))
      return { label, bytes: Uint8Array.from(section.bytes), skipped: section.code }
    })
  }

  /**
   * Where a trial export first differs from the original file.
   *
   * @param original - The original file's bytes.
   * @param trial - What the export writes: a source's text, or a binary's bytes.
   * @returns The first differing line of a source or offset of a binary, or `null` when they are the same.
   */
  public static difference(original: Uint8Array, trial: string | Uint8Array): ImportDifference | null {
    if (typeof trial === 'string') {
      const [left, right] = [new TextDecoder().decode(original).split('\n'), trial.split('\n')]
      const at: number = Array.from({ length: Math.max(left.length, right.length) }, (_unused: unknown, line: number) => line).find((line: number) => left[line] !== right[line]) ?? -1
      return at < 0 ? null : { kind: 'line', at: at + 1 }
    }
    const at: number = Array.from({ length: Math.max(original.length, trial.length) }, (_unused: unknown, index: number) => index).find((index: number) => original[index] !== trial[index]) ?? -1
    return at < 0 ? null : { kind: 'offset', at }
  }

  /**
   * Checks the shared colors given for an import.
   *
   * @param given - The colors given (some keys may be left out).
   * @param keys - The colors the format needs.
   * @param limit - The highest color number of the profile.
   * @returns The colors, a key left out (and not needed) 0.
   * @throws {@link domain/model/shared/message.model!DomainError} When a needed key is missing or a value is not a whole number from 0 to the limit.
   */
  public static colors(given: Partial<C64Colors>, keys: readonly (keyof C64Colors)[], limit: number): C64Colors {
    const missing: (keyof C64Colors)[] = keys.filter((key: keyof C64Colors) => given[key] === undefined)
    if (missing.length > 0) throw new DomainError(msg('The format needs the shared colors {0}; missing: {1}.', keys.join(', '), missing.join(', ')))
    const wrong: [string, number] | undefined = Object.entries(given).find((pair): pair is [string, number] => typeof pair[1] === 'number' && (!Number.isInteger(pair[1]) || pair[1] < 0 || pair[1] > limit))
    if (wrong !== undefined) throw new DomainError(msg('The shared color {0}={1} is out of range: the colors are 0–{2}.', wrong[0], wrong[1], limit))
    return { ...NO_COLORS, ...given }
  }

  /**
   * Tells whether given shared colors differ from the stored ones.
   *
   * @param given - The colors given (only these keys are compared).
   * @param stored - The colors of `we.paint.json`.
   * @returns `true` when a given color is not the stored one.
   */
  public static differ(given: Partial<C64Colors>, stored: C64Colors): boolean {
    return (Object.keys(given) as (keyof C64Colors)[]).some((key: keyof C64Colors) => given[key] !== undefined && given[key] !== stored[key])
  }

  /**
   * Shared colors as text.
   *
   * @param colors - The colors.
   * @returns `key=value` pairs, comma separated (`background=6, d022=11`).
   */
  public static colorText(colors: Partial<C64Colors>): string {
    return Object.entries(colors).map(([key, value]) => `${key}=${String(value)}`).join(', ')
  }

  /**
   * A picture's rows of palette indexes.
   *
   * @param image - The picture.
   * @returns The rows, top to bottom.
   */
  public static rows(image: PixelImage): number[][] {
    return Array.from({ length: image.height }, (_unused: unknown, y: number) => Array.from(image.pixels.subarray(y * image.width, (y + 1) * image.width)))
  }
}
