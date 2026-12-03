/**
 * The Files check: every rule its sources give for a project, what the project has of each, the `we.*.json` files
 * against their schemas and the host's problems with the CI marker.
 *
 * @module
 */
import { FileChecks } from '@/domain/model/files/file-check.model'
import { FilePath } from '@/domain/model/shared/path.model'
import { FileRules } from '@/domain/model/files/file-rule.model'
import { WeFileValidationService } from '@/domain/service/project/we-file-validation.service'
import { WeFiles } from '@/domain/model/schema/we-file.model'
import { formatMessage, msg } from '@/domain/model/shared/message.model'
import type { FileCheckRow, FileReport, MarkerVerdict } from '@/domain/model/files/file-check.model'
import type { FileRule, FileRuleSource } from '@/domain/model/files/file-rule.model'
import type { Message } from '@/domain/model/shared/message.model'
import type { Project } from '@/domain/model/project/project.model'
import type { SchemaProblem } from '@/domain/model/schema/json-schema.model'
import type { WeFileCheck } from '@/domain/service/project/we-file-validation.service'
import type { BuildRepository } from '@/domain/repository/host/build.repository'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'

/** The host API the Files check asks: the metadata schema and the marker check. */
export type FileCheckHost = Pick<BuildRepository, 'metadataSchema' | 'markerProblems'>

/** What the Files check works with. */
export interface FileCheckDependencies {
  /** The project's files. */
  readonly files: FileSystemRepository
  /** Gives the current host's build API; rejects when no host is set. */
  readonly host: () => Promise<FileCheckHost>
  /** The sources of the rules, in the order the groups are listed. */
  readonly sources: readonly FileRuleSource[]
}

const PATTERN_LIMIT = 20

const NO_SCHEMA: Pick<BuildRepository, 'metadataSchema'> = {
  metadataSchema: async (): Promise<unknown> => Promise.reject(new Error('no host'))
}

/** Checks a project's files against the rules of its sources; reads files and asks the host, writes nothing. */
export class FileCheckService {
  /**
   * Creates the service.
   *
   * @param deps - The files, the host and the rule sources.
   */
  public constructor(private readonly deps: FileCheckDependencies) {}

  /**
   * Checks a project: whether each rule's file is there (and asked for by the marker), the `we.*.json` files against
   * their schemas (unknown ones listed too), and the CI marker on the host. A host that is not set or does not answer
   * leaves the host's parts out with a note; the files are checked all the same.
   *
   * @param project - The project.
   * @returns The report.
   */
  public async check(project: Project): Promise<FileReport> {
    const host: FileCheckHost | null = await this.deps.host().catch((): null => null)
    const rules: FileRule[] = FileRules.unique(this.deps.sources.flatMap((source: FileRuleSource) => source.rules(project)))
    const found: Map<string, string[]> = new Map<string, string[]>()
    for (const rule of rules) found.set(rule.path, await this.find(project.folder, rule))
    const validated: WeFileCheck[] = await this.validate(project, host)
    const rows: FileCheckRow[] = await Promise.all(rules.map(async (rule: FileRule) => this.row(project, rule, found, validated)))
    return { rows: [...rows, ...this.unknown(validated, rules)], marker: await FileCheckService.marker(project, host) }
  }

  private async row(project: Project, rule: FileRule, found: ReadonlyMap<string, string[]>, validated: readonly WeFileCheck[]): Promise<FileCheckRow> {
    const paths: string[] = found.get(rule.path) ?? []
    const applies: boolean = FileRules.applies(rule, project.marker.options)
    const partnerPresent: boolean = rule.pairedWith !== null && (found.get(rule.pairedWith) ?? []).length > 0
    const judged: Pick<FileCheckRow, 'status' | 'detail'> = FileChecks.judge({ rule, present: paths.length > 0, applies, partnerPresent })
    const schema: Pick<FileCheckRow, 'status' | 'detail'> | null = judged.status === 'ok' ? FileCheckService.schema(validated.find((check: WeFileCheck) => check.file === rule.path)) : null
    return { rule, found: paths, applies, ...(schema ?? judged), modifiedAt: await this.modified(project.folder, paths[0]) }
  }

  private async find(folder: string, rule: FileRule): Promise<string[]> {
    for (const path of [rule.path, ...rule.alternatives]) {
      const found: string[] = await this.findPath(folder, path)
      if (found.length > 0) return found
    }
    return []
  }

  private async findPath(folder: string, path: string): Promise<string[]> {
    if (!FileRules.isPattern(path)) return (await this.deps.files.exists(FilePath.join(folder, path.replace(/\/$/, '')))) ? [path] : []
    const parent: string = path.includes('/') ? FilePath.dirname(path) : ''
    const base: string = parent ? FilePath.join(folder, parent) : folder
    const hits: string[] = await this.deps.files.find({ folder: base, include: FilePath.basename(path), exclude: null, limit: PATTERN_LIMIT })
    return hits.filter((hit: string) => FilePath.dirname(hit) === FilePath.join(base)).map((hit: string) => FilePath.relative(folder, hit)).sort()
  }

  private async validate(project: Project, host: FileCheckHost | null): Promise<WeFileCheck[]> {
    const validation: WeFileValidationService = new WeFileValidationService(this.deps.files, host ?? NO_SCHEMA)
    return validation.validate({ folder: project.folder, platform: host ? project.platform?.name ?? null : null }).catch((): WeFileCheck[] => [])
  }

  private unknown(validated: readonly WeFileCheck[], rules: readonly FileRule[]): FileCheckRow[] {
    return validated.filter((check: WeFileCheck) => WeFiles.of(check.file) === null && !rules.some((rule: FileRule) => rule.path === check.file)).map((check: WeFileCheck) => ({
      rule: FileRules.of('common', check.file, 'optional', msg('A we.*.json file the toolbox does not know.')),
      found: [check.file], applies: true, status: 'warning', detail: WeFiles.unknownMessage(check.file), modifiedAt: null
    }))
  }

  private async modified(folder: string, path: string | undefined): Promise<string | null> {
    if (path === undefined) return null
    return this.deps.files.modifiedAt(FilePath.join(folder, path.replace(/\/$/, ''))).then((time: number) => new Date(time).toISOString(), (): null => null)
  }

  private static schema(check: WeFileCheck | undefined): Pick<FileCheckRow, 'status' | 'detail'> | null {
    if (!check) return null
    const errors: SchemaProblem[] = check.problems.filter((problem: SchemaProblem) => problem.severity === 'error')
    const first: SchemaProblem | undefined = errors[0] ?? check.problems[0]
    if (first) return { status: errors.length > 0 ? 'error' : 'warning', detail: FileCheckService.problem(first, check.problems.length) }
    return check.skipped ? { status: 'ok', detail: check.skipped } : null
  }

  private static problem(problem: SchemaProblem, count: number): Message {
    const where: string = problem.pointer || '/'
    return count > 1 ? msg('{0}: {1} (and {2} more)', where, formatMessage(problem.message), count - 1) : msg('{0}: {1}', where, formatMessage(problem.message))
  }

  private static async marker(project: Project, host: FileCheckHost | null): Promise<MarkerVerdict> {
    if (!host) return { problems: [], skipped: msg('No host is set: the CI marker is not checked.') }
    if (!project.platform) return { problems: [], skipped: msg('The host does not know the platform {0}.', project.platformName) }
    const request = { platform: project.platform.name, name: project.marker.name, options: project.marker.options }
    return host.markerProblems(request).then(
      (problems: string[]): MarkerVerdict => ({ problems, skipped: null }),
      (error: unknown): MarkerVerdict => ({ problems: [], skipped: msg('The host did not check the CI marker: {0}', error instanceof Error ? error.message : String(error)) })
    )
  }
}

