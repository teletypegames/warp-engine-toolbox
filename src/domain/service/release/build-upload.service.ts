/**
 * Uploading a local build to the host with an application key.
 *
 * @module
 */
import { Metadata } from '@/domain/model/host/metadata.model'
import type { Project } from '@/domain/model/project/project.model'
import { HostError } from '@/domain/model/shared/host-error.model'
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { FilePath } from '@/domain/model/shared/path.model'
import type { ApplicationKeyRepository, ApplicationKeyScope } from '@/domain/repository/host/application-key.repository'
import type { BuildTarget, PublishRepository } from '@/domain/repository/host/publish.repository'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'
import type { ConnectionService } from '@/domain/service/host/connection.service'

const PACKAGE = 'package'
const EXCLUDE = '{**/node_modules/**,**/.git/**,**/target/**}'
const SEARCH_LIMIT = 200

/** What {@link BuildUploadService.upload} sends. */
export interface BuildUploadInput {
  /** The project. */
  readonly project: Project
  /** The version to publish. */
  readonly version: string
  /** The path of the built file. */
  readonly path: string
}

/** Publishes a build from this computer on the current host, without a repository or a pipeline. */
export class BuildUploadService {
  /**
   * Creates the service.
   *
   * @param files - Finds and reads the build.
   * @param connection - Gives the publish API of the current host.
   * @param applicationKeyRepository - Keeps the application keys.
   */
  public constructor(private readonly files: FileSystemRepository, private readonly connection: ConnectionService, private readonly applicationKeyRepository: ApplicationKeyRepository) {}

  /**
   * Finds the built packages of a project, by the file extensions the platform's package has.
   *
   * @param project - The project.
   * @returns The paths, the newest first.
   * @throws {@link domain/model/shared/message.model!DomainError} When the host does not know the platform, or it publishes no package.
   */
  public async builds(project: Project): Promise<string[]> {
    const found: string[] = []
    for (const suffix of BuildUploadService.suffixes(project)) {
      found.push(...await this.files.find({ folder: project.folder, include: `**/*${suffix}`, exclude: EXCLUDE, limit: SEARCH_LIMIT }))
    }
    const dated: { path: string; time: number }[] = await Promise.all(found.map(async (path: string) => ({ path, time: await this.files.modifiedAt(path) })))
    return dated.sort((left: { time: number }, right: { time: number }) => right.time - left.time).map(({ path }: { path: string }) => path)
  }

  /**
   * Tells whether an application key is stored for the project on the current host.
   *
   * @param project - The project.
   * @returns `true` when there is one.
   */
  public async hasKey(project: Project): Promise<boolean> {
    return (await this.applicationKeyRepository.find(this.scope(project))) !== null
  }

  /**
   * Stores the application key of the project on the current host.
   *
   * @param project - The project.
   * @param key - The key; spaces around it are dropped.
   */
  public async saveKey(project: Project, key: string): Promise<void> {
    await this.applicationKeyRepository.save(this.scope(project), key.trim())
  }

  /**
   * Uploads the build with the project's metadata and publishes it. A key the host refuses is forgotten.
   *
   * @param input - The project, the version and the built file.
   * @throws {@link domain/model/shared/message.model!DomainError} When no key is stored.
   * @throws {@link domain/model/shared/host-error.model!HostError} When the host refuses the key or the build.
   */
  public async upload(input: BuildUploadInput): Promise<void> {
    const scope: ApplicationKeyScope = this.scope(input.project)
    const key: string | null = await this.applicationKeyRepository.find(scope)
    if (key === null) throw new DomainError(msg('No application key is stored for {0}.', scope.name))
    try {
      await this.send(this.connection.publisher(key), input)
    } catch (error: unknown) {
      if (HostError.isUnauthorized(error)) await this.applicationKeyRepository.remove(scope)
      throw error
    }
  }

  private async send(publishRepository: PublishRepository, { project, version, path }: BuildUploadInput): Promise<void> {
    const target: BuildTarget = { name: project.name, version }
    const suffix: string = BuildUploadService.suffixes(project).find((candidate: string) => FilePath.basename(path).toLowerCase().endsWith(candidate)) ?? ''
    const metadata: string = Metadata.stringify({ ...project.metadata.values, name: project.name, version })
    await publishRepository.upload(target, { name: `${project.name}-${version}${suffix}`, bytes: await this.files.readBytes(path) })
    await publishRepository.upload(target, { name: `${project.name}-${version}.metadata.json`, bytes: new TextEncoder().encode(metadata) })
    await publishRepository.publish(target, project.platformName)
  }

  private scope(project: Project): ApplicationKeyScope {
    return { host: this.connection.hostUrl(), name: project.name }
  }

  private static suffixes(project: Project): readonly string[] {
    if (!project.platform) throw new DomainError(msg('The host does not know the {0} platform of {1}.', project.platformName, project.name), 'selectHost')
    const suffixes: readonly string[] = project.platform.uploadSuffixes(PACKAGE)
    if (suffixes.length === 0) throw new DomainError(msg('{0} has no package to upload.', project.platformLabel))
    return suffixes
  }
}
