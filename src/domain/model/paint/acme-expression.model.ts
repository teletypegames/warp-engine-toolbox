/**
 * The values of an ACME source the import evaluates: numbers (`$hex`, `0x` hex, `%binary` with `.` and `#` for 0 and
 * 1, decimal), the symbols assigned with `=`, parentheses, `+ - * /`, the shifts, `&` and `|`, and the low and high
 * byte `<` and `>` with ACME's priority — below the arithmetic and the shifts, so `>A - >B` is `>(A - >B)`.
 *
 * @module
 */

/** A token of an expression. */
interface Token {
  readonly kind: 'number' | 'name' | 'operator'
  readonly text: string
  readonly value: number
}

type Operation = (left: number, right: number) => number | null

const OPERATORS: ReadonlyMap<string, Operation> = new Map<string, Operation>([
  ['|', (left: number, right: number): number => left | right], ['&', (left: number, right: number): number => left & right],
  ['<<', (left: number, right: number): number => left << right], ['>>', (left: number, right: number): number => left >> right],
  ['+', (left: number, right: number): number => left + right], ['-', (left: number, right: number): number => left - right],
  ['*', (left: number, right: number): number => left * right], ['/', (left: number, right: number): number | null => (right === 0 ? null : Math.trunc(left / right))]
])

const TOKEN = /\s*(?:(\$[0-9a-fA-F]+|0x[0-9a-fA-F]+|%[01.#]+|\d+)|([A-Za-z_.][\w.]*)|(<<|>>|[-+*/&|<>()]))/y

/** Evaluates ACME expressions. */
export class AcmeExpressions {
  /**
   * Evaluates an expression.
   *
   * @param text - The expression.
   * @param symbols - The values of the symbols assigned so far.
   * @returns The value, or `null` when the expression is not one the import evaluates (an unknown symbol, a label's address, other syntax).
   */
  public static evaluate(text: string, symbols: ReadonlyMap<string, number>): number | null {
    const tokens: Token[] | null = AcmeExpressions.tokens(text)
    if (tokens === null || tokens.length === 0) return null
    const parser: ExpressionParser = new ExpressionParser(tokens, symbols)
    const value: number | null = parser.expression()
    return value === null || !parser.done() ? null : value
  }

  private static tokens(text: string): Token[] | null {
    const tokens: Token[] = []
    TOKEN.lastIndex = 0
    while (TOKEN.lastIndex < text.trimEnd().length) {
      const match: RegExpExecArray | null = TOKEN.exec(text)
      if (match === null) return null
      const [, number, name, operator] = match
      if (number !== undefined) tokens.push({ kind: 'number', text: number, value: AcmeExpressions.number(number) })
      else if (name !== undefined) tokens.push({ kind: 'name', text: name, value: 0 })
      else tokens.push({ kind: 'operator', text: operator ?? '', value: 0 })
    }
    return tokens
  }

  private static number(text: string): number {
    if (text.startsWith('$')) return parseInt(text.slice(1), 16)
    if (text.startsWith('0x')) return parseInt(text.slice(2), 16)
    if (text.startsWith('%')) return parseInt(text.slice(1).replace(/\./g, '0').replace(/#/g, '1'), 2)
    return parseInt(text, 10)
  }
}

/** A recursive-descent parser over the tokens of one expression. */
class ExpressionParser {
  private at: number

  public constructor(private readonly tokens: readonly Token[], private readonly symbols: ReadonlyMap<string, number>) {
    this.at = 0
  }

  public done(): boolean {
    return this.at === this.tokens.length
  }

  public expression(): number | null {
    return this.binary(['|'], () => this.binary(['&'], () => this.bytes()))
  }

  private bytes(): number | null {
    const operator: string | null = this.take(['<', '>'])
    if (operator === null) return this.binary(['<<', '>>'], () => this.binary(['+', '-'], () => this.binary(['*', '/'], () => this.unary())))
    const value: number | null = this.bytes()
    return value === null ? null : operator === '<' ? value & 0xff : (value >> 8) & 0xff
  }

  private binary(operators: readonly string[], next: () => number | null): number | null {
    let left: number | null = next()
    for (let operator: string | null = this.take(operators); operator !== null && left !== null; operator = this.take(operators)) {
      const right: number | null = next()
      left = right === null ? null : ExpressionParser.apply(operator, left, right)
    }
    return left
  }

  private unary(): number | null {
    if (this.take(['-']) !== null) {
      const value: number | null = this.unary()
      return value === null ? null : -value
    }
    if (this.peek(['<', '>'])) return this.bytes()
    return this.primary()
  }

  private primary(): number | null {
    const token: Token | undefined = this.tokens[this.at++]
    if (token === undefined) return null
    if (token.kind === 'number') return token.value
    if (token.kind === 'name') return this.symbols.get(token.text) ?? null
    if (token.text !== '(') return null
    const value: number | null = this.expression()
    return this.take([')']) === null ? null : value
  }

  private peek(operators: readonly string[]): boolean {
    const token: Token | undefined = this.tokens[this.at]
    return token?.kind === 'operator' && operators.includes(token.text)
  }

  private take(operators: readonly string[]): string | null {
    if (!this.peek(operators)) return null
    return this.tokens[this.at++]?.text ?? null
  }

  private static apply(operator: string, left: number, right: number): number | null {
    return OPERATORS.get(operator)?.(left, right) ?? null
  }
}
