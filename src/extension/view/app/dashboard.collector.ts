/**
 * What the Dashboard shows, gathered from the same stores and services the sidebar views read.
 *
 * @packageDocumentation
 */

import { Releases, type Release, type Software } from '../../../domain/model/host/catalog.model'
import type { HealthSection } from '../../../domain/model/app/health.model'
import { PaintAccess } from '../../../domain/model/paint/paint-access.model'
import type { GraphicsDescription } from '../../../domain/model/host/graphics-description.model'
import type { PaintIntegrity } from '../../../domain/model/paint/paint-integrity.model'
import type { Host } from '../../../domain/model/host/host.model'
import type { PipelineRun } from '../../../domain/model/host/pipeline.model'
import type { Project } from '../../../domain/model/project/project.model'
import type { RemoteState } from '../../../domain/model/release/remote-state.model'
import type { ServerContainer } from '../../../domain/model/local/server.model'
import type { SyncLink } from '../../../domain/model/host/sync.model'
import type { CatalogOverview, CatalogService } from '../../../domain/service/catalog/catalog.service'
import type { HealthService } from '../../../domain/service/app/health.service'
import type { HostService } from '../../../domain/service/host/host.service'
import type { LocalEngineService } from '../../../domain/service/host/local-engine.service'
import type { PaintIntegrityService } from '../../../domain/service/paint/paint-integrity.service'
import type { FileCheckService } from '../../../domain/service/files/file-check.service'
import type { FileReport } from '../../../domain/model/files/file-check.model'
import type { PlayService } from '../../../domain/service/play/play.service'
import type { PlatformService } from '../../../domain/service/host/platform.service'
import type { ServerService } from '../../../domain/service/local/server.service'
import type { SyncService } from '../../../domain/service/local/sync.service'
import type { KnownProjectsStore } from '../../workspace/project/known-projects.store'
import type { ProjectRegistry } from '../../workspace/project/project.registry'
import type { RemoteStateStore } from '../../workspace/release/remote-state.store'

/** The current project as the Dashboard heads it. */
export interface DashboardProject {
  /** The game's title. */
  readonly title: string
  /** The software name. */
  readonly name: string
  /** The platform's label. */
  readonly platform: string
  /** The local version, or `null` when it cannot be read. */
  readonly version: string | null
  /** The checked-out branch, or `null`. */
  readonly branch: string | null
}

/** A release row with its play link. */
export interface DashboardRelease {
  /** The release. */
  readonly release: Release
  /** Where it plays on the web, or `null`. */
  readonly playUrl: string | null
}

/** Where a catalog entry's project is on this machine. */
export type LocalCopy = 'here' | 'known' | null

/** A row of the catalog table. */
export interface DashboardSoftware {
  /** The software. */
  readonly software: Software
  /** Its platform's label. */
  readonly platform: string
  /** `here` when its project is open in this window, `known` when it was opened here before, `null` otherwise. */
  readonly local: LocalCopy
}

/** The catalog table. */
export interface DashboardCatalog {
  /** Who is signed in, or `null`. */
  readonly principal: string | null
  /** The softwares, by platform and title. */
  readonly softwares: readonly DashboardSoftware[]
}

/** Everything the Dashboard page shows; `null` parts are left out. */
export interface DashboardData {
  /** The current host, or `null`. */
  readonly host: Host | null
  /** The current project, or `null`. */
  readonly project: DashboardProject | null
  /** The Health view's groups. */
  readonly health: readonly HealthSection[]
  /** The project's latest pipeline runs, newest first. */
  readonly runs: readonly PipelineRun[]
  /** The commit checked out, to mark its run. */
  readonly head: string | null
  /** The project's listed releases, newest first. */
  readonly releases: readonly DashboardRelease[]
  /** The development build of the current side branch, or `null`. */
  readonly branchBuild: DashboardRelease | null
  /** The catalog summary, or `null` when not signed in. */
  readonly catalog: DashboardCatalog | null
  /** The local containers, or `null` when Docker could not be asked. */
  readonly containers: readonly ServerContainer[] | null
  /** The sync partners, or `null` when there is no local engine. */
  readonly sync: readonly SyncLink[] | null
  /** The project's Paint sources and generated files, or `null` when Paint is off for the project. */
  readonly paint: PaintIntegrity | null
  /** The project's Files check, or `null` without a project. */
  readonly files: FileReport | null
}

/** What {@link DashboardCollector} reads. */
export interface DashboardSources {
  /** The current host. */
  readonly hosts: HostService
  /** The workspace's projects. */
  readonly projects: ProjectRegistry
  /** The current project's remote state. */
  readonly states: RemoteStateStore
  /** The Health checks. */
  readonly health: HealthService
  /** The catalog overview. */
  readonly catalog: CatalogService
  /** The platform labels. */
  readonly platforms: PlatformService
  /** The play links. */
  readonly play: PlayService
  /** The local containers. */
  readonly servers: ServerService
  /** The local engine, whose sync partners are listed. */
  readonly local: LocalEngineService
  /** The sync partners. */
  readonly sync: SyncService
  /** The folders of the projects opened before. */
  readonly known: KnownProjectsStore
  /** The Paint state of the project. */
  readonly paint: PaintIntegrityService
  /** The Files check of the project. */
  readonly files: FileCheckService
}

/** Gathers the {@link DashboardData}; each part that fails is left empty instead of failing the page. */
export class DashboardCollector {
  /**
   * Creates the collector.
   *
   * @param sources - What it reads.
   */
  public constructor(private readonly sources: DashboardSources) {}

  /**
   * Reads everything the Dashboard shows: the stored remote state, and the host (HTTP), Docker and the publish check
   * through the Health checks, the catalog overview, the sync partners, and the Paint state (every sprite exported
   * into memory, nothing written).
   *
   * @returns The data.
   */
  public async collect(): Promise<DashboardData> {
    const project: Project | null = this.sources.projects.current()
    const state: RemoteState | null = this.sources.states.current()
    const [health, catalog, containers, sync, paint, files] = await Promise.all([
      this.sources.health.sections(project, state).catch((): HealthSection[] => []),
      this.catalog(), this.sources.servers.containers().catch((): null => null), this.syncLinks(), this.paint(project),
      project ? this.sources.files.check(project).catch((): null => null) : null
    ])
    return { host: this.sources.hosts.current(), health, catalog, containers, sync, paint, files, ...(await this.projectPart(project, state)) }
  }

  private async projectPart(project: Project | null, state: RemoteState | null): Promise<Pick<DashboardData, 'project' | 'runs' | 'head' | 'releases' | 'branchBuild'>> {
    const empty: Pick<DashboardData, 'runs' | 'head' | 'releases' | 'branchBuild'> = { runs: [], head: null, releases: [], branchBuild: null }
    if (!project) return { project: null, ...empty }
    const head: DashboardProject = await this.project(project, state)
    if (!state) return { project: head, ...empty }
    return {
      project: head, runs: state.runs, head: state.head,
      releases: Releases.listed(state.releases).map((release: Release) => this.release(project, release)),
      branchBuild: state.branchBuild ? this.release(project, state.branchBuild) : null
    }
  }

  private async project(project: Project, state: RemoteState | null): Promise<DashboardProject> {
    return { title: project.title, name: project.name, platform: project.platformLabel, version: await this.sources.projects.version(project), branch: state?.branch ?? null }
  }

  private release(project: Project, release: Release): DashboardRelease {
    return { release, playUrl: this.sources.play.playUrl(project.name, release.version) }
  }

  private async catalog(): Promise<DashboardCatalog | null> {
    const overview: CatalogOverview | null = await this.sources.catalog.overview().catch((): null => null)
    if (!overview) return null
    const labels: Map<string, string> = new Map<string, string>((await this.sources.platforms.all().catch(() => [])).map((platform) => [platform.name, platform.label]))
    const open: Set<string> = new Set<string>(this.sources.projects.all().map((project: Project) => project.name))
    const rows: DashboardSoftware[] = await Promise.all(overview.softwares.map(async (software: Software) => ({
      software, platform: labels.get(software.platform) ?? software.platform, local: await this.localCopy(software.name, open)
    })))
    rows.sort((a: DashboardSoftware, b: DashboardSoftware) => a.platform.localeCompare(b.platform) || a.software.title.localeCompare(b.software.title))
    return { principal: overview.principal?.label ?? null, softwares: rows }
  }

  private async localCopy(name: string, open: ReadonlySet<string>): Promise<LocalCopy> {
    if (open.has(name)) return 'here'
    return (await this.sources.known.folderOf(name)) ? 'known' : null
  }

  private async paint(project: Project | null): Promise<PaintIntegrity | null> {
    const profile: GraphicsDescription | null = PaintAccess.profile(project)
    if (!project || !profile) return null
    return this.sources.paint.integrity(project.folder, profile).catch((): null => null)
  }

  private async syncLinks(): Promise<SyncLink[] | null> {
    if (!this.sources.local.current()) return null
    return this.sources.sync.links().catch((): SyncLink[] => [])
  }
}
