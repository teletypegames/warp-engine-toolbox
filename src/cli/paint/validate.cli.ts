/**
 * `warpengine-paint validate`: reports what the schema check of a project's WarpEngine files found, one
 * `<file>: <pointer>: <message>` line a problem, and returns the exit code.
 *
 * @module
 */
import { formatMessage } from '../../domain/model/shared/message.model'
import { JsonPointers } from '../../domain/model/schema/json-schema.model'
import { EXIT } from './paint.cli'
import type { SchemaProblem } from '../../domain/model/schema/json-schema.model'
import type { WeFileCheck } from '../../domain/service/project/we-file-validation.service'

/** Prints the outcome of the validation. */
export class ValidateCli {
  /**
   * Prints every problem (a warning marked `warning:`), every skipped schema, and a closing line.
   *
   * @param checks - The outcome of each file.
   * @param out - Writes one line of the report.
   * @returns {@link cli/paint/paint.cli!EXIT.ok} when no file has an error, else {@link cli/paint/paint.cli!EXIT.differs}.
   */
  public static report(checks: readonly WeFileCheck[], out: (line: string) => void): number {
    for (const check of checks) {
      for (const problem of check.problems) out(ValidateCli.line(check.file, problem))
      if (check.skipped !== null) out(`${check.file}: skipped: ${formatMessage(check.skipped)}`)
    }
    const errors: number = checks.reduce((sum: number, check: WeFileCheck) => sum + check.problems.filter((problem: SchemaProblem) => problem.severity === 'error').length, 0)
    const warnings: number = checks.reduce((sum: number, check: WeFileCheck) => sum + check.problems.length, 0) - errors
    out(checks.length === 0 ? 'No WarpEngine files (we.*.json) in the project.' : `${String(checks.length)} file(s) checked: ${String(errors)} error(s), ${String(warnings)} warning(s).`)
    return errors > 0 ? EXIT.differs : EXIT.ok
  }

  private static line(file: string, problem: SchemaProblem): string {
    return `${file}: ${JsonPointers.display(problem.pointer)}: ${problem.severity === 'warning' ? 'warning: ' : ''}${formatMessage(problem.message)}`
  }
}
