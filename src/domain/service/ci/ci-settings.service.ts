/**
 * The CI settings of a project: its marker's keys as a form built from the host's platform description.
 *
 * @module
 */
import { CiForms, type CiForm } from '@/domain/model/ci/ci-form.model'
import { CiFields, type CiProblem } from '@/domain/model/ci/ci-field.model'
import { MarkerText } from '@/domain/model/ci/marker-text.model'
import type { MarkerOptionDescription } from '@/domain/model/host/platform-description.model'
import type { Platform } from '@/domain/model/host/platform.model'
import { Marker } from '@/domain/model/project/marker.model'
import type { Project } from '@/domain/model/project/project.model'
import { DomainError, msg } from '@/domain/model/shared/message.model'
import type { BuildRepository } from '@/domain/repository/host/build.repository'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'
import type { ConnectionService } from '@/domain/service/host/connection.service'
import type { PlatformService } from '@/domain/service/host/platform.service'

/** A project's CI settings as the form shows them. */
export interface CiSettings {
  /** The marker file's path. */
  readonly path: string
  /** The marker's platform. */
  readonly platform: Platform
  /** The form: sections, values and the keys the platform does not describe. */
  readonly form: CiForm
  /** What is wrong in the marker as it is written: its values, and every key the platform does not describe. */
  readonly problems: readonly CiProblem[]
}

/** What a check of CI settings came to. */
export interface CiCheck {
  /** Whether the host checked the marker; `false` when the form's own rules failed first. */
  readonly byHost: boolean
  /** The problems: the form's own, or the host's; empty when the host takes the marker. */
  readonly problems: CiProblem[]
}

interface MarkerSource {
  readonly text: string
  readonly settings: CiSettings
}

/** Reads a project's CI marker into a form built from the host's description of its platform, checks it and writes it back. */
export class CiSettingsService {
  /**
   * Creates the service.
   *
   * @param files - Reads and writes the marker file.
   * @param platforms - Gives the host's description of the marker's platform.
   * @param connection - Gives the build API that checks a marker.
   */
  public constructor(
    private readonly files: FileSystemRepository,
    private readonly platforms: PlatformService,
    private readonly connection: ConnectionService
  ) {}

  /**
   * Reads the project's marker and builds its form from the host's description of the platform's marker keys.
   *
   * @param project - The project.
   * @returns The settings.
   * @throws {@link domain/model/shared/message.model!DomainError} When the marker cannot be read, names no platform the
   * host knows, or the host does not describe the marker keys; also when no host is set.
   */
  public async load(project: Project): Promise<CiSettings> {
    return (await this.source(project)).settings
  }

  /**
   * Checks values without writing them: the form's own rules first; when they pass, the host, on the marker the values
   * would make (`GET /build/config`).
   *
   * @param project - The project.
   * @param values - The form's values by key.
   * @returns The problems of the fields, or, when there are none, the host's problems.
   * @throws {@link domain/model/shared/message.model!DomainError} As {@link CiSettingsService.load}; a host error when the host cannot be asked.
   */
  public async check(project: Project, values: Readonly<Record<string, string>>): Promise<CiCheck> {
    const source: MarkerSource = await this.source(project)
    const problems: CiProblem[] = CiForms.fieldProblems(source.settings.form, values)
    if (problems.length > 0) return { byHost: false, problems }
    const text: string = MarkerText.write(source.text, CiForms.changes(source.settings.form, values))
    const marker: Marker = Marker.parse(text)
    const build: BuildRepository = await this.connection.signedBuild()
    const texts: string[] = await build.markerProblems({ platform: source.settings.platform.name, name: marker.name, options: marker.options })
    return { byHost: true, problems: CiFields.fromHost(texts) }
  }

  /**
   * Writes values into the marker file when the form's own rules pass: changed keys in their lines, keys set back to the
   * default removed, new keys at the end; comments, the order and the keys the platform does not describe stay.
   *
   * @param project - The project.
   * @param values - The form's values by key.
   * @returns The problems of the fields; empty when the file was written.
   * @throws {@link domain/model/shared/message.model!DomainError} As {@link CiSettingsService.load}.
   */
  public async save(project: Project, values: Readonly<Record<string, string>>): Promise<CiProblem[]> {
    const source: MarkerSource = await this.source(project)
    const problems: CiProblem[] = CiForms.fieldProblems(source.settings.form, values)
    if (problems.length > 0) return problems
    const text: string = MarkerText.write(source.text, CiForms.changes(source.settings.form, values))
    if (text !== source.text) await this.files.writeText(project.markerPath, text)
    return []
  }

  private async source(project: Project): Promise<MarkerSource> {
    const text: string | null = await this.files.readText(project.markerPath)
    if (text === null) throw new DomainError(msg('The CI marker {0} cannot be read.', project.markerPath))
    const marker: Marker = Marker.parse(text)
    const platform: Platform = await this.platform(marker.platform)
    const options: readonly MarkerOptionDescription[] | null = platform.markerOptions
    if (!options) throw new DomainError(msg('The host does not describe the CI marker options of {0}: it needs a newer WarpEngine.', platform.label))
    const form: CiForm = CiForms.build(options, marker.options)
    return { text, settings: { path: project.markerPath, platform, form, problems: CiForms.problems(form, form.values) } }
  }

  private async platform(name: string | null): Promise<Platform> {
    const platform: Platform | null = await this.platforms.find(name)
    if (!platform) throw new DomainError(msg('The host does not know the platform {0} of the CI marker.', name ?? ''))
    return platform
  }
}
