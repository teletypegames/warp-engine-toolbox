/**
 * The WarpEngine project view: the current project, locally and on the host.
 *
 * @packageDocumentation
 */

import * as vscode from 'vscode'
import { Releases, type Release } from '@/domain/model/host/catalog.model'
import { PipelineRuns, type PipelineRun } from '@/domain/model/host/pipeline.model'
import type { Project } from '@/domain/model/project/project.model'
import { RemoteStates, type RemoteState } from '@/domain/model/release/remote-state.model'
import type { HostInfoService } from '@/domain/service/host/host-info.service'
import type { HostService } from '@/domain/service/host/host.service'
import type { LocalEngineService } from '@/domain/service/host/local-engine.service'
import type { PlayService } from '@/domain/service/play/play.service'
import { t } from '@/extension/ui/shared/l10n'
import type { ProjectRegistry } from '@/extension/workspace/project/project.registry'
import type { RemoteStateStore } from '@/extension/workspace/release/remote-state.store'
import { PlatformFormatter } from '@/extension/view/host/platform.formatter'
import { ReleaseNode } from '@/extension/view/catalog/release.node'
import { TreeNode } from '@/extension/view/shared/tree.node'
import type { TreeView } from '@/extension/view/shared/tree.provider'
import type { AppearanceSettingsService } from '@/domain/service/shared/appearance-settings.service'
import type { SettingsService } from '@/domain/service/shared/settings.service'
import type { VersionDisplay } from '@/domain/model/shared/toolbox-settings.model'


/** What {@link ProjectTreeView} reads. */
export interface ProjectTreeDependencies {
  /** The current host. */
  readonly hosts: HostService
  /** The current project and its version. */
  readonly projects: ProjectRegistry
  /** The project's state on the host. */
  readonly states: RemoteStateStore
  /** The play links. */
  readonly play: PlayService
  /** The software's admin page. */
  readonly hostInfo: HostInfoService
  /** Whether the current host is the local engine. */
  readonly local: LocalEngineService
  /** How many runs and releases to list and where the version goes. */
  readonly appearance: AppearanceSettingsService
  /** Tells whether the local engine is on, for Set up local CI. */
  readonly settings: SettingsService
}

/**
 * The content of the project view (`warpengine.project`): the platform (with its docs), the name and version, the metadata, Play, Check publish and CI Settings…; on the host Sign in, Connect or Set up local CI, Release…, the pipeline and its runs, this branch's build, the releases and the admin page.
 */
export class ProjectTreeView implements TreeView {
  private readonly hosts: HostService
  private readonly projects: ProjectRegistry
  private readonly states: RemoteStateStore
  private readonly play: PlayService
  private readonly hostInfo: HostInfoService
  private readonly local: LocalEngineService
  private readonly appearance: AppearanceSettingsService
  private readonly settings: SettingsService

  /**
   * Creates the view.
   *
   * @param deps - What it reads.
   */
  public constructor(deps: ProjectTreeDependencies) {
    this.hosts = deps.hosts
    this.projects = deps.projects
    this.states = deps.states
    this.play = deps.play
    this.hostInfo = deps.hostInfo
    this.local = deps.local
    this.appearance = deps.appearance
    this.settings = deps.settings
  }

  /**
   * Returns the nodes of the current project: the local ones, then a sign-in or reauthorize node, or the nodes of its state on the host.
   *
   * @returns The root nodes; none without a current project.
   */
  public async roots(): Promise<TreeNode[]> {
    const project: Project | null = this.projects.current()
    if (!project) return []
    const nodes: TreeNode[] = [this.platformNode(project), ...(await this.localNodes(project))]
    const state: RemoteState | null = this.states.current()
    if (!state?.signedIn) return [...nodes, this.signInNode()]
    if (state.unauthorized) return [...nodes, TreeNode.reauthorize()]
    return [...nodes, ...this.remoteNodes(project, state), ...(await this.adminNodes(state))]
  }

  private async adminNodes(state: RemoteState): Promise<TreeNode[]> {
    const url: string | null = state.software ? await this.hostInfo.adminUrl(state.software) : null
    if (!url) return []
    return [new TreeNode(t('Admin page'), { description: this.hosts.current()?.name ?? '', tooltip: url, icon: 'globe', command: TreeNode.openUrl(url), context: 'link' })]
  }

  private platformNode(project: Project): TreeNode {
    const docs: string | null = project.platform?.docsUrl ?? null
    return new TreeNode(project.platformLabel, {
      description: project.platform ? project.platformName : t('unknown on this host'), icon: 'circuit-board',
      tooltip: project.platform ? new vscode.MarkdownString(PlatformFormatter.describe(project.platform)) : t('The host does not know this platform'),
      ...(docs ? { context: 'docs', data: docs } : {})
    })
  }

  private async localNodes(project: Project): Promise<TreeNode[]> {
    const version: string | null = await this.projects.version(project)
    const nodes: TreeNode[] = [ProjectTreeView.nameNode(project.name, version ?? t('no version'), this.appearance.versionDisplay())]
    if (project.metadataPath) nodes.push(this.metadataNode(project.metadataPath))
    nodes.push(
      new TreeNode(t('Play'), { description: project.platform?.web.length ? t('in the web runtime') : t('the web build'), icon: 'play', command: { title: t('Play'), command: 'warpengine.play' } }),
      new TreeNode(t('Check publish'), { icon: 'checklist', command: { title: t('Check'), command: 'warpengine.checkPublish' } }),
      new TreeNode(t('CI Settings…'), { description: vscode.workspace.asRelativePath(project.markerPath), icon: 'settings-gear', command: { title: t('CI Settings…'), command: 'warpengine.ciSettings' } })
    )
    return nodes
  }

  private static nameNode(name: string, version: string, display: VersionDisplay): TreeNode {
    if (display === 'label') return new TreeNode(`${name} ${version}`, { icon: 'tag' })
    return new TreeNode(name, { icon: 'tag', ...(display === 'description' ? { description: version } : { tooltip: version }) })
  }

  private metadataNode(path: string): TreeNode {
    const uri: vscode.Uri = vscode.Uri.file(path)
    return new TreeNode(t('Metadata'), { description: vscode.workspace.asRelativePath(uri), icon: 'json', command: { title: t('Open'), command: 'warpengine.editMetadata', arguments: [uri] } })
  }

  private signInNode(): TreeNode {
    return new TreeNode(t('Sign in'), { description: this.hosts.current()?.name ?? t('set a host first'), icon: 'sign-in', command: { title: t('Sign in'), command: 'warpengine.signIn' } })
  }

  private remoteNodes(project: Project, state: RemoteState): TreeNode[] {
    const nodes: TreeNode[] = state.error ? [new TreeNode(state.error, { icon: 'warning' })] : []
    nodes.push(...this.startNodes(state))
    if (!state.software) return nodes
    nodes.push(new TreeNode(t('Release…'), { description: t('bump, tag, push'), icon: 'rocket', command: { title: t('Release'), command: 'warpengine.release' } }))
    if (state.ciRepository) nodes.push(this.pipelineNode(state))
    if (RemoteStates.isOnSideBranch(state)) nodes.push(this.branchNode(project, state))
    nodes.push(this.releasesNode(project, state))
    return nodes
  }

  private startNodes(state: RemoteState): TreeNode[] {
    if (state.error !== null) return []
    if (this.settings.localEnabled() && this.local.isCurrentHost()) {
      return state.ciRepository ? [] : [new TreeNode(t('Set up local CI'), { icon: 'server-environment', command: { title: t('Set up local CI'), command: 'warpengine.setupLocalCi' } })]
    }
    return state.software ? [] : [new TreeNode(t('Connect'), { description: t('repository, CI and catalog entry'), icon: 'plug', command: { title: t('Connect'), command: 'warpengine.connect' } })]
  }

  private pipelineNode(state: RemoteState): TreeNode {
    const run: PipelineRun | null = RemoteStates.latestRun(state)
    const description: string = run ? `#${String(run.number)} ${run.status}${state.headRun ? '' : ` ${t('(not HEAD)')}`}` : t('no runs')
    return new TreeNode(t('Pipeline'), {
      description, icon: 'server-process', context: 'ciRepository', data: state.ciRepository, expanded: false,
      load: (): TreeNode[] => state.runs.slice(0, this.appearance.projectRuns()).map((item: PipelineRun) => ProjectTreeView.runNode(item))
    })
  }

  private static runNode(run: PipelineRun): TreeNode {
    return new TreeNode(`#${String(run.number)} ${run.status}`, {
      description: `${run.event ?? ''} ${run.branch ?? ''} ${run.commit?.slice(0, 7) ?? ''}`.trim(),
      tooltip: run.message ?? '', icon: ProjectTreeView.runIcon(run),
      ...(run.url ? { command: TreeNode.openUrl(run.url), context: 'link' } : {})
    })
  }

  private static runIcon(run: PipelineRun): string {
    if (PipelineRuns.isSuccess(run)) return 'pass'
    return PipelineRuns.isRunning(run) ? 'sync' : 'error'
  }

  private branchNode(project: Project, state: RemoteState): TreeNode {
    const build: Release | null = state.branchBuild
    const url: string | null = build ? this.play.playUrl(project.name, build.version) : null
    return new TreeNode(t('This branch'), {
      description: build ? `${state.branch ?? ''} · ${build.version}` : `${state.branch ?? ''} · ${t('no build yet (push it)')}`,
      icon: 'git-branch', tooltip: t('The development build of this branch: not listed in the catalog, playable by its link'),
      ...(url ? { command: TreeNode.openUrl(url), context: 'link branchbuild' } : {})
    })
  }

  private releasesNode(project: Project, state: RemoteState): TreeNode {
    const releases: Release[] = Releases.listed(state.releases)
    return new TreeNode(t('Releases'), {
      description: String(releases.length), icon: 'versions', expanded: true,
      load: (): TreeNode[] => releases.slice(0, this.appearance.projectReleases()).map((release: Release) =>
        ReleaseNode.create({ release, name: project.name, platform: project.platform }, this.play.playUrl(project.name, release.version)))
    })
  }
}
