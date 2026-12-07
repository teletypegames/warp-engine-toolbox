/**
 * An ACME source read for its data: the labels split it into sections, each with its `!byte` (`!by`, `!8`), `!word`
 * (`!wo`, `!16`) and `!fill` values and its `!bin` (`!binary`) includes; `NAME = value` assignments give the symbols
 * the values may use; `;` starts a comment. A line that is code, not data, is noted in its section. A value the
 * import cannot evaluate is kept as an error with its line, which fails the import of its section — never a wrong
 * byte, and no failure for the sections not imported.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import type { Message } from '@/domain/model/shared/message.model'
import { AcmeExpressions } from '@/domain/model/paint/import/acme-expression.model'

/** A piece of a section's data. */
export type AcmeItem =
  | {
    /** Bytes written by `!byte`, `!word` or `!fill`. */
    readonly kind: 'bytes'
    /** The source line (1-based). */
    readonly line: number
    /** The bytes. */
    readonly bytes: readonly number[]
  }
  | {
    /** Data whose value the import cannot evaluate or that is out of range: an error when the data is imported. */
    readonly kind: 'error'
    /** The source line (1-based). */
    readonly line: number
    /** What is wrong, with the line. */
    readonly detail: Message
  }
  | {
    /** A binary file included by `!bin`. */
    readonly kind: 'bin'
    /** The source line (1-based). */
    readonly line: number
    /** The file's path as written, relative to the source. */
    readonly path: string
    /** How many bytes to take, or `null` for the rest of the file. */
    readonly size: number | null
    /** How many bytes to skip first. */
    readonly skip: number
  }

/** The data under one label. */
export interface AcmeSection {
  /** The label, or `null` for what comes before the first label. */
  readonly label: string | null
  /** The label's line (1-based; 0 for the part before the first label). */
  readonly line: number
  /** The data, in order. */
  readonly items: AcmeItem[]
  /** The lines of code (not data) in the section. */
  readonly code: number[]
}

const LABEL = /^([A-Za-z_.][\w.]*):?(?:\s+(.*))?$/
const INDENTED_LABEL = /^\s+([A-Za-z_.][\w.]*):(.*)$/
const ASSIGNMENT = /^\s*([A-Za-z_.][\w.]*)\s*=\s*(.+)$/
const DIRECTIVE = /^!(\w+)\s*(.*)$/
const MNEMONICS: ReadonlySet<string> = new Set('adc and asl bcc bcs beq bit bmi bne bpl brk bvc bvs clc cld cli clv cmp cpx cpy dec dex dey eor inc inx iny jmp jsr lda ldx ldy lsr nop ora pha php pla plp rol ror rti rts sbc sec sed sei sta stx sty tax tay tsx txa txs tya'.split(' '))

/** Where a statement is: its section, its line and the symbols. */
interface Place {
  readonly section: AcmeSection
  readonly line: number
  readonly symbols: ReadonlyMap<string, number>
}

/** Reads one data directive's operands. */
type Reader = (operands: string, at: Place) => AcmeItem

/** Reads ACME sources. */
export class AcmeSources {
  private static readonly READERS: ReadonlyMap<string, Reader> = AcmeSources.readers()

  /**
   * Reads a source into its sections.
   *
   * @param text - The source.
   * @returns The sections in order; the first is the part before any label (often empty).
   */
  public static parse(text: string): AcmeSection[] {
    const lines: string[] = text.split(/\r?\n/).map((line: string) => AcmeSources.uncomment(line).trimEnd())
    const symbols: Map<string, number> = AcmeSources.symbols(lines)
    const sections: AcmeSection[] = [{ label: null, line: 0, items: [], code: [] }]
    lines.forEach((line: string, index: number) => {
      if (line.trim() === '' || ASSIGNMENT.test(line)) return
      const split: { readonly label: string | null, readonly rest: string } = AcmeSources.label(line)
      if (split.label !== null) sections.push({ label: split.label, line: index + 1, items: [], code: [] })
      const section: AcmeSection | undefined = sections.at(-1)
      if (section !== undefined && split.rest !== '') AcmeSources.statement(split.rest, { section, line: index + 1, symbols })
    })
    return sections
  }

  private static symbols(lines: readonly string[]): Map<string, number> {
    const pending: [string, string][] = lines.flatMap((line: string) => {
      const match: RegExpExecArray | null = ASSIGNMENT.exec(line)
      return match?.[1] === undefined || match[2] === undefined ? [] : [[match[1], match[2]] as [string, string]]
    })
    const symbols: Map<string, number> = new Map<string, number>()
    for (let progress = true; progress;) {
      progress = false
      for (const [name, value] of pending.filter(([key]) => !symbols.has(key))) {
        const evaluated: number | null = AcmeExpressions.evaluate(value, symbols)
        if (evaluated === null) continue
        symbols.set(name, evaluated)
        progress = true
      }
    }
    return symbols
  }

  private static label(line: string): { readonly label: string | null, readonly rest: string } {
    const indented: RegExpExecArray | null = INDENTED_LABEL.exec(line)
    if (indented?.[1] !== undefined) return { label: indented[1], rest: (indented[2] ?? '').trim() }
    const match: RegExpExecArray | null = /^\s/.test(line) ? null : LABEL.exec(line)
    return match === null ? { label: null, rest: line.trim() } : AcmeSources.leading(match, line)
  }

  private static leading(match: RegExpExecArray, line: string): { readonly label: string | null, readonly rest: string } {
    const [, name = '', rest = ''] = match
    return AcmeSources.mnemonic(name, line) ? { label: null, rest: line.trim() } : { label: name, rest: rest.trim() }
  }

  private static mnemonic(name: string, line: string): boolean {
    return MNEMONICS.has(name.toLowerCase()) && !line.startsWith(`${name}:`)
  }

  private static statement(text: string, at: Place): void {
    const directive: RegExpExecArray | null = DIRECTIVE.exec(text)
    const read: Reader | undefined = AcmeSources.READERS.get(directive?.[1]?.toLowerCase() ?? '')
    if (read === undefined) at.section.code.push(at.line)
    else at.section.items.push(AcmeSources.read(read, directive?.[2] ?? '', at))
  }

  private static read(reader: Reader, operands: string, at: Place): AcmeItem {
    try {
      return reader(operands, at)
    } catch (error: unknown) {
      if (error instanceof DomainError) return { kind: 'error', line: at.line, detail: error.detail }
      throw error
    }
  }

  private static values(text: string, at: Pick<Place, 'line' | 'symbols'>): number[] {
    return AcmeSources.split(text).map((part: string) => {
      const value: number | null = AcmeExpressions.evaluate(part, at.symbols)
      if (value === null) throw new DomainError(msg('Line {0}: the import cannot evaluate "{1}".', at.line, part.trim()))
      return value
    })
  }

  private static bin(text: string, at: Pick<Place, 'line' | 'symbols'>): AcmeItem {
    const match: RegExpExecArray | null = /^"([^"]+)"\s*(?:,(.*))?$/.exec(text.trim())
    if (match?.[1] === undefined) throw new DomainError(msg('Line {0}: the import cannot evaluate "{1}".', at.line, text.trim()))
    const [size, skip] = match[2] === undefined ? [] : AcmeSources.split(match[2]).map((part: string) => (part.trim() === '' ? null : AcmeSources.values(part, at)[0] ?? null))
    return { kind: 'bin', line: at.line, path: match[1], size: size ?? null, skip: skip ?? 0 }
  }

  private static readers(): Map<string, Reader> {
    const bytes: Reader = (operands: string, at: Place): AcmeItem => ({ kind: 'bytes', line: at.line, bytes: AcmeSources.values(operands, at).map((value: number) => AcmeSources.byte(value, at.line)) })
    const words: Reader = (operands: string, at: Place): AcmeItem => ({ kind: 'bytes', line: at.line, bytes: AcmeSources.values(operands, at).flatMap((value: number) => AcmeSources.word(value, at.line)) })
    const fill: Reader = (operands: string, at: Place): AcmeItem => ({ kind: 'bytes', line: at.line, bytes: AcmeSources.fill(AcmeSources.values(operands, at), at.line) })
    const bin: Reader = (operands: string, at: Place): AcmeItem => AcmeSources.bin(operands, at)
    return new Map<string, Reader>([['byte', bytes], ['by', bytes], ['8', bytes], ['08', bytes], ['word', words], ['wo', words], ['16', words], ['fill', fill], ['fi', fill], ['bin', bin], ['binary', bin]])
  }

  private static fill(values: readonly number[], line: number): number[] {
    const [count = 0, value = 0] = values
    return Array.from({ length: count }, () => AcmeSources.byte(value, line))
  }

  private static byte(value: number, line: number): number {
    if (value < -128 || value > 255) throw new DomainError(msg('Line {0}: {1} does not fit in a byte.', line, value))
    return value & 0xff
  }

  private static word(value: number, line: number): number[] {
    if (value < -32768 || value > 65535) throw new DomainError(msg('Line {0}: {1} does not fit in a word.', line, value))
    return [value & 0xff, (value >> 8) & 0xff]
  }

  private static split(text: string): string[] {
    return text.split(',').filter((part: string, index: number, all: string[]) => part.trim() !== '' || index < all.length - 1)
  }

  private static uncomment(line: string): string {
    let quoted = false
    for (let at = 0; at < line.length; at++) {
      if (line[at] === '"') quoted = !quoted
      else if (line[at] === ';' && !quoted) return line.slice(0, at)
    }
    return line
  }
}
