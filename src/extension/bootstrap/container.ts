/**
 * The composition root of the services: the only file that creates infrastructure objects.
 *
 * @packageDocumentation
 */

import * as vscode from 'vscode'
import type { PreviewRepository } from '@/domain/repository/play/preview.repository'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'
import type { SourceControlFactory } from '@/domain/repository/project/source-control.repository'
import { CatalogService } from '@/domain/service/catalog/catalog.service'
import { CiSettingsService } from '@/domain/service/ci/ci-settings.service'
import { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'
import { PaintExportService } from '@/domain/service/paint/export/paint-export.service'
import { PaintIntegrityService } from '@/domain/service/paint/export/paint-integrity.service'
import { FileCheckService } from '@/domain/service/files/file-check.service'
import { CommonFileRules } from '@/domain/model/files/common-file-rules.model'
import { CiFileRules } from '@/domain/model/files/ci-file-rules.model'
import { PlatformFileRules } from '@/domain/model/files/platform-file-rules.model'
import { PaintImportService } from '@/domain/service/paint/import/paint-import.service'
import { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import { ZlibCompressionRepository } from '@/infrastructure/zlib/paint/compression.zlib-repository'
import { OverlayFileSystemRepository } from '@/infrastructure/node/project/overlay.file-system-repository'
import { CloneService } from '@/domain/service/catalog/clone.service'
import { ConnectService } from '@/domain/service/release/connect.service'
import { ConnectionService } from '@/domain/service/host/connection.service'
import { DevContainerService } from '@/domain/service/project/dev-container.service'
import { ForkService } from '@/domain/service/catalog/fork.service'
import { HealthService } from '@/domain/service/app/health.service'
import { HostInfoService } from '@/domain/service/host/host-info.service'
import { HostService } from '@/domain/service/host/host.service'
import { ImageService } from '@/domain/service/catalog/image.service'
import { LocalCiService } from '@/domain/service/local/local-ci.service'
import { LocalEngineService } from '@/domain/service/host/local-engine.service'
import { MakeService } from '@/domain/service/project/make.service'
import { PipelineService } from '@/domain/service/release/pipeline.service'
import { PlatformService } from '@/domain/service/host/platform.service'
import { PlayService } from '@/domain/service/play/play.service'
import { ProjectService } from '@/domain/service/project/project.service'
import { PublishCheckService } from '@/domain/service/release/publish-check.service'
import { ReleaseService } from '@/domain/service/release/release.service'
import { RepairService } from '@/domain/service/local/repair.service'
import { RemoteStateService } from '@/domain/service/release/remote-state.service'
import { ScaffoldService } from '@/domain/service/project/scaffold.service'
import { ServerService } from '@/domain/service/local/server.service'
import { SignInService } from '@/domain/service/host/sign-in.service'
import { SyncService } from '@/domain/service/local/sync.service'
import { UpstreamService } from '@/domain/service/catalog/upstream.service'
import { GitCliFactory } from '@/infrastructure/git/project/git.cli-repository'
import { HttpDiscoveryRepository } from '@/infrastructure/http/host/discovery.http-repository'
import { WarpEngineHttpGateway } from '@/infrastructure/http/host/warp-engine.http-gateway'
import { PreviewServer } from '@/infrastructure/preview/play/preview.server'
import { DockerContainerRuntime } from '@/infrastructure/process/local/container-runtime.docker-repository'
import { CliDevContainerRepository } from '@/infrastructure/process/project/dev-container.cli-repository'
import { ProcessShellRepository } from '@/infrastructure/process/shared/shell.process-repository'
import { TarTemplateRepository } from '@/infrastructure/template/project/template.tar-repository'
import { VsCodeFileSystemRepository } from '@/infrastructure/vscode/project/file-system.vscode-repository'
import { ConfigHostRepository } from '@/infrastructure/vscode/host/host.config-repository'
import { VsCodeLocalEngineRepository } from '@/infrastructure/vscode/host/local-engine.vscode-repository'
import { MementoPlatformCacheRepository } from '@/infrastructure/vscode/host/platform-cache.memento-repository'
import { SecretSessionRepository } from '@/infrastructure/vscode/host/session.secret-repository'
import { AuthenticationTokenRepository } from '@/infrastructure/vscode/host/token.authentication-repository'
import { VsCodeSettingsRepository } from '@/infrastructure/vscode/shared/settings.vscode-repository'
import { SettingsService } from '@/domain/service/shared/settings.service'
import { AppearanceSettingsService } from '@/domain/service/shared/appearance-settings.service'
import { PaintPreferencesService } from '@/domain/service/paint/editor/paint-preferences.service'
import { AUTH_PROVIDER_ID } from '@/extension/auth/host/warp-engine.auth-provider'

/** Every domain service of the toolbox, built once by {@link "extension/bootstrap/container".createServices} on the infrastructure that implements its ports. */
export interface Services {
  /** The configured WarpEngine hosts and the current one. */
  readonly hosts: HostService
  /** Discovery of a WarpEngine running on this machine. */
  readonly localEngine: LocalEngineService
  /** The signed-in connection to the current host: token and HTTP repositories. */
  readonly connection: ConnectionService
  /** The host's platform descriptions, cached in the global state. */
  readonly platforms: PlatformService
  /** Reading WarpEngine projects from the workspace folders. */
  readonly projects: ProjectService
  /** New games and WarpEngine added to a project from the host's templates. */
  readonly scaffold: ScaffoldService
  /** Connect: the repository, the CI and the catalog entry on the host, the remote in the working copy. */
  readonly connect: ConnectService
  /** Release: version bump, changelog, commit, tag and push. */
  readonly release: ReleaseService
  /** What the host would refuse in the metadata on a publish. */
  readonly publishCheck: PublishCheckService
  /** The project's state on the host: software, pipeline, runs, releases. */
  readonly remoteState: RemoteStateService
  /** The plan and the payload of playing a build, and the play links. */
  readonly play: PlayService
  /** Signing in to a host and the stored sessions. */
  readonly signIn: SignInService
  /** The host's catalog: softwares, releases, links, pipelines, statistics. */
  readonly catalog: CatalogService
  /** The pipeline preview of a project and starting a pipeline. */
  readonly pipelines: PipelineService
  /** The Makefile targets of a project. */
  readonly make: MakeService
  /** The loopback HTTP server Play serves the build from. */
  readonly preview: PreviewRepository
  /** A software's image gallery on the host. */
  readonly images: ImageService
  /** Pairing the local engine with another WarpEngine instance and its sync links. */
  readonly sync: SyncService
  /** Setting a project up on the local engine's git server and CI. */
  readonly localCi: LocalCiService
  /** The WarpEngine containers on this machine and their purge. */
  readonly servers: ServerService
  /** What the current host tells about itself, such as a software's admin page. */
  readonly hostInfo: HostInfoService
  /** What is set up and what is not, for the Health view. */
  readonly health: HealthService
  /** The dev containers of the projects: where their commands run, and running them there. */
  readonly devContainers: DevContainerService
  /** Why the current host does not answer, and waiting for Docker or the engine. */
  readonly repair: RepairService
  /** The public catalog's sources and forks, and cloning a source. */
  readonly clone: CloneService
  /** Where a fork can go, its name, and making it. */
  readonly fork: ForkService
  /** Pulling a fork's upstream. */
  readonly upstream: UpstreamService
  /** The CI settings form of a project's marker. */
  readonly ciSettings: CiSettingsService
  /** The sprite files of WarpEngine Paint. */
  readonly spriteFiles: SpriteFileService
  /** A project's Paint settings and sources. */
  readonly paintProject: PaintProjectService
  /** A sprite's export with its stored answers. */
  readonly paintExport: PaintExportService
  /** Import from File: new sprites from the graphics data a game loads. */
  readonly paintImport: PaintImportService
  /** The Paint state of a project for the Dashboard. */
  readonly paintIntegrity: PaintIntegrityService
  /** The Files check of a project for the Dashboard: the common, CI marker and platform rules. */
  readonly fileCheck: FileCheckService
  /** The behaviour settings: time limits, the local engine and its offers, the pipeline's polling, docker, the Dashboard at startup. */
  readonly settings: SettingsService
  /** The appearance settings: the status bar item, the project and catalog views, the Dashboard, Play. */
  readonly appearance: AppearanceSettingsService
  /** WarpEngine Paint's settings: the view switches, the defaults and the look a sprite opens with, export on save. */
  readonly paintPreferences: PaintPreferencesService
}

interface Infrastructure {
  readonly files: FileSystemRepository
  readonly git: SourceControlFactory
  readonly settings: SettingsService
}

/**
 * Creates every service on its infrastructure: the settings, the secret storage, the global state memento,
 * the workspace file system, the git and docker CLIs, the HTTP gateway and the preview server.
 *
 * @param context - The extension context; its global state caches the platforms and its secrets keep the sessions.
 * @returns The services, wired to each other.
 */
export function createServices(context: vscode.ExtensionContext): Services {
  const preferences: Pick<Services, 'settings' | 'appearance' | 'paintPreferences'> = settingsServices(new VsCodeSettingsRepository())
  const settings: SettingsService = preferences.settings
  const infrastructure: Infrastructure = { files: new VsCodeFileSystemRepository(), git: new GitCliFactory(), settings }
  const hosts: HostService = new HostService(new ConfigHostRepository())
  const localEngine: LocalEngineService = new LocalEngineService(discovery(settings), new VsCodeLocalEngineRepository(), hosts, (): boolean => settings.localEnabled())
  const connection: ConnectionService = new ConnectionService(hosts, new AuthenticationTokenRepository(AUTH_PROVIDER_ID), gateway(settings))
  const platforms: PlatformService = new PlatformService(hosts, connection, new MementoPlatformCacheRepository(context.globalState))
  const projects: ProjectService = new ProjectService(infrastructure.files, platforms, new ProcessShellRepository())
  const remote: Pick<Services, 'remoteState' | 'play' | 'signIn' | 'catalog' | 'pipelines' | 'preview'> = remoteServices(context, infrastructure, connection)
  const [runtime, hostInfo] = [new DockerContainerRuntime((): string => settings.docker()), new HostInfoService(discovery(settings), hosts)]
  const servers: ServerService = new ServerService(runtime)
  const project: Pick<Services, 'scaffold' | 'connect' | 'release' | 'publishCheck' | 'make' | 'fileCheck'> = projectServices(infrastructure, connection, projects)
  const forks: Pick<Services, 'clone' | 'fork' | 'upstream'> = forkServices({ infrastructure, connection, hosts, projects, signIn: remote.signIn })
  const devContainers: DevContainerService = new DevContainerService(new CliDevContainerRepository({ cli: context.asAbsolutePath(DEV_CONTAINER_CLI), node: process.execPath, docker: (): string => settings.docker() }), infrastructure.files)
  return {
    hosts, localEngine, connection, platforms, projects, ...project, ...remote, ...forks, ...preferences,
    images: new ImageService(connection), servers, hostInfo, devContainers,
    ...localServices({ settings, hosts, local: localEngine, signIn: remote.signIn, git: infrastructure.git }),
    ciSettings: new CiSettingsService(infrastructure.files, platforms, connection),
    ...paintServices(infrastructure.files, new ZlibCompressionRepository()),
    repair: new RepairService({ hosts, discovery: discovery(settings), local: new VsCodeLocalEngineRepository(), runtime, inside: () => devContainers.inside() }),
    health: new HealthService({ localEnabled: (): boolean => settings.localEnabled(), hosts, hostInfo, connection, local: localEngine, servers, publishCheck: project.publishCheck, files: infrastructure.files })
  }
}

interface LocalWiring {
  readonly settings: SettingsService
  readonly hosts: HostService
  readonly local: LocalEngineService
  readonly signIn: SignInService
  readonly git: SourceControlFactory
}

function localServices(wiring: LocalWiring): Pick<Services, 'sync' | 'localCi'> {
  const { settings, hosts, local, signIn, git } = wiring
  return {
    sync: new SyncService({ gateway: gateway(settings), discovery: discovery(settings), hosts, local, signIn }),
    localCi: new LocalCiService({ gateway: gateway(settings), local, sourceControl: git, limitMs: (): number => settings.localCiTimeoutMs() })
  }
}

function settingsServices(repository: VsCodeSettingsRepository): Pick<Services, 'settings' | 'appearance' | 'paintPreferences'> {
  return { settings: new SettingsService(repository), appearance: new AppearanceSettingsService(repository), paintPreferences: new PaintPreferencesService(repository) }
}

function paintServices(files: FileSystemRepository, compression: ZlibCompressionRepository): Pick<Services, 'spriteFiles' | 'paintProject' | 'paintExport' | 'paintImport' | 'paintIntegrity'> {
  const [paintProject, spriteFiles] = [new PaintProjectService(files), new SpriteFileService(files, compression)]
  const paintIntegrity: PaintIntegrityService = new PaintIntegrityService({ files, compression, dryRun: () => new OverlayFileSystemRepository(files) })
  return { spriteFiles, paintProject, paintIntegrity, paintExport: new PaintExportService(files, compression), paintImport: new PaintImportService({ files, sprites: spriteFiles, paintProject }) }
}

const DEV_CONTAINER_CLI = 'dist/devcontainer-cli/devcontainer.js'

function discovery(settings: SettingsService): HttpDiscoveryRepository {
  return new HttpDiscoveryRepository((): number => settings.probeTimeoutMs())
}

function gateway(settings: SettingsService): WarpEngineHttpGateway {
  return new WarpEngineHttpGateway((): number => settings.httpTimeoutMs())
}

interface ForkWiring {
  readonly infrastructure: Infrastructure
  readonly connection: ConnectionService
  readonly hosts: HostService
  readonly projects: ProjectService
  readonly signIn: SignInService
}

function forkServices(wiring: ForkWiring): Pick<Services, 'clone' | 'fork' | 'upstream'> {
  const { files, git } = wiring.infrastructure
  const clone: CloneService = new CloneService(wiring.connection, git, files)
  return {
    clone, upstream: new UpstreamService(git),
    fork: new ForkService({ gateway: gateway(wiring.infrastructure.settings), hosts: wiring.hosts, signIn: wiring.signIn, clone, projects: wiring.projects, sourceControl: git, files })
  }
}

function projectServices(infrastructure: Infrastructure, connection: ConnectionService, projects: ProjectService): Pick<Services, 'scaffold' | 'connect' | 'release' | 'publishCheck' | 'make' | 'fileCheck'> {
  const { files, git } = infrastructure
  return {
    scaffold: new ScaffoldService(new TarTemplateRepository((): number => infrastructure.settings.templateTimeoutMs()), files, git), connect: new ConnectService(connection, git, files),
    release: new ReleaseService({ sourceControl: git, files, connection, projects }),
    publishCheck: new PublishCheckService(connection, projects),
    make: new MakeService(files),
    fileCheck: new FileCheckService({ files, host: async () => connection.signedBuild(), sources: [new CommonFileRules(), new CiFileRules(), new PlatformFileRules()] })
  }
}

function remoteServices(context: vscode.ExtensionContext, infrastructure: Infrastructure, connection: ConnectionService): Pick<Services, 'remoteState' | 'play' | 'signIn' | 'catalog' | 'pipelines' | 'preview'> {
  return {
    remoteState: new RemoteStateService(connection, infrastructure.git), play: new PlayService(infrastructure.files, connection),
    signIn: new SignInService(connection, new SecretSessionRepository(context.secrets)), catalog: new CatalogService(connection),
    pipelines: new PipelineService(connection, infrastructure.git), preview: new PreviewServer((): number => infrastructure.settings.playUpstreamTimeoutMs())
  }
}
