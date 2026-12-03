/**
 * A rule of the Files check: a file or folder a project holds, how much it needs it, and when; and the source that
 * gives a group of rules for a project.
 *
 * @module
 */
import type { Message } from '@/domain/model/shared/message.model'
import type { Project } from '@/domain/model/project/project.model'

/**
 * How much a project needs a file: a build or a publish fails without a `required` one, a `recommended` one is
 * missed, an `optional` one is not; `paired` goes with another path (both or neither), and an `obsolete` one should
 * be gone.
 */
export type FileNeed = 'required' | 'recommended' | 'optional' | 'paired' | 'obsolete'

/** Where a rule comes from: what every project has, the CI marker, or the project's platform. */
export type FileGroup = 'common' | 'ci' | 'platform'

/** The CI marker values that ask for a file, by option name; `null` in a list stands for an option the marker does not set. */
export type FileCondition = Readonly<Record<string, readonly (string | null)[]>>

/** A file or folder a project holds. */
export interface FileRule {
  /** The path from the project root, with `/`; a folder ends in `/`, a `*` in the last segment matches any name. */
  readonly path: string
  /** Other paths that do as well: the project has the file at one of them. */
  readonly alternatives: readonly string[]
  /** How much the project needs it. */
  readonly need: FileNeed
  /** Where the rule comes from. */
  readonly group: FileGroup
  /** What it is for. */
  readonly why: Message
  /** The marker values that ask for it; empty for every project. */
  readonly when: FileCondition
  /** For a `paired` rule: the path it goes with; otherwise `null`. */
  readonly pairedWith: string | null
  /** For an `obsolete` rule: the path that replaces it; otherwise `null`. */
  readonly replacedBy: string | null
}

/** Gives the rules of one group for a project; the Files check asks every source it is given. */
export interface FileRuleSource {
  /**
   * Gives the rules for a project.
   *
   * @param project - The project.
   * @returns Its rules, in the order the Dashboard lists them.
   */
  rules(project: Project): FileRule[]
}

/** The rules on {@link FileRule}s. */
export class FileRules {
  /**
   * Makes a rule with no condition, pair or replacement.
   *
   * @param group - Where it comes from.
   * @param path - The path from the project root.
   * @param need - How much the project needs it.
   * @param why - What it is for.
   * @returns The rule.
   */
  public static of(group: FileGroup, path: string, need: FileNeed, why: Message): FileRule {
    return { path, alternatives: [], need, group, why, when: {}, pairedWith: null, replacedBy: null }
  }

  /**
   * Tells whether a rule names a folder.
   *
   * @param rule - The rule.
   * @returns Whether its path ends in `/`.
   */
  public static isFolder(rule: FileRule): boolean {
    return rule.path.endsWith('/')
  }

  /**
   * Tells whether a path is a pattern (`*` in it).
   *
   * @param path - A rule's path.
   * @returns Whether it matches names instead of naming one.
   */
  public static isPattern(path: string): boolean {
    return path.includes('*')
  }

  /**
   * Tells whether the marker asks for a rule's file.
   *
   * @param rule - The rule.
   * @param options - The marker's values by option name.
   * @returns Whether every option of the rule's condition has one of its values (an unset option counts as `null`).
   */
  public static applies(rule: FileRule, options: Readonly<Record<string, string>>): boolean {
    return Object.entries(rule.when).every(([option, values]) => values.includes(options[option] ?? null))
  }

  /**
   * Keeps the first rule of every path, so a group that names a path again does not list it twice.
   *
   * @param rules - The rules, the ones that win first.
   * @returns The rules without repeated paths, in their order.
   */
  public static unique(rules: readonly FileRule[]): FileRule[] {
    const seen: Set<string> = new Set<string>()
    return rules.filter((rule: FileRule) => {
      const key = `${rule.path}\u0000${JSON.stringify(rule.when)}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }
}
