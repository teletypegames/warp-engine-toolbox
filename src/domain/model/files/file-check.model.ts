/**
 * What the Dashboard's Files tab shows of a project: every rule with what was found for it, and the host's
 * problems with the CI marker.
 *
 * @module
 */
import { FileRules } from '@/domain/model/files/file-rule.model'
import { msg } from '@/domain/model/shared/message.model'
import type { FileGroup, FileRule } from '@/domain/model/files/file-rule.model'
import type { Message } from '@/domain/model/shared/message.model'

/**
 * The state of one row: `ok` when it is as it should be, `info` for a note, `warning` when something is missed but
 * nothing fails, `error` when a build or a publish would fail, `absent` (grey) when it is not there and not needed.
 */
export type FileStatus = 'ok' | 'info' | 'warning' | 'error' | 'absent'

/** One rule and what the project has of it. */
export interface FileCheckRow {
  /** The rule. */
  readonly rule: FileRule
  /** The files found for it, relative to the project folder; empty when there is none. */
  readonly found: readonly string[]
  /** Whether the marker asks for it (always `true` without a condition). */
  readonly applies: boolean
  /** The state. */
  readonly status: FileStatus
  /** What is wrong, or a note; `null` when there is nothing to say. */
  readonly detail: Message | null
  /** When the first file found last changed, as ISO 8601, or `null`. */
  readonly modifiedAt: string | null
}

/** The host's answer on the CI marker. */
export interface MarkerVerdict {
  /** The host's problems with the marker; empty when it builds as it is. */
  readonly problems: readonly string[]
  /** Why the host was not asked or did not answer, or `null` when it answered. */
  readonly skipped: Message | null
}

/** The Files tab of a project. */
export interface FileReport {
  /** Every row, in the order of the groups and their rules. */
  readonly rows: readonly FileCheckRow[]
  /** The host's answer on the CI marker. */
  readonly marker: MarkerVerdict
}

/** What a row's state is decided from. */
export interface FileFacts {
  /** The rule. */
  readonly rule: FileRule
  /** Whether the project has it. */
  readonly present: boolean
  /** Whether the marker asks for it. */
  readonly applies: boolean
  /** For a `paired` rule: whether the project has the other path. */
  readonly partnerPresent: boolean
}

const ORDER: readonly FileStatus[] = ['absent', 'ok', 'info', 'warning', 'error']

/** The rules on {@link FileReport}s. */
export class FileChecks {
  /** The groups in the order the Dashboard shows them. */
  public static readonly GROUPS: readonly FileGroup[] = ['common', 'ci', 'platform']

  /**
   * Decides a row's state from whether the file is there.
   *
   * @param facts - The rule and what was found.
   * @returns The state and its note.
   */
  public static judge(facts: FileFacts): Pick<FileCheckRow, 'status' | 'detail'> {
    const { rule, present } = facts
    if (!facts.applies) return { status: 'absent', detail: FileChecks.condition(rule) }
    if (rule.need === 'obsolete') return present ? { status: 'warning', detail: msg('Move it into {0}.', rule.replacedBy ?? '') } : { status: 'absent', detail: null }
    if (present) return { status: 'ok', detail: null }
    return FileChecks.missing(facts)
  }

  /**
   * Gives the worst state of a report, for the tab's dot.
   *
   * @param report - The report.
   * @returns The worst state of a row or of the marker; `ok` when there is nothing worse.
   */
  public static worst(report: FileReport): FileStatus {
    const states: FileStatus[] = [...report.rows.map((row: FileCheckRow) => row.status), report.marker.problems.length > 0 ? 'error' : 'ok']
    return states.reduce((worst: FileStatus, state: FileStatus) => (ORDER.indexOf(state) > ORDER.indexOf(worst) ? state : worst), 'ok')
  }

  /**
   * Gives the rows a report shows: an obsolete file only when it is still there.
   *
   * @param report - The report.
   * @param group - The group.
   * @returns The group's rows to show.
   */
  public static shown(report: FileReport, group: FileGroup): FileCheckRow[] {
    return report.rows.filter((row: FileCheckRow) => row.rule.group === group && !(row.rule.need === 'obsolete' && row.found.length === 0))
  }

  private static missing(facts: FileFacts): Pick<FileCheckRow, 'status' | 'detail'> {
    const { rule } = facts
    if (rule.need === 'required') return { status: 'error', detail: FileRules.isFolder(rule) ? msg('The folder is missing.') : msg('The file is missing.') }
    if (rule.need === 'recommended') return { status: 'warning', detail: msg('Recommended.') }
    if (rule.need === 'paired') return FileChecks.unpaired(rule, facts.partnerPresent)
    return { status: 'absent', detail: null }
  }

  private static unpaired(rule: FileRule, partnerPresent: boolean): Pick<FileCheckRow, 'status' | 'detail'> {
    const partner: string = rule.pairedWith ?? ''
    if (partnerPresent) return { status: 'error', detail: msg('{0} is there, so this is needed too.', partner) }
    return { status: 'absent', detail: msg('Not used: neither this nor {0} is there.', partner) }
  }

  private static condition(rule: FileRule): Message {
    const text: string = Object.entries(rule.when).map(([option, values]) => `${option}: ${values.map((value: string | null) => value ?? '—').join(' | ')}`).join(', ')
    return msg('Only with the CI setting {0}.', text)
  }
}
