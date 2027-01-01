# Structure

The toolbox is a domain core with adapters around it, cut two ways: into **layers** (what kind of
code it is) and, inside every layer, into the same **modules** (what part of the toolbox it serves).
Dependencies point one way only along both cuts, and ESLint (`no-restricted-imports` per folder)
refuses an import that goes the wrong way.

```mermaid
flowchart LR
  subgraph extension["extension — VS Code adapters"]
    bootstrap --> command
    command --> controller
    controller --> ui
    view
    language
    workspace
    auth
  end
  subgraph domain["domain — no VS Code, no I/O"]
    service --> repository
    service --> model
    repository --> model
  end
  subgraph infrastructure["infrastructure — the ports implemented"]
    http
    git
    other["process · template · preview"]
    vscodeImpl["vscode"]
  end
  controller --> service
  view --> service
  language --> service
  workspace --> service
  bootstrap -. wires .-> infrastructure
  infrastructure -. implements .-> repository
```

## Modules

Every layer folder holds one folder per module, the same modules everywhere:
`src/domain/{model,repository,service}/<module>/`, `src/infrastructure/<technology>/<module>/`
(the technology folders `http`, `git`, `process`, `template`, `preview`, `vscode`, `zlib` stay),
`src/extension/{auth,controller,language,ui,view,workspace}/<module>/`. A layer folder has only the
module folders it needs. There are no barrel files (`index.ts`): imports name the file.

| Module | Serves | Holds (by layer) |
|---|---|---|
| `shared` | What every module builds on. | model: `message` (`DomainError`, `Remedy`, `msg`), `host-error`, `path`, `typed-confirmation`, `dev-container` (where a command runs), `setting-value` (checking a raw setting) and `toolbox-settings` (the choice settings' words); repository: `shell`, `settings` (the `warpengine.*` settings; its adapter `infrastructure/vscode/shared/settings.vscode-repository` is the only code that reads VS Code's configuration, which ESLint enforces); services `settings` (behaviour: time limits, the local engine on or off, offers, polling, docker) and `appearance-settings` (the status bar item, the project and catalog views, the Dashboard, Play); infrastructure: the HTTP client base (`warp-engine.http-client`, `warp-engine.error`, `loopback`), `process.runner`, the shell; extension: `ui/shared` (dialogs, l10n, `remedy.dialog`), `controller/shared/refresher.ts` (what a flow calls to refresh everything), `view/shared` (`webview.html`, `tree.node`, `tree.provider`), `workspace/shared/toolbox.state`. |
| `host` | The WarpEngine host and its API. | model: hosts, sign-in, platforms (`platform`, `platform-description`, `lua-header`), the local engine, and the data the host API speaks (`catalog`: softwares and releases, `fork`, `version`, `metadata` values, `named-tag` (the host's named tags and the metadata's `tags`), `asset-kind`, `image`, `pipeline`, `publish-check`, `sync`, `local-ci`); repository: discovery, sign-in, session, token, hosts, platform cache, local engine, `warp-engine.gateway` and every API port it hands out (build, catalog, public catalog, image, pipeline, publish, sync, local provider), application-key; services host, host-info, connection, sign-in, platform, local-engine; infrastructure: every HTTP repository and the HTTP gateway, the VS Code settings, secrets, memento, authentication and local-engine repositories; extension: the auth provider, controllers host and sign-in, `host.watcher`, `late-install.hint`, the platform formatter. |
| `schema` | The WarpEngine project files (`we.<name>.json`) and their schemas. | model: `json-schema` (the supported JSON Schema subset, `SchemaProblem`, JSON pointers), `json-schema-validator` (a dependency-free validator of exactly that subset; an unknown keyword fails), `we-file` (the registry: each file's name, older names and schema source, `host-metadata` or `bundled`; the schema URIs and the `contributes.jsonValidation` entries `package.json` must hold) and the bundled schemas next to it (`we.paint.schema.json`). The service, the editor parts and the CLI command are in `project` and `cli`. |
| `project` | A game project in the workspace. | model: project, metadata document, marker, makefile, tasks document, New Game (`project-plan`, `project-files`, `placeholders`, `game-answers`), git (`git-remote`, `git-failure`, `commit`); repository: dev container, file system, source control, template; services project, scaffold, dev-container, make, `we-file-validation` (a project's `we.*.json` against their schemas); infrastructure: git, the dev container CLI, the template archive, the workspace file system; extension: the whole `language/` (with `we-file-schema.provider`, every registered file's schema as a `warpengine-schema:` document), the metadata editor, `we-file.diagnostics` (an unknown `we.*.json`), `project.registry`, `known-projects.store`, `git.watcher`, the folder-open dialog. |
| `release` | Releasing a project and following its pipeline. | model: changelog, asset checklist, remote state; services release, connect, publish-check, pipeline, remote-state, build-upload (a local build published with an application key); extension: controllers release, connect and build-upload, the pipeline status bar, the publish diagnostics, the report view, `remote-state.store`. |
| `catalog` | The softwares on the host, and what starts from one. | model: fork name, `catalog-groups` (the catalog view's grouping); services catalog, clone, fork, upstream, image; extension: controllers catalog, clone, fork, upstream, image, link, new-game; the Catalog tree view, the fork and release nodes, the fork and game-answers dialogs. |
| `local` | The local engine's machine: containers, local CI, sync, repair. | model: server, repair; repository: container runtime; services local-ci, server, sync, repair; infrastructure: the Docker container runtime; extension: controllers local-engine, local-ci, servers, sync, reset, repair; the Servers and Sync tree views, the host-machine dialog. |
| `play` | Playing a release in the editor. | repository: preview; service play; infrastructure: the preview server; extension: the Play panel. |
| `paint` | WarpEngine Paint, the sprite editor. | Cut into parts inside every layer that holds much of it: see [Paint](#paint). The platform's profile itself is host data: `domain/model/host/graphics-description`. Outside the parts: repository `compression` and its adapter `infrastructure/zlib/paint` (`node:zlib`); extension: `workspace/paint/paint.watcher` (the `warpengine.paint.available` context key) and `workspace/paint/paint-sources.watcher` (a renamed, moved or deleted source's `we.paint.json` entries follow it), `view/paint` (the `warpengine.spriteEditor` custom editor, style `media/webview/paint.css`), the controllers `sprite` (*New Image…*, *Convert to indexed…*), `sprite-export` (asks the questions, `ui/paint/export.dialogs`, and reports, `ui/paint/export.report`), `sprite-batch` (Export All, export on save, Canvas Size), `sprite-cells`, `sprite-info`, `sprite-import` and `paint-files` (palette files, the reference image, GIF). |
| `ci` | The CI settings form (the Woodpecker marker options). | model: `ci-field` (a marker key as a form field, its kinds and checks, the host's problems), `ci-form` (the sections and values), `marker-text` (writing values into the marker, comments and order kept); service `ci-settings` (reads the marker, builds the form from the host's platform description, saves, asks the host through `BuildRepository.markerProblems`); extension: controller `ci-settings`, the CI settings panel and page (`media/webview/ci-settings.{js,css}`), the marker diagnostics. |
| `files` | The Files check: the files a project should hold. | model: `file-rule` (a rule: path, need — required, recommended, optional, paired, obsolete —, group, the marker values that ask for it; `FileRuleSource`, what gives a group of rules), the sources `common-file-rules` (metadata, `we.paint.json` ⇔ `assets_src/`, the older files, README/LICENSE/CHANGELOG, `.gitignore`, the dev container), `ci-file-rules` (the marker) and `platform-file-rules` (the host's `files` of the platform, or the version file of an older host), `file-check` (a row's state, the report, the worst state); service `file-check` (what the project has of every rule, the `we.*.json` files through `we-file-validation`, the host's `markerProblems`); extension: the Dashboard's Files tab (`view/app/dashboard-files.renderer`). A new group of rules is one more `FileRuleSource` in the list the container gives the service. |

Above the modules sits the **app**, which wires them together: `extension/bootstrap/`,
`extension/command/`, and the `app` folders that gather from several modules — `domain/model/app`
and `domain/service/app` (Health), `extension/controller/app` (`refresh.controller`,
`project.controller`), `extension/view/app` (the Dashboard with its Files tab `dashboard-files.renderer` and its Paint tab `dashboard-paint.renderer`, the Health and Project tree views,
`view.opener`). No module imports the app; a flow that refreshes everything gets a
`Refresher` (`controller/shared/refresher.ts`), which `RefreshController` implements.

```mermaid
flowchart BT
  host --> shared
  schema --> shared
  project --> host
  project --> schema
  release --> project
  catalog --> release
  catalog --> play
  local --> release
  play --> project
  paint --> project
  ci --> project
  files --> project
  app["app (bootstrap, command, app/)"] --> catalog
  app --> local
```

An arrow means "may import"; it carries over (`release` may import `project`, `host` and `shared`).
Spelled out:

| Module | May import |
|---|---|
| `shared` | — |
| `host` | `shared` |
| `schema` | `shared` |
| `project` | `shared`, `host`, `schema` |
| `release` | `shared`, `host`, `schema`, `project` |
| `catalog` | `shared`, `host`, `schema`, `project`, `release`, `play` |
| `local` | `shared`, `host`, `schema`, `project`, `release` |
| `play` | `shared`, `host`, `schema`, `project` |
| `paint`, `ci`, `files` | `shared`, `host`, `schema`, `project` |
| app | every module |

No module imports `paint`, `ci` or `files`.

## Paint

Paint is the largest module, so its model and its services are cut once more into **parts**, folders under
`domain/model/paint/` and `domain/service/paint/`. They are cut along the import graph, and the imports go one way:

| Part | Holds | May import |
|---|---|---|
| `sprite` | The sprite as plain data: `sprite` (color mode, layers, frames, cels), `pixel-image`, `pixel-value`, `palette`, `composite` (a frame in RGBA), `color-conversion` (RGB to a palette, ΔE in Lab), `cell-check` (the colors per cell), `dithering`, the edits (`sprite-edit`, `sprite-edits`), `animation` (play orders, tags), `new-sprite`, `pixel-text` (text pixel art), `image-palette`. | — |
| `file` | The file codecs: `aseprite-*` (header, chunks, user data, reader, writer, assembly), `png-*`, `gif-writer` and `lzw`, `byte-reader`, `byte-writer`, `crc32`, `compression`, `palette-formats`, `sprite-sheet` (slicing a sheet for Import Image). | `sprite` |
| `format` | What an export is told: `export-spec` (the profile's parameters and the bit packer), `export-wrapper` (ACME, C), `tilemap`, `paint-settings` and `paint-export-entry` (`we.paint.json`), `paint-guide`, `shared-colors`, and `paint-codec`: the contract of a platform (`PaintCodec`, `PaintPlatform`, `BlocksJob`, `DecodeJob`, `ScreenOptions`, the codec key of an export). | `sprite` |
| `platform/<name>` | One folder per platform. `commodore`: the C64 encoders and decoders (`c64-encoder`, `c64-decoder`, `c64-cells`, the screen set: `c64-screen-set`, `c64-screen-codes`, `c64-screens` and their decoders, the bitmap set: `c64-bitmap-set-setup`, `c64-bitmap-set-cells`, `c64-bitmap-set`) and the Plus/4's TED (`plus4-encoder`, `plus4-decoder`); `tic80`: the cart, its map and backgrounds; `dos`: `vga-encoder`; `sheet`: the sprite sheets and the engines' animation data. A platform whose exports are blocks of bytes describes its codecs in a `<name>.platform` file. A platform never imports another. | `sprite`, `format` |
| `export` | The export across platforms: `paint-platforms` (the list of platform descriptions and the choice of an export's codec), `export-blocks` (the blocks and the file), `graphics-decoder` (the import's choice of decoder), `paint-export` (the outcome types), `paint-integrity`. | `sprite`, `file`, `format`, `platform` |
| `import` | Reading a game's data back: `acme-source`, `acme-expression`, `import-source`, `paint-import`. | `sprite`, `file`, `format`, `platform`, `export` |
| `editor` | What the editor does with a sprite: `pixel-tools`, `shape-tools`, `ink`, `selection`, `transform`, `sprite-ops`, `sprite-reshape`, `sprite-structure`, `palette-edits`, `palette-preset` (with its generated data), `sprite-message` (the webview ↔ host messages), `sprite-info`, `paint-access`. | every part but `import` |

The services follow the same parts. `file`: `sprite-file` (open, save, convert, PNG). `format`: `paint-project`
(`we.paint.json` and the sources). `platform/tic80`: `tic80-cart` (the project's carts) and `tic80-export`.
`platform/sheet`: `sheet-export` (PNG, sprite sheets and their animation data). `export`: `block-export` (one file, or several when blocks name their own; the
C64, Plus/4 and DOS data), `paint-export` (one sprite's export with its stored answers), `paint-batch` and
`paint-integrity`. `import`: `paint-import` and `paint-migration`. `editor`: `paint-preferences` and
`paint-edit`. In the service layer ESLint checks the direction between the service parts; a service uses the
models it needs.

**A new platform** is a folder under `platform/` with its codecs in `<name>.platform.model.ts`, and one more entry
in `export/paint-platforms`; the export and the import pick it up from there. ESLint lists the platform folders
(`PAINT_PLATFORMS` in `eslint.config.mjs`).

The webview's code (`src/webview/paint/`) has folders of its own: `panels/` (tools bar, context bar, colors,
palette, preview, info, layers, status bar), `timeline/` (the timeline, its bar and grid, tags, the animation
settings), `tools/` (the tool engine, the stroke, shape and select tools, the selection and float actions),
`canvas/` (the canvas and its overlay), and at the top `main.ts`, `editor.state`, `dom`, `actions.view` and
`tooltip`. Its icons are `media/webview/icons/*.svg`, drawn through `media/webview/paint-icons.css` masks.

## Layers

### `src/domain/` — what the toolbox knows and decides

Nothing in the domain imports `vscode`, `node:*`, `fetch`, `infrastructure/` or
`extension/`. It is unit tested with plain `node --test`.

| Sub-layer | Holds | May import |
|---|---|---|
| `model/` | Entities and value objects: classes with behaviour (`Version`, `Marker`, `LuaHeader`, `Metadata`, `Platform`, `Project`, `ProjectPlan`, `AssetChecklist`, `Changelog`, `Makefile`) and the plain data the host sends (`Software`, `Release`, `PipelineRun`, …). The rules on plain data live in a class of static methods named for it in the plural (`Releases`, `PipelineRuns`, `RemoteStates`, `PublishChecks`, `Servers`, `HealthChecks`), not in loose functions; `msg()`, the `Message` factory, is the one exception. | `model/` |
| `repository/` | Ports: interfaces only, for everything outside the process — the host API, git, the project's files, the template archives, the shell, the stored sessions, the settings, the preview server. | `model/` |
| `service/` | One class per business capability, on models and ports: `ReleaseService`, `ConnectService`, `ScaffoldService`, `RemoteStateService`, `PlayService`, `SyncService` (pairing two engines), `ImageService`, `ServerService` (the local containers and their purge), `HostInfoService`, `HealthService` (the facts of the Health checks), `DevContainerService` (where a project's commands run and running them in its dev container), `RepairService` (why the host does not answer: Docker, the local containers, the address), … Every decision lives here: what is missing for a release, which versions to offer, what the host would refuse. A service never asks the user anything. | `model/`, `repository/` |

A domain failure is a `DomainError` carrying a `Message` (an English text with `{0}`
placeholders and its arguments) and, when one step fixes it, a `Remedy` (`signIn`,
`selectHost`, `installLocalEngine`, `connect`, `setupLocalCi`, `repairHost`, `startDocker`, …); the extension translates
the message and turns the remedy into a button. The Health checks carry remedies the same way.

### `src/infrastructure/` — the ports implemented

| Folder | Implements |
|---|---|
| `http/` | `WarpEngineHttpClient` (fetch, errors, the admin envelope) and the HTTP repositories on it: build, catalog, pipeline (CI repositories and their runs), local provider, sign-in; `WarpEngineHttpGateway` hands them out for the current host and token; `Loopback` turns `127.0.0.1` into `host.docker.internal` inside a dev container, for every fetch. |
| `git/` | `SourceControl` with the `git` CLI. |
| `process/` | Running a command (`execFile`) and a shell line; `ContainerRuntime` with the `docker` CLI (the Servers view, the purge); `CliDevContainerRepository`: the dev containers through the bundled `@devcontainers/cli`, run on the editor's Electron as Node. |
| `template/` | `TemplateRepository`: a repository's archive downloaded and unpacked. |
| `preview/` | `PreviewServer`: the loopback HTTP server Play uses. |
| `zlib/` | `ZlibCompressionRepository`: `node:zlib` for the image data of the Paint codecs. |
| `node/` | The ports on plain Node for the command line: `NodeFileSystemRepository` (`node:fs`), and `OverlayFileSystemRepository`, which keeps the writes of a dry run in memory and compares them with the files. |
| `vscode/` | The ports whose natural home is VS Code: the settings (hosts), the secret storage (sessions), the memento (platform cache), the workspace file system, the authentication session (token). The only infrastructure folder that may import `vscode`. |

Infrastructure imports `domain/model` and `domain/repository`, never `domain/service` or
`extension/`.

### `src/cli/` — the command line

`cli/paint/` is `warpengine-paint` (built into `dist/cli/warpengine-paint.cjs`): `main.ts` is its composition root
(the project's platform, the profile from the host or a file, the same domain services on `node:fs`), `cli-args` reads
the command line, `paint.cli` runs the commands and reports, `validate.cli` reports `validate` (the project's `we.*.json`
against their schemas). It may import the domain and the infrastructure, never
`vscode` or `extension/`.

### `src/extension/` — VS Code adapters

| Folder | Holds |
|---|---|
| `bootstrap/` | `main.ts` (`activate`/`deactivate`, the registrations), `container.ts` (the composition root of the services) with the factories of each module in `container/` (`settings`, `infrastructure`, `remote`, `project`, `catalog`, `local`, `paint`): the only files that create infrastructure objects; `services.ts` (the `Services` the factories fill), `workspace.factory.ts`, `views.factory.ts` and `controllers.factory.ts` (the extension objects, in that order; the last one also declares `Controllers`, the command table's map), `events.wiring.ts` (which store event redraws which view or starts which controller flow), `disposer.ts` and `toolbox.api.ts` (what `activate` returns to the tests). |
| `command/` | `command.table.ts`: command id → controller method; `command.registry.ts` registers the rows with one error handler. |
| `controller/` | One class per user flow, thin: asks the user, calls services, reports. No decisions of its own — when a controller grows an `if` about the business, it moves into a service. |
| `ui/` | Small helpers the controllers share: quick picks with values, progress, notifications with actions (every error one also offers *Open Dashboard*), the translation of a `Message`, `remedy.dialog.ts` (a `Remedy` as a button and the command it runs); and the multi-step questions a flow asks (`game-answers.dialog.ts`: the New Game answers). |
| `auth/` | The VS Code authentication provider on `SignInService`. |
| `workspace/` | Living state of the window: `ProjectRegistry` (the projects of the workspace folders, the current one), `RemoteStateStore` (polling and events), `KnownProjectsStore` (the folders of the projects ever opened), `GitWatcher`. |
| `view/` | What is drawn: the tree views and their nodes (and `ViewOpener`, which expands the collapsed ones when due), the status bar, the Dashboard (`dashboard.collector.ts` gathers, `dashboard.renderer.ts` writes the HTML with the tabs' renderers, `dashboard.text.ts` holds the texts they share, `dashboard.panel.ts` holds the tab), the Play panel, the metadata form, the diagnostics, the report documents, the platform description. |
| `language/` | Editor features: marker completion, hover and lens, the JSON schemas of the `we.*.json` files, the Makefile task provider, the MCP server definition. |

The extension may import every domain sub-layer. It does not import `infrastructure/`,
except `bootstrap/container.ts` and `bootstrap/container/`.

### `src/webview/` — code that runs inside a webview

TypeScript for a webview, bundled by esbuild for the browser (`scripts/build.mjs`: `platform: 'browser'`,
`format: 'iife'`) into `dist/webview/<module>.js`, one folder per module (`webview/paint/main.ts` →
`dist/webview/paint.js`). It shares the domain model with the extension host — the same sprite, edits and messages
run on both sides — and may import only `domain/model/` (of its own module and `shared`): no `vscode`, no `node:*`,
no repository, service, infrastructure or extension. The older webviews (Dashboard, metadata form, CI settings, Play)
are hand-written scripts in `media/webview/`; their styles stay there too.

## Naming

- Files: `<subject>.<role>.ts`, kebab-case subject. The role is the layer or the kind:
  `version.model.ts`, `catalog.repository.ts` (port), `catalog.http-repository.ts`
  (an implementation: `<subject>.<technology>-repository.ts`), `release.service.ts`,
  `release.controller.ts`, `project.tree-view.ts`, `pipeline.status-bar.ts`,
  `marker.completion-provider.ts`.
- Classes carry their role as a suffix: `ReleaseService`, `ReleaseController`,
  `CatalogRepository` (interface), `HttpCatalogRepository`, `ProjectTreeView`. An
  implementation is named `<Technology><Port>`: `HttpDiscoveryRepository`,
  `VsCodeLocalEngineRepository`, `DockerContainerRuntime`.
- Tests mirror the source: `test/unit/domain/model/host/version.model.test.ts`.
- Imports of the toolbox's own code go from the root, never relative: `@/` is `src/`, `@test/`
  is `test/` (`tsconfig.json` `paths`, which esbuild, TypeScript and TypeDoc all read):
  `import { HostUrl } from '@/domain/model/host/host.model'`. ESLint refuses `./` and `../`.
- Webview assets are real files in `media/webview/` (`metadata-form.js`,
  `metadata-form.css`, `ci-settings.js`, `ci-settings.css`, `play-toolbar.js`, `play.css`), never strings in TypeScript.

## Size

ESLint keeps the code small: at most 25 lines per function, 200 lines per file,
complexity 8, 4 parameters (more travel as one input object).

## A request, end to end: Release…

1. `command/command.table.ts` maps `warpengine.release` to `ReleaseController.run()`
   (`controller/release/release.controller.ts`).
2. `ReleaseController` takes the current project from `ProjectRegistry` and asks
   `ReleaseService.readiness()`: a repository with a remote, a clean working copy, a
   version the toolbox can write. It shows what is missing, or offers to commit first.
   A project without a remote gets the remedy `LocalEngineService.setupRemedy()` names
   (*Connect*, or *Set up local CI* on the local engine).
3. It offers the stable and the beta `ReleaseService.candidates()` (from the `Version`
   model) in one list; `ReleaseService.verify()` asks the host through `BuildRepository.check()`.
4. `ReleaseService.release()` writes the version with `Metadata` through `ProjectFiles`,
   builds the `Changelog` from the `SourceControl` commits, commits, tags and pushes.
5. The controller reports; `RemoteStateStore.watch()` starts polling the pipeline, and the
   tree views, the status bar and the Dashboard redraw from its events. When the run of
   `HEAD` ends, `RemoteStates.runOutcome()` decides what the notification says.

## Adding things

- **A command**: a controller method (or a new `<module>/<flow>.controller.ts`), a row in
  `command.table.ts`, the contribution in `package.json` with `%key%` titles, the texts
  in `package.nls*.json`.
- **A host endpoint**: the method on the port in `domain/repository/host/`, its HTTP
  implementation in `infrastructure/http/host/`, then use it from a service.
- **A tree node**: in the matching `view/<module>/*.tree-view.ts`; it reads services or the
  stores, never the HTTP client.
- **A fix for a failure**: a `Remedy` value in `model/shared/message.model.ts`, its command and label in
  `ui/shared/remedy.dialog.ts`; then throw `new DomainError(msg(…), 'theRemedy')`, or set it on a
  Health check.
- **A WarpEngine project file** (`we.<name>.json`): a row in `WeFiles.ALL` (`domain/model/schema/we-file.model.ts`);
  for a `bundled` schema, its `we.<name>.schema.json` next to the registry, imported there, using only the keywords
  of `JsonSchemas.KEYWORDS`. Then copy `WeFiles.jsonValidation()` into `contributes.jsonValidation` of `package.json`
  (a unit test fails until they match). The editor serves the schema, `warpengine-paint validate` checks it, and the
  file is no longer reported as unknown.
- **A Paint platform or export**: a codec in the platform's `domain/model/paint/platform/<name>/<name>.platform.model.ts`
  (a new platform: the folder, its entry in `export/paint-platforms` and in `PAINT_PLATFORMS` of `eslint.config.mjs`);
  see [Paint](#paint).
- **A Dashboard part**: the data in `DashboardCollector`, a card in `DashboardRenderer`
  (escape every text, buttons as `data-command`), its style in `media/webview/dashboard.css`.

## Themes

`themes/teletype-games-{dark,light,retro}.json` are generated, not edited: `npm run themes`
(`scripts/themes.mjs`) builds them from `themes/source/tokens.css` (a copy of the site's
`services/teletypegames/apps/frontend/src/styles/tokens.css`; Retro takes its `[data-retro='1']`
block, the site's retro mode, plus green borders and phosphor code colors), and one theme per platform from
`themes/source/platforms.json` (the same roles, the five code colors and any VS Code color set
directly, each with the source of its palette). After a brand color changes, copy the source
over and run it. `npm run themes:check` runs with the unit tests and fails when a theme is out of
date, missing from `contributes.themes`, or a text color — of the roles or of the final colors of
the editor, title bar, status bar, activity bar, active tab and remote indicator — is below its
contrast minimum.

## Palette presets

`src/domain/model/paint/editor/palette-preset.data.ts` is generated, not edited: `npm run palettes`
(`scripts/palettes.mjs`) builds it from the GIMP palettes of `palettes/source/libresprite/` (LibreSprite's
`data/palettes`, with its source and authors in the folder's README) and the labels in the script.
`npm run palettes:check` runs with the unit tests and fails when it is out of date.

## i18n

- English is the base language, Hungarian the first translation.
- `package.json` texts are `%key%` references to `package.nls.json` and
  `package.nls.hu.json`.
- Runtime texts go through `vscode.l10n.t` with the bundles `l10n/bundle.l10n.json`
  (English) and `l10n/bundle.l10n.hu.json`; the key is the English text with `{0}`
  placeholders.
- The domain never translates: a `DomainError` carries a `Message`, and
  `extension/ui` turns it into text with the same bundles.
- Webviews get their texts from the extension when they are created.
- What the toolbox writes into a project (README, the marker comment, the changelog,
  commit messages) stays English: it belongs to the project, not to the editor.
- `npm run l10n:check` fails when a translated text has no Hungarian translation; it runs
  with the unit tests.
