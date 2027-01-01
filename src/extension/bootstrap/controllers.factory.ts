/**
 * Creates the controllers, the last of the extension objects, on the services, the workspace state and the views.
 *
 * @packageDocumentation
 */

import type * as vscode from 'vscode'
import { BuildUploadController } from '@/extension/controller/release/build-upload.controller'
import { CatalogController } from '@/extension/controller/catalog/catalog.controller'
import { CiSettingsController } from '@/extension/controller/ci/ci-settings.controller'
import { SpriteController } from '@/extension/controller/paint/sprite.controller'
import { PaintFilesController } from '@/extension/controller/paint/paint-files.controller'
import { SpriteExportController } from '@/extension/controller/paint/sprite-export.controller'
import { SpriteBatchController } from '@/extension/controller/paint/sprite-batch.controller'
import { SpriteCellsController } from '@/extension/controller/paint/sprite-cells.controller'
import { SpriteInfoController } from '@/extension/controller/paint/sprite-info.controller'
import { SpriteImportController } from '@/extension/controller/paint/sprite-import.controller'
import { CloneController } from '@/extension/controller/catalog/clone.controller'
import { ConnectController } from '@/extension/controller/release/connect.controller'
import { ForkController } from '@/extension/controller/catalog/fork.controller'
import { ImageController } from '@/extension/controller/catalog/image.controller'
import { LinkController } from '@/extension/controller/catalog/link.controller'
import { LocalCiController } from '@/extension/controller/local/local-ci.controller'
import { LocalEngineController } from '@/extension/controller/local/local-engine.controller'
import { NewGameController } from '@/extension/controller/catalog/new-game.controller'
import { ProjectController } from '@/extension/controller/app/project.controller'
import { RefreshController } from '@/extension/controller/app/refresh.controller'
import { ReleaseController } from '@/extension/controller/release/release.controller'
import { RepairController } from '@/extension/controller/local/repair.controller'
import { ResetController } from '@/extension/controller/local/reset.controller'
import { ServersController } from '@/extension/controller/local/servers.controller'
import { SignInController } from '@/extension/controller/host/sign-in.controller'
import type { HostController } from '@/extension/controller/host/host.controller'
import { SyncController } from '@/extension/controller/local/sync.controller'
import { UpstreamController } from '@/extension/controller/catalog/upstream.controller'
import { FolderOpenDialog } from '@/extension/ui/project/folder-open.dialog'
import { ForkDialog } from '@/extension/ui/catalog/fork.dialog'
import { GameAnswersDialog } from '@/extension/ui/catalog/game-answers.dialog'
import { ToolboxState } from '@/extension/workspace/shared/toolbox.state'
import type { ProjectRegistry } from '@/extension/workspace/project/project.registry'
import type { Services } from '@/extension/bootstrap/services'
import type { Views } from '@/extension/bootstrap/views.factory'
import type { Workspace } from '@/extension/bootstrap/workspace.factory'

/**
 * Creates one controller per user flow and wires each to the services, stores and views it uses.
 *
 * @param context - The extension context; its global state remembers the local engine offer, its workspace state the declined local CI offers.
 * @param services - The services from {@link "extension/bootstrap/container".createServices}.
 * @param workspace - The workspace state from {@link "extension/bootstrap/workspace.factory".createWorkspace}; its host controller is reused.
 * @param views - The views from {@link "extension/bootstrap/views.factory".createViews}, which the controllers refresh and show.
 * @returns The controllers.
 */
export function createControllers(context: vscode.ExtensionContext, services: Services, workspace: Workspace, views: Views): Controllers {
  const { projects, states, hostController, auth } = workspace
  const localEngine: LocalEngineController = new LocalEngineController({ local: services.localEngine, hosts: services.hosts, connection: services.connection, state: context.globalState, inside: () => services.devContainers.inside(), settings: services.settings })
  const refresh: RefreshController = new RefreshController({ platforms: services.platforms, projects, states, trees: [views.catalogTree, views.syncTree, views.projectTree, views.serversTree, views.healthTree], localEngine, dashboard: views.dashboard })
  const connect: ConnectController = new ConnectController(services.connect, projects, states, { memory: context.globalState, local: services.localEngine })
  const servers: ServersController = new ServersController({ servers: services.servers, local: services.localEngine, repair: services.repair, auth, localEngine, refresh, inside: () => services.devContainers.inside() })
  const repair: RepairController = new RepairController({ repair: services.repair, servers: services.servers, hosts: services.hosts, localEngine, purge: servers, refresh, inside: () => services.devContainers.inside(), settings: services.settings })
  localEngine.whenMissing((afterInstall: boolean) => { void repair.offer(afterInstall) })
  const reset: ResetController = new ResetController({
    servers: services.servers, repair: services.repair, local: services.localEngine, auth, localEngine, refresh,
    state: new ToolboxState(context, services.settings), extensionId: context.extension.id, inside: () => services.devContainers.inside()
  })
  return {
    refresh, connect, localEngine, host: hostController, ...folderControllers(services, { connect, projects, hostController }), link: new LinkController(), servers, repair, reset,
    sync: new SyncController({ sync: services.sync, hosts: services.hosts, tree: views.syncTree }),
    images: new ImageController(services.images, views.catalogTree),
    localCi: new LocalCiController({ localCi: services.localCi, memory: context.workspaceState, projects, states, tree: views.projectTree, settings: services.settings }),
    signIn: new SignInController(services.connection, auth, refresh),
    release: new ReleaseController(services.release, projects, states, services.localEngine), buildUpload: new BuildUploadController(services.buildUpload, services.release, projects),
    ciSettings: new CiSettingsController({ service: services.ciSettings, projects, panel: views.ciSettings, diagnostics: views.ciDiagnostics }),
    ...paintControllers(services, projects),
    project: new ProjectController({ projects, pipelines: services.pipelines, play: services.play, tasks: views.tasks, diagnostics: views.diagnostics, player: views.player, reports: views.reports, dashboard: views.dashboard }),
    catalog: new CatalogController({ catalog: services.catalog, pipelines: services.pipelines, projects, states, reports: views.reports, tree: views.catalogTree, local: services.localEngine })
  }
}

/** One controller per user flow, built by {@link "extension/bootstrap/controllers.factory".createControllers}; the command table maps the command ids to their methods. */
export interface Controllers extends PaintControllers {
  /** New Game… and Add WarpEngine to This Project. */
  readonly newGame: NewGameController
  /** Connect. */
  readonly connect: ConnectController
  /** Sign in, sign out and sign in again. */
  readonly signIn: SignInController
  /** Choosing the WarpEngine host. */
  readonly host: HostController
  /** The project panel actions: pipeline preview, Play, Build Like CI, Check Publish, metadata, platform docs. */
  readonly project: ProjectController
  /** Release…. */
  readonly release: ReleaseController
  /** Upload Build…. */
  readonly buildUpload: BuildUploadController
  /** Refresh of everything the toolbox shows. */
  readonly refresh: RefreshController
  /** Opening and copying links. */
  readonly link: LinkController
  /** The catalog view actions: fields, deletes, checklist, statistics, pipelines. */
  readonly catalog: CatalogController
  /** Finding and installing the local engine. */
  readonly localEngine: LocalEngineController
  /** Sync to… and the Sync view actions. */
  readonly sync: SyncController
  /** The image gallery actions of the catalog view. */
  readonly images: ImageController
  /** Set Up Local CI and its offer. */
  readonly localCi: LocalCiController
  /** Purge Local Engine…, and starting and stopping the dev containers. */
  readonly servers: ServersController
  /** Fix…, Start Docker and Start the Local Engine. */
  readonly repair: RepairController
  /** Reset…. */
  readonly reset: ResetController
  /** Clone… and Try Again…. */
  readonly clone: CloneController
  /** Fork…. */
  readonly fork: ForkController
  /** Pull from Upstream. */
  readonly upstream: UpstreamController
  /** CI Settings…. */
  readonly ciSettings: CiSettingsController
}

/** The controllers of WarpEngine Paint, part of {@link Controllers}. */
export interface PaintControllers {
  /** New Sprite…, Import Image… and the conversion of a true-color file. */
  readonly sprite: SpriteController
  /** Palette files, the reference image, GIF. */
  readonly paintFiles: PaintFilesController
  /** Export Sprite. */
  readonly spriteExport: SpriteExportController
  /** Export All Sprites, export on save, Canvas Size. */
  readonly spriteBatch: SpriteBatchController
  /** The color limits the editor shows. */
  readonly spriteCells: SpriteCellsController
  /** The Info panel: what it shows, and Change export…. */
  readonly spriteInfo: SpriteInfoController
  /** Import from File…. */
  readonly spriteImport: SpriteImportController
}

function paintControllers(services: Services, projects: ProjectRegistry): PaintControllers {
  const exporter: SpriteExportController = new SpriteExportController({ paint: services.paintExport, paintProject: services.paintProject, files: services.spriteFiles, projects })
  return {
    sprite: new SpriteController({ files: services.spriteFiles, paintProject: services.paintProject, projects }), paintFiles: new PaintFilesController(services.spriteFiles),
    spriteExport: exporter, spriteBatch: new SpriteBatchController({ exporter, paintProject: services.paintProject, files: services.spriteFiles, projects, preferences: services.paintPreferences }),
    spriteCells: new SpriteCellsController({ paintProject: services.paintProject, projects }),
    spriteInfo: new SpriteInfoController({ paint: services.paintExport, projects }),
    spriteImport: new SpriteImportController({ imports: services.paintImport, projects })
  }
}

interface FolderControllerWiring {
  readonly connect: ConnectController
  readonly projects: Workspace['projects']
  readonly hostController: Workspace['hostController']
}

function folderControllers(services: Services, wiring: FolderControllerWiring): Pick<Controllers, 'newGame' | 'clone' | 'fork' | 'upstream'> {
  const { connect, projects, hostController } = wiring
  const opener: FolderOpenDialog = new FolderOpenDialog(services.devContainers, services.settings)
  const clone: CloneController = new CloneController(services.clone, opener)
  const dialog: GameAnswersDialog = new GameAnswersDialog(services.platforms, services.catalog, services.scaffold)
  return {
    clone, upstream: new UpstreamController(services.upstream, projects),
    fork: new ForkController({ forks: services.fork, clone: services.clone, dialog: new ForkDialog(services.fork), retry: clone, connect, hosts: services.hosts, opener }),
    newGame: new NewGameController({ hosts: services.hosts, hostController, dialog, scaffold: services.scaffold, projects, connect, opener })
  }
}
