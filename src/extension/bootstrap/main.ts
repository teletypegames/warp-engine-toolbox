/**
 * The entry point of the extension: `activate` builds and registers everything, `deactivate` leaves it to the subscriptions.
 *
 * @packageDocumentation
 */

import * as vscode from 'vscode'
import { commandTable } from '@/extension/command/command.table'
import { CommandRegistry } from '@/extension/command/command.registry'
import { TASK_TYPE } from '@/extension/language/project/make.task-provider'
import { MarkerCompletionProvider } from '@/extension/language/project/marker.completion-provider'
import { MarkerHoverProvider } from '@/extension/language/project/marker.hover-provider'
import { MarkerLensProvider } from '@/extension/language/project/marker.lens-provider'
import { MARKER_SELECTOR } from '@/extension/language/project/marker.selector'
import { Dialogs } from '@/extension/ui/shared/dialogs'
import { METADATA_VIEW, MetadataEditor } from '@/extension/view/project/metadata.editor'
import { PipelineStatusBar } from '@/extension/view/release/pipeline.status-bar'
import type { TreeNode } from '@/extension/view/shared/tree.node'
import type { TreeProvider } from '@/extension/view/shared/tree.provider'
import { ViewOpener } from '@/extension/view/app/view.opener'
import { HostWatcher } from '@/extension/workspace/host/host.watcher'
import { PaintSourcesWatcher } from '@/extension/workspace/paint/paint-sources.watcher'
import { PaintWatcher } from '@/extension/workspace/paint/paint.watcher'
import { SPRITE_EDITOR_VIEW, SpriteEditorProvider } from '@/extension/view/paint/sprite-editor.provider'
import type { SpriteFlows } from '@/extension/view/paint/sprite-editor.provider'
import type { SpriteDocument } from '@/extension/view/paint/sprite.document'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { CellsMessage, InfoMessage, ReferenceMessage } from '@/domain/model/paint/editor/sprite-message.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { GifJob } from '@/domain/model/paint/file/gif-writer.model'
import { LateInstallHint } from '@/extension/workspace/host/late-install.hint'
import { createServices } from '@/extension/bootstrap/container'
import type { Services } from '@/extension/bootstrap/services'
import { createControllers, type Controllers } from '@/extension/bootstrap/controllers.factory'
import type { Disposer } from '@/extension/bootstrap/disposer'
import { wireEvents } from '@/extension/bootstrap/events.wiring'
import type { ToolboxApi } from '@/extension/bootstrap/toolbox.api'
import { createViews, type Views } from '@/extension/bootstrap/views.factory'
import { createWorkspace, type Workspace } from '@/extension/bootstrap/workspace.factory'

let stopDevContainers: () => Promise<void> = async (): Promise<void> => Promise.resolve()

/**
 * Activates the toolbox.
 *
 * Creates the services, the workspace state, the views and the controllers; registers the tree views
 * (`warpengine.project`, `warpengine.catalog`, `warpengine.servers`, `warpengine.health`, `warpengine.sync`) with the
 * {@link extension/view/app/view.opener!ViewOpener} that opens the collapsed ones when due, the metadata editor,
 * the Makefile task provider, the marker completion, hover and lens, the MCP server definition, the pipeline
 * status bar, the commands, the event wiring and the watcher that keeps `we.paint.json` with renamed and deleted
 * sources, all as subscriptions of the context. Then reads the projects,
 * looks for a local engine, sets the `warpengine.signedIn` and `warpengine.inDevContainer` context keys (`warpengine.paint.available` follows the current
 * project's platform) and, at the first start after the install, opens
 * the Dashboard; in a dev container the toolbox was installed into after the window opened, it offers to reload the window.
 *
 * @param context - The extension context that owns the subscriptions.
 * @returns The {@link ToolboxApi} the integration tests drive.
 */
export async function activate(context: vscode.ExtensionContext): Promise<ToolboxApi> {
  const services: Services = createServices(context)
  const workspace: Workspace = createWorkspace(context, services)
  const views: Views = createViews(context, services, workspace)
  const controllers: Controllers = createControllers(context, services, workspace, views)
  const hostWatcher: HostWatcher = new HostWatcher(services.hosts)
  stopDevContainers = async (): Promise<void> => services.devContainers.stopStarted()
  context.subscriptions.push(
    hostWatcher, new PaintWatcher(workspace.projects), new PaintSourcesWatcher(workspace.projects, services.paintProject), workspace.projects, workspace.states, workspace.auth, ...disposables(views), ...registrations(context, services, workspace, views),
    ...wireEvents({ workspace, views, controllers, hostWatcher, hostInfo: services.hostInfo, settings: services.settings, appearance: services.appearance }),
    ...CommandRegistry.register(commandTable(controllers)),
    paintEditor(context, services, workspace, controllers)
  )
  await workspace.projects.refresh()
  await controllers.localEngine.discover().catch(() => null)
  await Dialogs.setContext('warpengine.signedIn', (await services.connection.token(false)) !== null)
  void views.dashboard.openOnStartup(context.globalState)
  await Dialogs.setContext('warpengine.inDevContainer', services.devContainers.inside())
  void LateInstallHint.offer(context.extensionPath, services.devContainers.inside())
  return { ...workspace, ...views, platforms: services.platforms, hosts: services.hosts, scaffold: services.scaffold, sync: services.sync, signIn: services.signIn, localCi: services.localCi, servers: services.servers }
}

/**
 * Deactivates the toolbox: stops the dev containers this window started (they are kept for the next start); the
 * context subscriptions dispose everything else.
 *
 * @returns When the containers are stopped.
 */
export async function deactivate(): Promise<void> {
  await stopDevContainers()
}

function paintEditor(context: vscode.ExtensionContext, services: Services, workspace: Workspace, controllers: Controllers): Disposer {
  const provider: SpriteEditorProvider = new SpriteEditorProvider({ extensionUri: context.extensionUri, files: services.spriteFiles, projects: workspace.projects, flows: spriteFlows(controllers), preferences: services.paintPreferences })
  controllers.paintFiles.attach(provider)
  controllers.spriteExport.attach(provider)
  controllers.spriteBatch.attach(provider)
  const settings: vscode.FileSystemWatcher = vscode.workspace.createFileSystemWatcher('**/{we.paint.json,.warpengine/paint.json}')
  const refresh = (): void => { void provider.refreshProject() }
  settings.onDidChange(refresh)
  settings.onDidCreate(refresh)
  settings.onDidDelete(refresh)
  return vscode.Disposable.from(vscode.window.registerCustomEditorProvider(SPRITE_EDITOR_VIEW, provider, { webviewOptions: { retainContextWhenHidden: true }, supportsMultipleEditorsPerDocument: false }), settings)
}

function spriteFlows(controllers: Controllers): SpriteFlows {
  const { sprite, paintFiles } = controllers
  return {
    convert: async (document: SpriteDocument): Promise<void> => { await sprite.convert(document) },
    saveNew: async (made: Sprite, near: vscode.Uri): Promise<void> => { await sprite.saveNew(made, near) },
    importPalette: async (): Promise<PaletteColor[] | null> => paintFiles.importPalette(),
    exportPalette: async (colors: readonly PaletteColor[], near: vscode.Uri): Promise<void> => { await paintFiles.exportPalette(colors, near) },
    pickReference: async (near: vscode.Uri): Promise<ReferenceMessage | null> => paintFiles.pickReference(near),
    exportGif: async (shown: Sprite, job: GifJob, near: vscode.Uri): Promise<void> => { await paintFiles.exportGif(shown, job, near) },
    cells: async (shown: Sprite, near: vscode.Uri): Promise<CellsMessage> => controllers.spriteCells.cells(shown, near),
    saved: async (document: SpriteDocument): Promise<void> => { await controllers.spriteBatch.saved(document) },
    reference: async (shown: Sprite, near: vscode.Uri): Promise<ReferenceMessage | null> => paintFiles.reference(shown, near),
    info: async (shown: Sprite, near: vscode.Uri): Promise<InfoMessage> => controllers.spriteInfo.info(shown, near),
    changeExport: async (shown: Sprite, near: vscode.Uri): Promise<void> => { await controllers.spriteInfo.changeExport(shown, near) }
  }
}

function disposables(views: Views): Disposer[] {
  return [views.projectTree, views.catalogTree, views.syncTree, views.serversTree, views.healthTree, views.dashboard, views.schemas, views.diagnostics, views.player, views.reports, views.mcp, views.ciSettings, views.ciDiagnostics, views.weFiles]
}

function treeViews(context: vscode.ExtensionContext, services: Services, views: Views): Disposer[] {
  const create = (id: string, provider: TreeProvider): vscode.TreeView<TreeNode> => vscode.window.createTreeView(id, { treeDataProvider: provider })
  const catalog: vscode.TreeView<TreeNode> = create('warpengine.catalog', views.catalogTree)
  const servers: vscode.TreeView<TreeNode> = create('warpengine.servers', views.serversTree)
  const all: vscode.TreeView<TreeNode>[] = [create('warpengine.project', views.projectTree), catalog, servers, create('warpengine.health', views.healthTree), create('warpengine.sync', views.syncTree)]
  const opener: ViewOpener = new ViewOpener({
    views: all, catalog: { view: catalog, provider: views.catalogTree }, servers: { view: servers, provider: views.serversTree },
    containers: services.servers, memory: context.globalState
  })
  void opener.open()
  return [...all, ...opener.watch()]
}

function registrations(context: vscode.ExtensionContext, services: Services, workspace: Workspace, views: Views): Disposer[] {
  return [
    new PipelineStatusBar(workspace.states, { local: services.localEngine, hostInfo: services.hostInfo, appearance: services.appearance, settings: services.settings }),
    ...treeViews(context, services, views),
    vscode.window.registerCustomEditorProvider(METADATA_VIEW, new MetadataEditor(context.extensionUri, views.schemas, workspace.projects)),
    vscode.tasks.registerTaskProvider(TASK_TYPE, views.tasks),
    vscode.languages.registerCompletionItemProvider(MARKER_SELECTOR, new MarkerCompletionProvider(services.platforms), ':', ' '),
    vscode.languages.registerHoverProvider(MARKER_SELECTOR, new MarkerHoverProvider(services.platforms)),
    vscode.languages.registerCodeLensProvider(MARKER_SELECTOR, new MarkerLensProvider()),
    vscode.lm.registerMcpServerDefinitionProvider('warpengine', views.mcp)
  ]
}
