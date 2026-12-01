/**
 * The rules of *Import from File*: which form a file is read in, which of its data an import takes (all of it, or
 * the sections of chosen labels), and where the trial export first differs from the original.
 *
 * @module
 */
import { DomainError, msg } from '../shared/message.model'
import type { Message } from '../shared/message.model'
import type { PixelImage } from './pixel-image.model'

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
    /** The export would write another file: the form's extension is not the original's. */
    readonly kind: 'extension'
    /** The file the export would write, relative to the project. */
    readonly path: string
  }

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
   * A picture's rows of palette indexes.
   *
   * @param image - The picture.
   * @returns The rows, top to bottom.
   */
  public static rows(image: PixelImage): number[][] {
    return Array.from({ length: image.height }, (_unused: unknown, y: number) => Array.from(image.pixels.subarray(y * image.width, (y + 1) * image.width)))
  }
}
