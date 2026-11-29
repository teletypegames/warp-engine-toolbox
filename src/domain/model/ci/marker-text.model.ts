/**
 * The text of a CI marker file changed key by key, keeping everything else as it is written.
 *
 * @module
 */
const KEY_LINE = /^([A-Za-z_][A-Za-z0-9_-]*)(\s*:\s*)(.*?)(\s+#.*)?$/

interface KeyLine {
  readonly key: string
  readonly separator: string
  readonly value: string
  readonly comment: string
}

/** Writes values into the text of a CI marker: comments, blank lines, the order of the keys and every other key stay as they are. */
export class MarkerText {
  /**
   * Applies changes to a marker's text: a key that is there gets its new value in its own line (its comment kept, the
   * line left untouched when the value is the same), a key set to `null` loses its line, a new key is added after the
   * last line that is not blank.
   *
   * @param text - The marker's text.
   * @param changes - The new value of every key to change; `null` removes the key.
   * @returns The new text, with the line endings of the old one and a final newline.
   */
  public static write(text: string, changes: Readonly<Record<string, string | null>>): string {
    const eol: string = text.includes('\r\n') ? '\r\n' : '\n'
    const done: Set<string> = new Set<string>()
    const lines: string[] = text.split(/\r?\n/).flatMap((line: string) => MarkerText.line(line, changes, done))
    while (lines.length > 0 && lines[lines.length - 1]?.trim() === '') lines.pop()
    for (const [key, value] of Object.entries(changes)) if (value !== null && !done.has(key)) lines.push(`${key}: ${value}`)
    return `${lines.join(eol)}${eol}`
  }

  private static line(line: string, changes: Readonly<Record<string, string | null>>, done: Set<string>): string[] {
    const parsed: KeyLine | null = MarkerText.parse(line)
    if (!parsed || !(parsed.key in changes) || done.has(parsed.key)) return [line]
    done.add(parsed.key)
    const value: string | null = changes[parsed.key] ?? null
    if (value === null) return []
    if (MarkerText.unquote(parsed.value) === value) return [line]
    return [`${parsed.key}${parsed.separator}${value}${parsed.comment}`]
  }

  private static parse(line: string): KeyLine | null {
    if (/^[\s#]/.test(line)) return null
    const match: RegExpExecArray | null = KEY_LINE.exec(line)
    if (!match?.[1]) return null
    const separator: string = match[2] ?? ':'
    return { key: match[1], separator: /\s$/.test(separator) ? separator : `${separator} `, value: match[3] ?? '', comment: match[4] ?? '' }
  }

  private static unquote(value: string): string {
    return /^(["'])(.*)\1$/.exec(value)?.[2] ?? value
  }
}
