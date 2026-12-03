/**
 * One field of the CI settings form: a key of the CI marker as the host describes it, and the rules on its value.
 *
 * @module
 */
import type { MarkerOptionDescription } from '@/domain/model/host/platform-description.model'
import { msg, type Message } from '@/domain/model/shared/message.model'

/**
 * How a field takes its value: one of the host's values (`choice`), several of them separated by spaces (`multi`, the
 * `disable` key), or free names separated by spaces, checked by the host's pattern and count (`names`).
 */
export type CiFieldKind = 'choice' | 'multi' | 'names'

/** A field of the CI settings form, built from a {@link domain/model/host/platform-description.model!MarkerOptionDescription}. */
export interface CiField {
  /** The marker key, such as `build`. */
  readonly key: string
  /** The caption: the host's label, or the key itself when the host sends none. */
  readonly caption: string
  /** The help text: the host's description of the key. */
  readonly help: string
  /** The part of the pipeline the key belongs to; `''` when the host does not say. */
  readonly group: string
  /** How the field takes its value. */
  readonly kind: CiFieldKind
  /** The values the host allows; empty for a `names` field. */
  readonly values: readonly string[]
  /** The JavaScript regular expression source every name must match, or `null` for any name. */
  readonly pattern: string | null
  /** The most names the field may hold, or `null` for no limit. */
  readonly max: number | null
}

/** A problem of the CI marker: the key it is about (`null` for the marker as a whole) and what is wrong. */
export interface CiProblem {
  /** The marker key, or `null` when the problem names none. */
  readonly key: string | null
  /** What is wrong; a problem the host sent is its own English text without arguments. */
  readonly message: Message
}

const MULTI_KEYS: ReadonlySet<string> = new Set(['disable'])
const BOOLEANS: Readonly<Record<string, string>> = { true: 'on', yes: 'on', false: 'off', no: 'off' }
const KEY_PROBLEM = /^([A-Za-z_][A-Za-z0-9_-]*):\s*(.+)$/

/** The rules of one CI settings field: building it from the host's description, reading and checking its value. */
export class CiFields {
  /**
   * Builds the field of a marker key.
   *
   * @param option - The key as the host describes it.
   * @returns The field.
   */
  public static of(option: MarkerOptionDescription): CiField {
    return {
      key: option.name, caption: option.label?.trim() ? option.label : option.name, help: option.description,
      group: option.group ?? '', kind: CiFields.kind(option), values: option.values,
      pattern: option.pattern ? CiFields.pattern(option.pattern) : null, max: option.list ?? null
    }
  }

  /**
   * Turns a Ruby regular expression source into a JavaScript one: `\A` becomes `^`, `\z` and `\Z` become `$`.
   *
   * @param source - The Ruby source.
   * @returns The JavaScript source, or `null` when it does not compile in JavaScript.
   */
  public static pattern(source: string): string | null {
    const translated: string = source.replace(/\\A/g, '^').replace(/\\[zZ]/g, '$')
    try {
      new RegExp(translated)
      return translated
    } catch {
      return null
    }
  }

  /**
   * Reads a value as the marker holds it into the form's value: trimmed, single-spaced, and a YAML boolean
   * (`true`, `yes`, `false`, `no`) as `on` or `off` when the field takes that word.
   *
   * @param field - The field.
   * @param raw - The marker's value.
   * @returns The form's value; `''` for not set.
   */
  public static read(field: CiField, raw: string): string {
    const value: string = raw.trim().replace(/\s+/g, ' ')
    const word: string | undefined = BOOLEANS[value.toLowerCase()]
    return field.kind === 'choice' && word && !field.values.includes(value) && field.values.includes(word) ? word : value
  }

  /**
   * Checks a form value against the host's description: a value it allows, names that match its pattern, no more
   * names than it takes.
   *
   * @param field - The field.
   * @param value - The form's value; `''` is always fine (the default).
   * @returns The problems; empty when the value is fine.
   */
  public static problems(field: CiField, value: string): CiProblem[] {
    if (value === '') return []
    if (field.kind === 'choice') return field.values.includes(value) ? [] : [CiFields.notAValue(field, value)]
    const items: string[] = value.split(' ')
    const problems: CiProblem[] = items.filter((item: string) => !CiFields.allows(field, item)).map((item: string) => CiFields.notAValue(field, item))
    if (new Set(items).size < items.length) problems.push({ key: field.key, message: msg('{0}: a value is given twice', field.key) })
    if (field.max !== null && items.length > field.max) problems.push({ key: field.key, message: msg('{0}: at most {1} names', field.key, field.max) })
    return problems
  }

  /**
   * Turns the problems the host sent (`key: what is wrong`) into problems on their keys.
   *
   * @param texts - The host's problem texts.
   * @returns One problem per text; its key is `null` when the text names none.
   */
  public static fromHost(texts: readonly string[]): CiProblem[] {
    return texts.map((text: string) => ({ key: KEY_PROBLEM.exec(text)?.[1] ?? null, message: { text, args: [] } }))
  }

  private static kind(option: MarkerOptionDescription): CiFieldKind {
    if (MULTI_KEYS.has(option.name)) return 'multi'
    return option.values.length === 0 ? 'names' : 'choice'
  }

  private static allows(field: CiField, item: string): boolean {
    if (field.kind === 'multi') return field.values.includes(item)
    return field.pattern === null || new RegExp(field.pattern).test(item)
  }

  private static notAValue(field: CiField, value: string): CiProblem {
    return { key: field.key, message: msg('{0}: "{1}" is not a value it takes', field.key, value) }
  }
}
