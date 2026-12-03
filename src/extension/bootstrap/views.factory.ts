/**
 * Creates the views: the tree views, the schemas, the diagnostics, the tasks, the Play panel, the reports, the MCP server definition.
 *
 * @packageDocumentation
 */

import * as vscode from 'vscode'
import { MakeTaskProvider } from '@/extension/language/project/make.task-provider'
import { McpProvider } from '@/extension/language/project/mcp.provider'
import { WeFileSchemaProvider } from '@/extension/language/project/we-file-schema.provider'
import { PublishDiagnostics } from '@/extension/view/release/publish.diagnostics'
import { WeFileDiagnostics } from '@/extension/view/project/we-file.diagnostics'
import { CiDiagnostics } from '@/extension/view/ci/ci.diagnostics'
import { CiSettingsPanel } from '@/extension/view/ci/ci-settings.panel'
import { PlayRendererLoader } from '@/extension/view/play/play.assets'
import { PlayPanel } from '@/extension/view/play/play.panel'
import { ReportView } from '@/extension/view/release/report.view'
import { DashboardCollector } from '@/extension/view/app/dashboard.collector'
import { DashboardPanel } from '@/extension/view/app/dashboard.panel'
import { CatalogTreeView } from '@/extension/view/catalog/catalog.tree-view'
import { HealthTreeView } from '@/extension/view/app/health.tree-view'
import { ProjectTreeView } from '@/extension/view/app/project.tree-view'
import { ServersTreeView } from '@/extension/view/local/servers.tree-view'
import { SyncTreeView } from '@/extension/view/local/sync.tree-view'
import { TreeProvider } from '@/extension/view/shared/tree.provider'
import type { Services } from '@/extension/bootstrap/container'
import type { Workspace } from '@/extension/bootstrap/workspace.factory'

/** Everything the toolbox draws, built by {@link "extension/bootstrap/views.factory".createViews}. */
export interface Views {
  /** The WarpEngine project view (`warpengine.project`) on a {@link ProjectTreeView}. */
  readonly projectTree: TreeProvider
  /** The catalog view (`warpengine.catalog`) on a {@link CatalogTreeView}. */
  readonly catalogTree: TreeProvider
  /** The Sync view (`warpengine.sync`) on a {@link SyncTreeView}. */
  readonly syncTree: TreeProvider
  /** The Local Server view (`warpengine.servers`) on a {@link ServersTreeView}. */
  readonly serversTree: TreeProvider
  /** The Health view (`warpengine.health`) on a {@link HealthTreeView}. */
  readonly healthTree: TreeProvider
  /** The Dashboard tab. */
  readonly dashboard: DashboardPanel
  /** The JSON schemas of the WarpEngine files: the bundled ones and the host's metadata schemas. */
  readonly schemas: WeFileSchemaProvider
  /** The unknown `we.*.json` files of the projects as warnings. */
  readonly weFiles: WeFileDiagnostics
  /** The publish check problems on the metadata file. */
  readonly diagnostics: PublishDiagnostics
  /** The Makefile targets as VS Code tasks. */
  readonly tasks: MakeTaskProvider
  /** The Play panel. */
  readonly player: PlayPanel
  /** The read-only report documents (checklists, statistics, pipeline preview). */
  readonly reports: ReportView
  /** The host's Admin API as an MCP server definition. */
  readonly mcp: McpProvider
  /** The CI settings form's tab. */
  readonly ciSettings: CiSettingsPanel
  /** The problems of the CI marker on the marker file. */
  readonly ciDiagnostics: CiDiagnostics
}

/**
 * Creates the views on the services and the workspace state.
 *
 * @param context - The extension context; its extension URI locates the Play assets.
 * @param services - The services from {@link "extension/bootstrap/container".createServices}.
 * @param workspace - The workspace state from {@link "extension/bootstrap/workspace.factory".createWorkspace}.
 * @returns The views, not registered yet: `activate` registers them.
 */
export function createViews(context: vscode.ExtensionContext, services: Services, workspace: Workspace): Views {
  const { projects, states } = workspace
  const tasks: MakeTaskProvider = new MakeTaskProvider(projects, services.make, services.devContainers, services.settings)
  return {
    tasks,
    projectTree: new TreeProvider(new ProjectTreeView({ hosts: services.hosts, projects, states, play: services.play, local: services.localEngine, hostInfo: services.hostInfo, appearance: services.appearance, settings: services.settings })),
    catalogTree: new TreeProvider(new CatalogTreeView({ hosts: services.hosts, catalog: services.catalog, platforms: services.platforms, play: services.play, images: services.images, projects, sources: services.clone, appearance: services.appearance })),
    syncTree: new TreeProvider(new SyncTreeView(services.localEngine, services.sync)),
    serversTree: new TreeProvider(new ServersTreeView(services.servers, services.devContainers)),
    healthTree: new TreeProvider(new HealthTreeView(services.health, projects, states)),
    dashboard: new DashboardPanel(new DashboardCollector({
      hosts: services.hosts, projects, states, health: services.health, catalog: services.catalog, platforms: services.platforms,
      play: services.play, servers: services.servers, local: services.localEngine, sync: services.sync, known: workspace.known, paint: services.paintIntegrity, files: services.fileCheck
    }), workspace.known, context.extensionUri, { settings: services.settings, appearance: services.appearance }),
    schemas: new WeFileSchemaProvider(services.hosts, services.connection, projects), weFiles: new WeFileDiagnostics(projects),
    diagnostics: new PublishDiagnostics(services.hosts, projects, services.publishCheck, services.settings),
    reports: new ReportView(),
    ciSettings: new CiSettingsPanel(context.extensionUri), ciDiagnostics: new CiDiagnostics(),
    mcp: new McpProvider(services.hosts, services.connection),
    player: new PlayPanel({
      hosts: services.hosts, projects, play: services.play, make: services.make, tasks,
      preview: services.preview, renderers: new PlayRendererLoader(context.extensionUri), appearance: services.appearance
    })
  }
}
