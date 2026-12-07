/**
 * The command line of `warpengine-paint`: the command, its arguments and the options, read from `argv`.
 *
 * @module
 */
import type { C64Colors } from '@/domain/model/paint/format/shared-colors.model'

/** The parsed command line. */
export interface CliArgs {
  /** The command: `export`, `check`, `new`, `edit`, `import`, `presets`, `migrate`, `validate`, `help`. */
  readonly command: string
  /** The command's arguments (sprite files). */
  readonly args: readonly string[]
  /** The `--name value` options; a repeated option keeps every value. */
  readonly options: ReadonlyMap<string, readonly string[]>
}

const FLAGS: ReadonlySet<string> = new Set(['help', 'remove-background', 'trim'])

const KEYS: readonly string[] = ['background', 'd022', 'd023', 'd025', 'd026']

/** Reads `warpengine-paint` command lines. */
export class CliArgsParser {
  /**
   * Splits a command line into the command, its arguments and its options.
   *
   * @param argv - The arguments after the program (`process.argv.slice(2)`).
   * @returns The parsed command line; no command is `help`.
   */
  public static parse(argv: readonly string[]): CliArgs {
    const options: Map<string, string[]> = new Map<string, string[]>()
    const rest: string[] = []
    for (let at = 0; at < argv.length; at++) {
      const word: string = argv[at] ?? ''
      if (!word.startsWith('--')) rest.push(word)
      else if (FLAGS.has(word.slice(2))) options.set(word.slice(2), ['true'])
      else options.set(word.slice(2), [...(options.get(word.slice(2)) ?? []), argv[++at] ?? ''])
    }
    const [command = 'help', ...args] = rest
    return { command, args, options }
  }

  /**
   * The last value of an option.
   *
   * @param args - The parsed command line.
   * @param name - The option's name without `--`.
   * @returns The value, or `null` when it is not given.
   */
  public static option(args: CliArgs, name: string): string | null {
    return args.options.get(name)?.at(-1) ?? null
  }

  /**
   * The `--colors background=0,d022=11,…` option: the shared colors of an import, only the keys given (the import
   * fails when one the format needs is left out).
   *
   * @param args - The parsed command line.
   * @param limit - The highest color number of the profile (its first palette's size less one).
   * @returns The colors given, or `null` when the option is not given.
   * @throws Error When a pair is not `key=number` of the five keys, or a number is above the limit.
   */
  public static colors(args: CliArgs, limit: number): Partial<C64Colors> | null {
    const text: string | null = CliArgsParser.option(args, 'colors')
    if (text === null) return null
    const colors: Partial<Record<keyof C64Colors, number>> = {}
    for (const pair of text.split(',')) {
      const [key = '', value = ''] = pair.split('=').map((part: string) => part.trim())
      if (!KEYS.includes(key) || !/^\d+$/.test(value)) throw new Error(`--colors takes background=, d022=, d023=, d025=, d026= with numbers, not "${pair}".`)
      if (Number(value) > limit) throw new Error(`--colors: ${key}=${value} is out of range, the colors are 0-${String(limit)}.`)
      colors[key as keyof C64Colors] = Number(value)
    }
    return colors
  }

  /**
   * The `--set key=value` options as sprite properties: a whole number is stored as a number.
   *
   * @param args - The parsed command line.
   * @returns The properties.
   */
  public static properties(args: CliArgs): Record<string, string | number> {
    const out: Record<string, string | number> = {}
    for (const pair of args.options.get('set') ?? []) {
      const at: number = pair.indexOf('=')
      if (at <= 0) continue
      const value: string = pair.slice(at + 1)
      out[pair.slice(0, at)] = /^-?\d+$/.test(value) ? Number(value) : value
    }
    return out
  }
}
