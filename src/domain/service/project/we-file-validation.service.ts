/**
 * Validates a project's WarpEngine files (`we.*.json` and the older `metadata.json`) against their schemas, the
 * check `warpengine-paint validate` runs.
 *
 * @module
 */
import { FilePath } from '@/domain/model/shared/path.model'
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { JsonSchemaValidator } from '@/domain/model/schema/json-schema-validator.model'
import { WeFiles } from '@/domain/model/schema/we-file.model'
import type { Message } from '@/domain/model/shared/message.model'
import type { SchemaProblem } from '@/domain/model/schema/json-schema.model'
import type { WeFile } from '@/domain/model/schema/we-file.model'
import type { BuildRepository } from '@/domain/repository/host/build.repository'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'

/** The outcome of one file. */
export interface WeFileCheck {
  /** The file name at the project's root. */
  readonly file: string
  /** Its problems; none when it is valid (or was not checked). */
  readonly problems: readonly SchemaProblem[]
  /** Why its schema was not checked, or `null` when it was. */
  readonly skipped: Message | null
}

/** What to validate. */
export interface WeFileValidationRequest {
  /** The project folder. */
  readonly folder: string
  /** The project's platform, or `null` when it is not known (the metadata schema is skipped then). */
  readonly platform: string | null
}

/** Validates the WarpEngine files of a project. */
export class WeFileValidationService {
  /**
   * Creates the service.
   *
   * @param files - Lists and reads the project's files.
   * @param build - Fetches the host's metadata schema of a platform.
   */
  public constructor(private readonly files: FileSystemRepository, private readonly build: Pick<BuildRepository, 'metadataSchema'>) {}

  /**
   * Validates every WarpEngine file at the project's root: a registered one against its schema (the host's metadata
   * schema is fetched over HTTP), an unknown `we.*.json` as a warning, a file that is not JSON as an error.
   *
   * @param request - The project folder and its platform.
   * @returns One outcome a file, in name order.
   */
  public async validate(request: WeFileValidationRequest): Promise<WeFileCheck[]> {
    const paths: string[] = await this.files.find({ folder: request.folder, include: '*.json', exclude: null, limit: 1000 })
    const names: string[] = paths.map((path: string) => FilePath.basename(path)).filter((name: string) => WeFiles.isWeFile(name) || WeFiles.of(name) !== null)
    return Promise.all(names.sort().map(async (name: string) => this.check(request, name)))
  }

  private async check(request: WeFileValidationRequest, name: string): Promise<WeFileCheck> {
    const file: WeFile | null = WeFiles.of(name)
    if (file === null) return { file: name, problems: [{ pointer: '', message: WeFiles.unknownMessage(name), severity: 'warning' }], skipped: null }
    const parsed: { value: unknown } | SchemaProblem = WeFileValidationService.parse(await this.files.readText(FilePath.join(request.folder, name)))
    if ('severity' in parsed) return { file: name, problems: [parsed], skipped: null }
    if (file.schema !== null) return { file: name, problems: WeFileValidationService.against(file.schema, parsed.value), skipped: null }
    if (request.platform === null) return { file: name, problems: [], skipped: msg('The metadata schema is not checked: the project\'s platform is not known.') }
    return { file: name, problems: await this.againstHost(request.platform, parsed.value), skipped: null }
  }

  private async againstHost(platform: string, value: unknown): Promise<SchemaProblem[]> {
    try {
      return WeFileValidationService.against(await this.build.metadataSchema(platform), value)
    } catch (error: unknown) {
      const reason: string = error instanceof Error ? error.message : String(error)
      return [{ pointer: '', message: msg('The host\'s metadata schema of the {0} platform could not be fetched: {1}', platform, reason), severity: 'error' }]
    }
  }

  private static against(schema: unknown, value: unknown): SchemaProblem[] {
    try {
      return JsonSchemaValidator.validate(schema, value)
    } catch (error: unknown) {
      if (!(error instanceof DomainError)) throw error
      return [{ pointer: '', message: error.detail, severity: 'error' }]
    }
  }

  private static parse(text: string | null): { value: unknown } | SchemaProblem {
    try {
      return { value: JSON.parse(text ?? '') as unknown }
    } catch (error: unknown) {
      return { pointer: '', message: msg('Not valid JSON: {0}', error instanceof Error ? error.message : String(error)), severity: 'error' }
    }
  }
}
