/**
 * The named tags a host declares (a tag key with a closed list of values) and the `tags` of a project's metadata.
 *
 * @module
 */

/** One value a named tag may take. */
export interface NamedTagValue {
  /** The value key written into the metadata, such as `adaptation`. */
  readonly key: string
  /** The value's full label, such as `Adaptation`; the key when the host gives none. */
  readonly label: string
}

/** One named tag the host declares. */
export interface NamedTag {
  /** The tag key, such as `origin`. */
  readonly key: string
  /** The tag's label, such as `Origin`; the key when the host gives none. */
  readonly label: string
  /** What the tag means, or `null`. */
  readonly description: string | null
  /** The values the tag may take, in the host's order. */
  readonly values: readonly NamedTagValue[]
}

/** A metadata's tags: tag key → value key, `null` for a tag a publish removes. */
export type TagAssignments = Readonly<Record<string, string | null>>

/** Rules on {@link NamedTag} values and on the `tags` of the metadata. */
export class NamedTags {
  /**
   * The named tags of a platform's metadata schema: one per member of its `tags` property that lists its values in
   * `enum`; the labels come from `x-labels` and from the description's `Label: description` form.
   *
   * @param schema - The metadata schema as JSON data.
   * @returns The tags in the schema's order; none when the schema (an older engine) has no `tags` property.
   */
  public static fromSchema(schema: unknown): NamedTag[] {
    const properties: unknown = NamedTags.record(NamedTags.record(NamedTags.record(schema)['properties'])['tags'])['properties']
    return Object.entries(NamedTags.record(properties)).flatMap(([key, spec]: [string, unknown]) => {
      const tag: NamedTag | null = NamedTags.tag(key, NamedTags.record(spec))
      return tag ? [tag] : []
    })
  }

  /**
   * Reads the `tags` of a metadata: a JSON object of tag key to value key, or the Lua header form
   * `origin=adaptation, content=handwritten` (`;` and `:` are accepted as separators too).
   *
   * @param value - The `tags` value of the metadata.
   * @returns The assignments; a blank value becomes `null`; none when the value is neither an object nor a string.
   */
  public static parse(value: unknown): TagAssignments {
    if (typeof value === 'string') return NamedTags.parseText(value)
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, each]: [string, unknown]) => [key, typeof each === 'string' && each.trim() !== '' ? each : null]))
  }

  /**
   * Writes tags in the Lua header form.
   *
   * @param tags - The assignments; a `null` value is left out.
   * @returns The text, such as `origin=adaptation, content=handwritten`; empty when no tag has a value.
   */
  public static format(tags: TagAssignments): string {
    return Object.entries(tags).filter(([, value]: [string, string | null]) => value !== null).map(([key, value]: [string, string | null]) => `${key}=${value ?? ''}`).join(', ')
  }

  private static parseText(text: string): TagAssignments {
    const pairs: [string, string | null][] = text.split(/[,;]/).map((pair: string): [string, string | null] => {
      const [key = '', value = ''] = pair.split(/[=:](.*)/s)
      return [key.trim(), value.trim() === '' ? null : value.trim()]
    })
    return Object.fromEntries(pairs.filter(([key]: [string, string | null]) => key !== ''))
  }

  private static tag(key: string, spec: Readonly<Record<string, unknown>>): NamedTag | null {
    if (!Array.isArray(spec['enum'])) return null
    const labels: Readonly<Record<string, unknown>> = NamedTags.record(spec['x-labels'])
    const values: NamedTagValue[] = (spec['enum'] as unknown[]).filter((each: unknown): each is string => typeof each === 'string')
      .map((value: string) => ({ key: value, label: typeof labels[value] === 'string' ? labels[value] : value }))
    const text: string = typeof spec['description'] === 'string' ? spec['description'] : ''
    const split: number = text.indexOf(': ')
    if (split < 0) return { key, label: text || key, description: null, values }
    return { key, label: text.slice(0, split), description: text.slice(split + 2), values }
  }

  private static record(value: unknown): Readonly<Record<string, unknown>> {
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
  }
}
