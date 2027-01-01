/**
 * The domain services of the toolbox as the composition root hands them to the extension objects.
 *
 * @module
 */
import type { AppearanceSettingsService } from '@/domain/service/shared/appearance-settings.service'
import type { BuildUploadService } from '@/domain/service/release/build-upload.service'
import type { CatalogService } from '@/domain/service/catalog/catalog.service'
import type { CiSettingsService } from '@/domain/service/ci/ci-settings.service'
import type { CloneService } from '@/domain/service/catalog/clone.service'
import type { ConnectService } from '@/domain/service/release/connect.service'
import type { ConnectionService } from '@/domain/service/host/connection.service'
import type { DevContainerService } from '@/domain/service/project/dev-container.service'
import type { FileCheckService } from '@/domain/service/files/file-check.service'
import type { ForkService } from '@/domain/service/catalog/fork.service'
import type { HealthService } from '@/domain/service/app/health.service'
import type { HostInfoService } from '@/domain/service/host/host-info.service'
import type { HostService } from '@/domain/service/host/host.service'
import type { ImageService } from '@/domain/service/catalog/image.service'
import type { LocalCiService } from '@/domain/service/local/local-ci.service'
import type { LocalEngineService } from '@/domain/service/host/local-engine.service'
import type { MakeService } from '@/domain/service/project/make.service'
import type { PaintExportService } from '@/domain/service/paint/export/paint-export.service'
import type { PaintImportService } from '@/domain/service/paint/import/paint-import.service'
import type { PaintIntegrityService } from '@/domain/service/paint/export/paint-integrity.service'
import type { PaintPreferencesService } from '@/domain/service/paint/editor/paint-preferences.service'
import type { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import type { PipelineService } from '@/domain/service/release/pipeline.service'
import type { PlatformService } from '@/domain/service/host/platform.service'
import type { PlayService } from '@/domain/service/play/play.service'
import type { PreviewRepository } from '@/domain/repository/play/preview.repository'
import type { ProjectService } from '@/domain/service/project/project.service'
import type { PublishCheckService } from '@/domain/service/release/publish-check.service'
import type { ReleaseService } from '@/domain/service/release/release.service'
import type { RemoteStateService } from '@/domain/service/release/remote-state.service'
import type { RepairService } from '@/domain/service/local/repair.service'
import type { ScaffoldService } from '@/domain/service/project/scaffold.service'
import type { ServerService } from '@/domain/service/local/server.service'
import type { SettingsService } from '@/domain/service/shared/settings.service'
import type { SignInService } from '@/domain/service/host/sign-in.service'
import type { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'
import type { SyncService } from '@/domain/service/local/sync.service'
import type { UpstreamService } from '@/domain/service/catalog/upstream.service'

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
  /** Upload Build: a local build published with an application key. */
  readonly buildUpload: BuildUploadService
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
