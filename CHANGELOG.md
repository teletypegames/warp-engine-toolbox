# Changelog

## Unreleased

- **Upload Build…**: publishes a build from this computer on the host, without a git repository or a pipeline. It asks
  for the built file, the version and, the first time, the application key the host gave for the software; the key
  stays in VS Code's secret storage.

## 2.27.0

- **Paint: packed pictures for the Plus/4** (`ted_dictionary`): the distinct cells of a hires or multicolor TED
  picture and one run-length packed table of cell indexes, color codes and luminances, as the C64's packed picture;
  exported and imported, with a host whose Plus/4 profile offers the presets.

## 2.26.0

- **Paint: layers moved by dragging**: in the Layers panel and the timeline a layer's head can be dragged onto
  another layer's; the layer takes that place (one undo step), a line shows where it lands. The Move up / Move down
  buttons stay.
- **Paint: renaming a layer works again**: a double click on the layer's name opens the name field even when the
  layer was not the current one (the first click redrew the panel and the double click was lost). Escape keeps the
  old name, a click inside the field no longer closes it.

## 2.25.0

- **New Game writes the tags**: a new game's `we.metadata.json` starts with an empty `tags` object and a TIC-80
  game's header with an empty `-- tags:` line, ready for the named tags the host declares (an engine before 11.6
  warns that a publish does not read `tags`).

## 2.24.0

- **Named tags in the metadata form**: with a host whose metadata schema declares named tags (WarpEngine 11.6, WECP
  api 11), the form has a *Tags* section with a select per tag, its values with the host's labels and *(not set)*.
  A choice is written to the `tags` object of `we.metadata.json`, *(not set)* removes the tag (and the object when it
  is left empty); tags the host does not declare are kept. Without a host, or with an older engine, there is no
  section. The host's warning on an undeclared tag shows on the metadata file with the other publish problems.
- **Vendor annotations in schemas**: the project file validator accepts `x-…` keywords (such as the tags'
  `x-labels`) instead of refusing the host's schema.

## 2.23.0

- **TIC-80 cart import** (`warpengine-paint import <cart.lua> --preset … --place SPRITES:<bank>:<tile> [--frames n]`):
  a sprite read back from a text cart's tiles, its cart and place stored in it, checked against the rows its export
  would write.

## 2.22.0

- **C64 bitmap sets** (export `bitmap_set`): frames over a shared base picture, written as the base and each frame's
  changed cells, with one color RAM value a cell through all frames. Needs a host whose C64 profile offers it.

## 2.21.0

Inside work only: Paint and the toolbox behave as in 2.20.0, the exports give the same bytes.

- **Paint in parts**: the model and the services of Paint are cut into `sprite`, `file`, `format`,
  `platform/<name>` (`commodore`, `tic80`, `dos`, `sheet`), `export`, `import` and `editor`, and ESLint keeps the
  direction of their imports; the webview's code has the folders `panels`, `timeline`, `tools` and `canvas`.
- **Platforms describe their codecs**: a platform folder lists its encoders and decoders in a `PaintPlatform`, and
  the export and the import choose from the list of platforms, in place of two hand-written tables. A new machine
  is a new folder and one more entry in the list.
- **SpriteExportService split**: `PaintProjectService` (`we.paint.json` and the sources), `Tic80CartService`,
  `SheetExportService` and `BlockExportService` (the C64, Plus/4 and DOS data).
- **The composition root per module**: the `Services` interface in `bootstrap/services`, the factories of each
  module in `bootstrap/container/`.
- **No import cycles**: the shared colors, the palette presets' type and the Dashboard's texts got files of their
  own.

## 2.20.0

- **C64 screen sets**: the `screens_multicolor` preset's `screen_set` export writes multicolor character screens,
  one a frame, that share a character set per band of character rows (`bands`: rows, first code, limit). Every
  character row has its own background, `$D022` and `$D023` (`rows`, set by a raster interrupt), every character
  one color of its own; the maps are in Paint's RLE. The export starts with a `<label>_info` block.
- **Stable and pinned codes**: `codes: "stable"` keeps every character on the code the committed export gave it,
  so a game that tests characters by code keeps working; `fixed` pins a cell's character to a code.
- **Color maps and raw maps**: `colors: "cell"` writes a color map per frame (a pattern in two colors stays one
  character), `map: "raw"` the codes and colors unpacked.
- **Import of screen sets**: *Import from File* and `warpengine-paint import` read a screen set (ACME or bin)
  back through its info block, with its settings stored as stable codes, so the export gives the same bytes.
- Needs warp_engine 11.2 for the preset.

## 2.19.0

- **WECP api 9 hosts**: the toolbox works with engines that speak WECP api 9 as with api 8 ones; tests cover
  the well-known discovery of both.
- **WarpEngine - Retro follows teletypegames.org's new retro mode**: the site's dark palette with green borders on
  the title bar, status bar and panels, green phosphor code and amber numbers, in place of the wiki's old CGA look.

## 2.18.0

- **Palette presets**: on an editable palette (TIC-80, DOS, the modern engines) Paint offers the profile's own
  palette and the 38 built-in palettes of LibreSprite (`palettes/source/libresprite`, GPL-2.0), those that fit
  the sprite's color limit. Picking one replaces the colors (undoable) and names it in the sprite's
  `warpengine.palette`, which the Info panel shows; a palette edited since shows as *Custom palette*.
- **A fixed palette cannot be replaced**: on the C64 and the Plus/4 the switch to another palette of the profile
  is gone; the hardware palette a sprite was made on stays.

## 2.17.0

- **The local engine can be switched off**: `warpengine.local.enabled` (on by default). Off, the Local Server and
  Sync views, the local engine's commands, the Dashboard's *This Machine* tab, its Health checks, *Set up local
  CI* and every offer to install or set it up disappear, and the toolbox no longer looks for it.
- **Appearance settings**: the status bar item's side and text, the version in the project view, the catalog's
  grouping (platform, status, category or none), the Dashboard's tab and time format, where Play opens (beside,
  as a tab, in a window), and in Paint the opening layout, the side panel's side, the swatch size, the grid,
  checkerboard, background, cell warning, guide and selection colors. A new *Views* group in the Settings holds
  the views' settings.
- **Settings go through a repository**: every setting is read through the `SettingsRepository` port and the
  settings services; only its VS Code adapter reads the configuration, and ESLint refuses
  `getConfiguration` anywhere else.

## 2.16.0

- **Settings in groups, and many more of them**: VS Code's Settings shows the toolbox's settings under *Host*,
  *Local engine*, *Release & pipeline*, *Projects*, *Paint* and *Play*. New: the time limits of the API, the
  local engine's discovery, Repair, the local CI, template downloads and Play's preview server; the pipeline's
  polling interval and limit, and the status bar item on or off; how many runs and releases the project view
  lists; whether the local engine and the local CI are offered; when the Dashboard opens by itself
  (`firstStart`, `always`, `never`). Paint gets the zoom a sprite opens at (with `fit`), the pixel grid's zoom,
  the onion skin's frames, opacity and tints, pixel-perfect on open and the tooltip delay. Every default is
  the old behaviour; see the README's *Settings*.

## 2.15.3

- **Imports from the root**: the toolbox's own code is imported as `@/…` (src) and `@test/…` (test), never by a
  relative path; ESLint refuses `./` and `../`. Nothing changes for users.

## 2.15.2

- **Paint has a still-picture layout**: a picture with one frame and no tags opens without the timeline, with
  its layers in a *Layers* panel on the right; an animation opens as before. The film button of the top bar
  switches between the two.
- **Paint's Export button is in sight**: a blue *Export* button at the right end of the top bar, on every
  platform (the title bar's icon was easy to miss).
- **Every control of Paint has a tooltip that says what it does**: the name, the key, and a sentence on what it
  does, in the editor's own box (on a greyed-out button too). The two zoom buttons, the frame numbers, the cels,
  the tag fields, the palette swatches and the Info panel's buttons got one too.
- **Paint's Info panel shows where a TIC-80 sprite goes in the cart**: the cart file, the place (`SPRITES:0:46`)
  and the `spr()` id, from the sprite's own properties. It used to say *No export yet* for every TIC-80 sprite,
  because a cart export keeps nothing in `we.paint.json`.

## 2.15.1

- **The Files tab takes the CI marker the project was found by**: a project whose marker is
  `.woodpecker/warp.yaml` no longer shows `.woodpecker.yaml` as missing.

## 2.15.0

- **The Dashboard's Files tab**, right after *Project*, checks the files a project should hold, in three groups:
  *Common* (the metadata file the platform reads, checked against its schema; `we.paint.json` and `assets_src/`,
  which go together: one without the other is an error, neither is grey; README, licence and changelog, recommended;
  `.gitignore` and the dev container, optional; the older `metadata.json` and `.warpengine/paint.json`, and unknown
  `we.*.json` files, as warnings), *CI* (the marker file, with the host's problems with it) and *Platform* (the files
  the host names for the platform, WarpEngine 9.10 and later: a toolchain's sources, `go.mod`, `project.godot`, …,
  following the marker's settings; an older host gives the version file only). A file that is not needed is listed
  in grey. The rules come from sources the check is given, so a new group is one more source.
- The bootstrap's `Controllers` interface lives next to its factory (`controllers.factory.ts`).

## 2.14.0

- **The Dashboard has tabs**: *Project* (health, pipeline, releases), *Paint*, *This Machine* (local containers,
  sync) and *Catalog*; it reopens on the tab you left.
- **The Paint tab** shows the project's graphics integrity: every `.aseprite` source with its preset, where its
  export settings are (`we.paint.json`, still in the sprite, or not set up), the generated files with their times and
  whether each is what Paint writes from the source now (the dry run of `warpengine-paint check`, nothing written),
  the `we.paint.json` entries without a source, and the latest source, export and `we.paint.json` changes.

## 2.13.1

- **The API reference has its navigation tree again**: a raw `<title>` in the README swallowed the rest of the
  TypeDoc page, the sidebar included.

## 2.13.0

- **Guides in any direction and color**: `{ "line": [x1, y1, x2, y2] }` draws a segment between two points, and every
  guide takes `"color": "#rrggbb"` — enough for a perspective grid of a point & click background in `we.paint.json`.
- **A sprite opens at 100%** in Paint, not 800%.

## 2.12.0

- **Sprite Size…** resizes the whole sprite — every layer and frame — by the nearest pixel, to a width and height or
  a percentage, on the platforms that allow any size.
- **Remove Background…** makes a figure drawn on a plain background transparent around it: the top-left pixel's
  color (within a tolerance) flooded away from the edges in every cel; the same color inside the figure stays.
  *Autocrop* then cuts the canvas to it.
- **The Info panel** shows the sprite's size and has *Canvas Size…*, *Sprite Size…* (where the platform allows) and
  *Remove Background…*; the three are in the editor title's menu too.
- **`warpengine-paint edit`** does the same from the command line: `--remove-background [--tolerance n]`, `--trim`,
  `--resize <W>x<H>|<n>%`, `--canvas <W>x<H>[:<anchor>]`, in that order, and writes the `.aseprite` back.
- **`"layers": "split"`** in a PNG sheet's `we.paint.json` entry exports one sheet per visible layer: the lowest at
  `path`, the others beside it as `<name>_<layer>.png`, laid out alike, the animation data once; *Change export…*
  asks it for a sprite with several layers.
- **Guides**: `guides` in `we.paint.json` lists lines and frames (`every`, `at`, `area`, optionally limited to a canvas
  size by `when`) the editor draws over the canvas, with a switch to hide them. The schema validator checks arrays
  (`items`).
- **The view switches are remembered**: `warpengine.paint.showGrid`, `showCheckerboard` and `showGuides`.

## 2.11.0

- **Paint's canvas has no checkerboard behind it**: the canvas and the area around it are plain, in the editor's
  background color. Two switches in the context bar: **Show grid** (the pixel grid from 400% and the tile grid),
  on when an editor opens, and **Show transparency checkerboard** (a checkerboard under the canvas, so the
  transparent pixels show), off.

## 2.10.0

- **`warpengine-paint new --png … --palette image`**: the PNG's own colors (at most 255) become the sprite's
  palette instead of the nearest colors of the profile's palette, for pictures already reduced to 256 colors.

## 2.9.0

- **The WarpEngine project files are validated**: every `we.<name>.json` at a project's root is checked against its
  schema — `we.metadata.json` (and the older `metadata.json`) against the host's metadata schema of the platform,
  `we.paint.json` against a schema shipped with the Toolbox. In the editor the JSON support validates and completes
  both; a `we.*.json` the Toolbox does not know gets a warning naming the known ones.
- **`warpengine-paint validate`** runs the same check on the command line, so CI fails on a bad file: one
  `<file>: <pointer>: <message>` line a problem, exit 1 on an error (a file that is not JSON included). Without a
  known platform the metadata schema is reported as skipped; `we.paint.json` is still checked.
- The schema URI of `we.metadata.json` is now `warpengine-schema://current/we.metadata.schema.json`.

## 2.8.1

- **Renamed, moved or deleted sources** keep `we.paint.json` right: renaming or moving an `.aseprite` (or a folder
  of them) in VS Code takes its export entry to the new path, deleting one removes it. `warpengine-paint check`
  names an entry whose source file is gone (`orphan entry: <key>`) and fails.
- **Errors of the Paint editor's actions** (Change export…, Export Palette, GIF, …) are shown like a command's, with
  the button that fixes them, instead of being lost.
- **Change export…** asks the form first, then the path with that form's extension, and refuses a path the export
  would not write; after a changed path it offers to delete the files the export left at the old target.
- **Binary targets keep their extension**: a binary export to `.kla`, `.koa`, `.prg`, `.raw`, `.chr`, `.spr` or
  `.64c` writes that file instead of `.bin`, so such a file can be imported and registered (a `.prg` whose load
  address the import skipped honestly differs at byte 0).
- **Import from File**: the shared colors of `we.paint.json` are the ones every export uses, so different given
  colors fail and name the stored ones; given colors must have every color the format needs, in the palette's
  range; a file outside the project folder is refused; an ACME `!bin` is read from the project folder (as ACME run
  by the Makefile reads it), else from the source's folder; a character set is laid out 16 characters a row and,
  when the last row is not full, the entry keeps `count`, which the export (and the Info panel) honour.
- **Shared colors follow the host's profile**: whether a platform has them, the key they are kept under (the
  profile's name, so a C16 on the `plus4` profile uses `plus4`) and their range come from the profile description.

## 2.8.0

- **`we.metadata.json`** (warp_engine 9.8): the project's software descriptor has a new name. Projects are found by
  either name, `we.metadata.json` first; the metadata form, the schema validation and the edit action take both, and
  New Game writes the file the host names.
- **`we.paint.json`**: the project's Paint file at the project root replaces `.warpengine/paint.json`. It keeps the
  shared colors under `colors` and every sprite's export settings (target path, file form, a sheet's columns, padding
  and extrude) under `exports`, by the source's path; the export settings are no longer kept in the `.aseprite`. The
  older file is still read while there is no `we.paint.json` (never written), and a sprite's next export moves its
  in-file `warpengine.export.*` settings out. `warpengine-paint check` checks a project not migrated yet as before.
- **`warpengine-paint migrate [folder]`** moves a whole project at once: `we.paint.json` from the old colors and every
  sprite's in-file export settings, the sprites written again without them; it leaves deleting
  `.warpengine/paint.json` to you. Running it again changes nothing.
- **Info panel** in the Paint editor's sidebar: the sprite's profile, preset, palette, color set and export settings,
  with *Change export…* (target path and form, saved into `we.paint.json`).
- **Import from File…** (`warpengine.sprite.importFile`, and `warpengine-paint import <file> --preset <key>`): an
  indexed `.aseprite` source from the graphics data a game already loads — ACME includes (`!byte`, `!word`, `!fill`,
  `!bin`, labels, symbols, simple expressions with ACME's `<`/`>` priority), `.bin` and `.prg` — read back with the
  inverse of the preset's export: C64 sprites, charsets, hires and Koala bitmaps, packed pictures, cell figures and
  character backgrounds, Plus/4 charsets and TED bitmaps. A trial export in memory compares with the original; only
  a byte-identical one is registered in `we.paint.json` as the sprite's export target, else the first differing line
  or byte is named. The original is never written.

## 2.7.0

- **Paint on the command line**: `warpengine-paint` (`warpengine-paint.cjs`, attached to the release and in
  `dist/cli/`) exports a project's sprites with their stored answers (`export`), checks that the committed exports
  are what Paint writes from the `.aseprite` sources (`check`, exit 1 when not), makes a sprite from a preset, a PNG
  or text pixel art (`new`) and lists the presets (`presets`). It runs the same export as the editor: the export's
  decisions moved into `PaintExportService`, which returns a question or a conflict instead of asking.

## 2.6.0

- **Packed C64 pictures and cell figures** (warp_engine 9.5.0), for games that draw cell by cell: a *Packed picture*
  (hires or multicolor, any size in whole cells) is written as a dictionary of its distinct cells and one run-length
  packed table of cell indexes, color pairs and color RAM values; a *Cell figure* as its cells with their own colors
  and see-through pixels (multicolor %00, hires a mask), empty cells as one byte. Both go into `gfx/<name>.asm`, `.c`
  or `.bin` like the other C64 exports.

## 2.5.0

- **Paint on the Plus/4 and DOS** (warp_engine 9.4.0): Plus/4 character sets and hires and multicolor bitmaps with
  their TED screen and attribute tables (the 128 TED colors, shared $FF15/$FF16/$FF17 under `plus4` in
  `.warpengine/paint.json`); DOS sprites and the 320×200 screen at 5:6 pixels, exported as linear 8-bit pixels with a
  768-byte `.pal`.
- **Sprite sheet padding and extrude**: `warpengine.export.padding` (transparent pixels around and between the
  frames) and `warpengine.export.extrude` (edge pixels repeated around every frame); the Aseprite JSON's `meta.size` is
  the sheet's real size.
- **C64 shared colors in the editor**: the palette marks the entries the project's sprites or cells share ($D021,
  $D022/$D023, $D025/$D026) with their registers, a multicolor sprite shows what its bit pairs mean, a sprite frame
  with too many own colors is framed in red while drawing (not only at the export), and a change of
  `.warpengine/paint.json` reaches the open sprites.
- **TIC-80 backgrounds check the cart**: a background's tiles (as many as it really takes) are checked against the
  other sprites', Paint asks before overwriting tiles drawn in TIC-80 or tiles and map cells changed since the last
  export, and tells when a moved background leaves its old cells on the map.

## 2.4.0

- **RGB mode in Paint**, as in LibreSprite and Aseprite: an RGBA or grayscale `.aseprite` is edited with its own colors,
  any number of them — a pixel is its color, the palette is a set of swatches (the file's own), the color picker sets any
  color — and saved back as it was. The 255-color limit and the read-only preview are gone. *Convert to indexed…* (palette
  tools) makes a new indexed file on the file's palette, the colors it uses or a profile palette. Exports: TIC-80 and C64
  take the nearest palette color for every pixel (as TIC-80 imports an image) and say how many pixels did; sprite sheets
  and PNGs of an RGB sprite are RGBA; GIFs use the colors it uses.

## 2.3.1

- **`.aseprite` and `.ase` files open in Paint** by default, no *Reopen Editor With…* needed; outside a WarpEngine
  project with Paint they open read-only, saying why.
- **Paint edits true-color files on their own colors**: an RGBA or grayscale `.aseprite` opens for drawing with a
  palette of the colors it uses (the file's own palette first), every pixel unchanged, and is saved back in its own
  depth; no conversion, no new file. Only a file of more than 255 colors opens read-only on the project's first palette,
  with *Convert to the project palette…* above it.

## 2.3.0

- **WarpEngine Paint**: a pixel-art editor for indexed `.aseprite` files in WarpEngine projects whose
  platform has a graphics profile (warp_engine 9.1.0+) — *New Image…* from the platform's graphics profile and *Import Image…* from a
  PNG or a sprite sheet; pencil, eraser, fill, eyedropper, line, rectangle, ellipse, curve,
  polygon, filled contour, selections and moving pixels, dither and shading inks, pixel-perfect,
  symmetry, tiled mode, snapping; layers, frames, linked cels, tags, onion skin, a preview that
  saves GIFs; palette editing, ramps and `.pal`/`.gpl`/`.hex` files (*Import Palette…*); a
  reference image; VS Code's undo, save, revert and hot exit. A true-color file is converted into
  a new indexed file next to it.
- **Export Sprite**: TIC-80 tiles into the text cart (only the sprite's own tiles, overlaps refused,
  a cart edited in TIC-80 noticed before it is overwritten) and C64 sprites, character sets, hires
  bitmaps and Koala pictures into a generated include file, with the shared colors in
  `.warpengine/paint.json`; cells over the color limit framed in red; Import Image… with dither and
  cell limits; a background layer.
- **A new Paint layout** after LibreSprite and Pixelorama: an icon tool bar on the left, a context bar with the
  current tool's settings, a layers × frames timeline with tag bars, a color panel and a status bar.
- **Paint on the modern engines** (warp_engine 9.2.0): sprite sheet + Aseprite JSON (Phaser, Electron, Ebitengine),
  Godot `.tres` or LÖVE Lua module; any size up to 2048×2048 (*Custom size…*, *Canvas Size…*); *Export All Sprites*
  and `warpengine.sprite.exportOnSave`.
- **Backgrounds as tiles and a map** (warp_engine 9.3.0): TIC-80 tiles + the cart's MAP, C64 character set + screen +
  color map; *New Sprite…* is now *New Image…*.

## 2.2.0

- **A saved host can be changed and removed**: in *WarpEngine: Set Host…* the pencil of a saved host changes its
  address and name, the bin removes it after a confirmation; the current host follows a change and is cleared when it
  goes. A local engine only found running on this machine has neither.
- **Local Server and Sync only with a local engine**: the two views show when a local engine is among the hosts (one
  running here, or a saved host on 127.0.0.1/localhost); with only a remote catalog they are hidden. *Install Local
  Engine* stays in the command palette and in the Health and Dashboard offers.

## 2.1.0

- **Delete from Catalog asks for the slug**: deleting a software and all its releases now runs only once you type
  its slug (its catalog `name`) into the box; another text or a dismissed box deletes nothing. *Delete Release…*
  keeps its simple confirmation.
- **Three more platform themes**: *WarpEngine - Go* (Go after dark: a deep Go-blue editor with Go blue, aqua and the
  gopher's yellow), *WarpEngine - Batocera* (near-black with warm amber) and *WarpEngine - RetroArch* (the deep blue
  of RetroArch's classic XMB menu); every platform has its theme now.
- **Play sends the project's category** to the host's preview page, so a Commodore tool or store starts with the
  keyboard and a game with the joystick, as in the catalog's player.

## 2.0.0

- **WarpEngine 6**: the toolbox speaks the Admin API v2 (`/api/admin/v2`): CI repositories (`/ci_repositories`, the
  *CI repositories* node of the Catalog view), software links (`/softwares/:id/links`, without the source
  repository), local providers (`/local_providers`) and local tasks (`/local_tasks/:id`). A host before WarpEngine 6
  has no Admin API v2: update it first.
- The asset kind `cartridge` is called `package` (WECP `api: 6`); an older host's `cartridge` still reads as
  `package` in the asset checklist, the release nodes and Play.
- The metadata form puts `directory_name` (the file name on a platform directory) where `shelf_name` was; a
  project's existing `shelf_name` is still shown.
- **Release keeps `package.json` in step**: a project whose `package.json` names a version (a bundled Phaser
  game, say) gets the new version there too, beside the metadata; WarpEngine 5.10.2's version step warns when the
  two disagree.

## 1.18.0

- **Marker completion from the host**: the keys of `.woodpecker.yaml` besides `platform` and `name`, and the values
  after them (`release: tag|push`, `app: cli|gui`, `build: make`, `media: prg|d64`…), come from the platform's
  description (`options`, WarpEngine 5.10); keys already written are not offered again. An older host still gets
  `release` and `build`.
- **New Game asks for the variant** of a platform that has them (Go: `cli` or `gui`, the default first) and writes
  `app: <variant>` into the marker; Connect and *Set up local CI* send it to the host's scaffold.
- **New Game writes a `LICENSE`** for MIT, with the year and the author; a template's own `LICENSE` is kept, and other
  licences stay in the metadata only.

## 1.17.1

- From a dev container window, *Admin page* and every other link to the computer's own engine opens on the
  computer again: VS Code no longer forwards it to the same port inside the container, where nothing listens.

## 1.17.0

- The color themes are named after WarpEngine: *WarpEngine - Dark, Light, Retro* and *WarpEngine - C64, Plus/4,
  TIC-80, LÖVE, Phaser, Ebitengine, Godot, DOS, Electron*. A *Teletype Games - …* theme chosen before has to be
  picked again in *Preferences: Color Theme*.
- **Clone…** and **Fork…** on a software of the Catalog view, and a *Forks* node under it, from the host's public
  catalog (WECP `api: 3`; an older host shows none of them). A fork gets a new name on a host you can connect to, an
  `upstream` remote, its parent in the metadata (`fork_of_*`), and Connect; **Pull from Upstream** merges the
  original's changes later.

## 1.16.0

- **Reset…** (command and Dashboard button): removes the local engine with every Docker part and `~/.warpengine`, the
  VS Code dev containers with their images and volumes, the toolbox with its settings, sign-ins and state — chosen
  parts or everything, after one confirmation.
- **A theme per platform**: *Teletype Games - C64, Plus/4, TIC-80, LÖVE, Phaser, Ebitengine, Godot, DOS, Electron*,
  each in its platform's own colors (the C64 and Plus/4 boot screens, TIC-80's Sweetie 16, the Godot editor, a DOS IDE…),
  contrast-checked like the others.

## 1.15.3

- **Teletype Games - Dark / Light / Retro**: color themes in the look of teletypegames.org (Retro: the wiki's DOS
  palette), generated from the site's tokens and contrast-checked; pick one in *Preferences: Color Theme*.
- A dev container that reaches the computer's Docker (the templates now mount its socket and add the Docker CLI)
  gets the whole *Local Server* view and *Fix…* there: the containers, start, restart, the log. Installing and removing
  the local engine still need a window on the computer; an older dev container without the socket says so.

## 1.15.2

- *Connect* on the local engine (also from *New Game*) runs **Set up local CI**: the same catalog entry, repository and
  CI, pushed over the engine's token URL. Its git server has no SSH, so the SSH remote Connect used to set could not push.
- In a dev container git reaches a remote on the computer's loopback (the local engine's git server) at
  `host.docker.internal`: *Release…*, *Set up local CI* and the remote state push and fetch from the container too.

## 1.15.1

- In a window reopened in a dev container the steps on the computer's Docker — *Install Local Engine*, *Purge*,
  *Start Docker*, *Start the Local Engine* — no longer run in the container (the installer found no Docker there):
  they offer **Reopen Folder Locally**, and so do *Fix…* and the *Local Server* line; the toolbar buttons are hidden there.

## 1.15.0

- **Fix…** on every "cannot be reached" (views, notifications, *Health*), also as **WarpEngine: Fix Host
  Connection…**: it finds why the host does not answer and offers the step — *Start Docker*, *Start*, *Restart*,
  *Reinstall* (the installer with `--yes`, the data stays), *Remove…*, *Use* the address the engine answers at,
  *Show Log*, *Set Host…*. The toolbox offers it by itself once per window when the local engine set as the host
  does not answer, and after an installer that left it silent.
- *Local Server*: a stopped engine or CI container has a start button; a Docker error comes with *Start Docker*.
- *Purge Local Engine…* removes the data folder also when the containers are gone already.
- *Health*: every red or yellow line has a step (Docker, a stopped CI, an unknown platform, a missing metadata file).
- A sign-in that was denied or expired offers to sign in again; *Run Pipeline* without a pipeline offers *Connect*
  or *Set up local CI*.
- In a dev container the toolbox was installed into after the window opened, it offers *Reload Window* (until then
  VS Code does not know the `warpengine` task type).
- *Local Server* in a window reopened in a dev container says that the containers are listed in a
  window on the computer, instead of a `spawn docker ENOENT` error.

## 1.14.0

- **Start a stopped dev container** from *Local Server*: a stopped one has a start button
  (`docker start`, as it was created); it runs until it is stopped.

## 1.13.0

- **Develop with only Docker**: a template's `devcontainer` gives a new project `.devcontainer/` on
  the platform's CI builder image (`{builderImage}`), and its tasks are merged into
  `.vscode/tasks.json`. The `warpengine` tasks of such a project run in the container — through
  the bundled Dev Containers CLI from a window on this computer (on the editor's own Node), as
  they are in a window reopened in the container; the containers a window started stop when it
  closes. New Game offers *Open in Container*.
- **Local Server lists the dev containers** of the projects; a running one has a stop button
  (for one left running when the editor crashed).
- **Add Dev Container** adds the template's dev container to a project you have, keeping its
  files, its metadata and its version.
- New task kinds: `"action": "play"` and `"action": "devImage"`, and `"host": true` (build in the
  container, run the target on this computer). *Build Like CI* builds in the dev container when
  the project has one.
- Play reaches its preview server from a remote window (`asExternalUri`), and inside a dev
  container `127.0.0.1` addresses (a local engine) go to `host.docker.internal`.

## 1.12.0

- **A clearer Dashboard**: Pipeline and Releases show their five newest rows with a count, and
  *More* opens all of them in a dialog. Local Server and Sync share a row half and half.
- Statuses are coloured pills, times read as *3 hours ago* (the exact time on hover), the
  newest release is marked *latest*, and the header shows platform, version, branch and host
  as chips. Signed out, the Catalog shrinks to a one-line strip.
- **Health names the project**: the group is titled *Project* and starts with *Name*, so the
  three groups are Host, Local engine and Project.

## 1.11.1

- **The Dashboard and Health show the host's part from the start**: opened before the project's
  state had loaded, they kept showing no runs and no releases until something changed.

## 1.11.0

- **The Dashboard opens by itself** at the first start after the install.
- **Every error message offers *Open Dashboard***, next to the button that fixes it.

## 1.10.0

- **Catalog keeps up by itself**: after Connect, Set up local CI or a release, the Catalog
  view redraws as soon as the project's software, pipeline or releases change on the host
  (the draft entry appears, a finished build's release shows) — no manual refresh.
- **A running build is followed wherever it was started**: when the toolbox sees the run of
  `HEAD` running (a push from a terminal, a run started on the host), it polls until it ends,
  not only after its own push.
- **The end of a build is announced**: when the run of the current commit ends, a notification
  says so — a failure with *Open the log*, a published release (`Rabbit 1.2.0 is published.`)
  with *Play* and *Copy link*. Watching the status bar is no longer needed after a release.
- **Release… asks one question less**: the stable bumps and the beta pre-releases are in one
  list, under a *Stable* and a *Beta* heading; the separate channel question is gone.
- **The status bar leads to what is missing**: on the local engine a project without a
  pipeline opens *Set up local CI*; on another host a software without a linked pipeline opens
  its admin page.
- **Release… on a project without a remote** offers the fix in place: *Connect*, or *Set up
  local CI* on the local engine, and goes on with the release once it is done.
- **Set Host… signs in** to the chosen host when there is no session for it yet.
- **Your own game first in the Catalog**: the current project's software stands right under the
  host, expanded and starred (*this project*), above the platform groups.
- **The Sync view is the last one** in the WarpEngine sidebar and starts collapsed.
- **Servers is called Local Server**: the view shows the containers of the local engine only.
- **Dashboard**: *Open Dashboard* (a button on the project panel, or the Command Palette) opens
  a tab with the sidebar in tables — health with its fixes, the latest runs (the one of `HEAD`
  marked), the releases with *Play*, the local containers, the sync partners and, last, the catalog
  as a table (title, name, platform, status, category) with *Open* on the entries whose project
  was opened in VS Code before — and the project's actions; it redraws when shown and when the state changes.
- **Catalog and Local Server start collapsed**: Local Server opens by itself while no local
  engine is installed (an *Install Local Engine* line in place of the welcome text), Catalog once,
  at its first load with content. A view you open or close stays as you left it.
- **Health view** (above Sync, collapsed at first, its groups too, each showing how many gaps it has): the host, the sign-in, the local engine and its CI, and the
  project's platform, metadata, catalog entry, pipeline and last run, each green, blue, yellow or
  red; a click on a gap runs the step that fixes it or opens its page.
- **Errors come with their fix**: *Sign in first*, *No host is set*, *No local engine*, *not a
  WarpEngine project* and a refused token show a button (*Sign in*, *Set Host…*, *Install Local
  Engine*, *Add WarpEngine to This Project*, *Sign In Again*) in the message and in the views.
- **No more stuck *Not authorized***: a sign-in no longer stores a token the host refuses; on the
  local engine it tries the token file, then the running container's token, and keeps the one
  the engine takes (a reinstalled engine left an old token file behind). The status bar shows
  the refused token and signs in again on a click.
- **Release…, when the host would refuse the metadata**, lists the problems in the Problems view
  and offers *Edit Metadata*.
- **A new game offers Connect** once its folder is open (on the local engine, the local CI offer).
- **Refresh** and **Run Pipeline** are in the Command Palette.

## 1.9.0

- **API reference**: every module, class, interface and public member of the source carries a
  TSDoc comment, and every release publishes the TypeDoc built from them on the wiki at
  https://wiki.teletypegames.org/typedoc/warp-engine-toolbox/latest/ — with a generated
  *Commands and Settings* page (every command, setting, view, task type and problem matcher
  from `package.json`) and the STRUCTURE guide. `npm run docs:check` keeps it at 100% in CI.

## 1.8.1

- **Set up local CI** is back in the project panel while the project has no pipeline on the
  local engine: the notification alone was easy to miss, and once it was gone nothing led there.

## 1.8.0

- **Servers**: a view of the WarpEngine containers on this machine (the engine, the git server,
  the CI and its agent) with their state and ports, a click opens the engine or the git server.
  **Purge Local Engine…** removes all of it: containers, the data folder, volumes, network and
  images.
- **The local CI offers itself**: when the local engine runs a git server and a CI and the open
  project has no pipeline there, a notification offers to set it up; the project panel has no
  *Set Up Local CI* row any more, the command is **Set up local CI** in the palette.
- **Delete from the catalog**: *Delete from Catalog…* on a software and *Delete Release…* on a
  release (soft delete on the host, with a confirmation).
- **Not authorized**: when the host refuses the stored token (e.g. the local engine was
  reinstalled with a new one), the panels show *Not authorized on this host* and one click signs
  in again (**Sign In Again**).
- **Admin page**: the project panel links the software's page in the host's admin web UI (when
  the host's `.well-known` does not say its admin is off).
- The local CI's containers are `warp-engine-local-gitea` and `warp-engine-local-woodpecker*`
  (warp-engine-local 1.4, WarpEngine 5.5.3).

## 1.7.0

- **The local CI is the installer's business**: the *Local CI* view and its Start / Stop /
  Remove are gone. The local engine's installer asks whether the git server and the CI run
  (`--ci on|off`); **Set Up Local CI** uses them and says so when they are off.
- **`wplocal`**: Set Up Local CI adds the `wplocal` remote to the repository open in VS Code
  (WarpEngine 5.5.1).
- **Release to**: *Release…* asks which git remote the tag goes to when there are several, the
  push token hidden in the list.
- The Sync texts name no catalog: another WarpEngine instance, e.g. `https://games.example.org`.

## 1.6.0

- **Set Up Local CI**: on a local engine (WarpEngine 5.4, warp-engine-local 1.2) one button gives
  the project a git server and a CI on this machine: the engine starts Gitea and Woodpecker and
  wires them (the steps show in the notification), puts the project in the local catalog when it
  is not there, connects it, and the toolbox adds the `warp` remote and pushes — the first build
  starts. In the project panel instead of *Connect* while the local engine is the host.
- **Release… on the local CI**: with the local engine as the host and a `warp` remote, the tag
  goes there, so the local Woodpecker builds and publishes it (and Sync sends it on).
- **The Local CI view**: the components of the local engine (git server, CI) with their state;
  *Start*, *Stop*, *Remove…* (with or without the data), *Open in Browser* for the git server
  (its generated password on the clipboard).

## 1.5.0

- **Sync to…**: pairs the local engine with another WarpEngine (5.3, `sync_pairings`) in one
  flow — pick the engine, sign in if needed, choose the channels (stable + beta by default) —
  and checks the connection; an engine on this machine is reached through
  `host.docker.internal`. Rolled back on the other side when the local engine refuses.
- **The Sync view**: the partners of the local engine with their channels, last sync and the
  newest pushes; *Push Now*, *Edit Channels…*, *Check Connection*, *Disconnect* (both sides).
- **Images**: a software's gallery in the catalog — *Add Image…* (PNG, JPEG, GIF, WebP), make one
  the default, move up and down, remove. Works on every host.

## 1.4.0

- **A local engine, found by itself**: on start and refresh the toolbox probes
  `/.well-known/warp-engine` on `127.0.0.1` (WarpEngine 5.2): a
  [WarpEngine Local](https://git.teletypegames.org/engines/warp-engine-local) there shows up as
  **Local** among the hosts, becomes the host when none is set, and the toolbox offers to connect.
- **Signing in with a token file**: a local engine signs in with its `local-token`, without a
  device code; the token is read from the container when the file is not there.
- **Install Local Engine**: runs the BBS-style installer in a terminal (Docker needed) and looks
  for the engine again when the terminal closes; with no host at all the toolbox offers it once.
- Settings: `warpengine.localPort`, `warpengine.localData`.

## 1.3.0

- **More placeholders**: `{title}`, `{author}`, `{description}` and `{catalogUrl}` (the connected
  host's address) beside `{name}`, in the files a `warp-template.json` lists under `fill`.
- **JSON fields set by path**: `json` in a `warp-template.json` sets fields of a JSON file
  (`"warpEngine.brand.name": "{title}"`), so a project keeps working values in its own repository
  and a new one gets them rewritten.
- **Demos can have a manifest too**: a demo repository's own `warp-template.json` takes `fill`,
  `json` and `keep` (files a demo copy otherwise leaves out, such as its `LICENSE`). This is how
  *New Game* on the `electron` platform (WarpEngine 4.3) starts a studio's own store client from
  the WarpEngine Client, pointing at the connected catalog.
- **Template-only files**: `templateOnly` in a template's `warp-template.json` lists the files a
  new project gets only without the demo, so a demo with a different layout is not mixed with
  the template's Hello World.
- **Release… writes the version where the platform keeps it**: a platform whose description names
  a version file (`version.file`, WarpEngine 4.3.1; `package.json` for `electron`) gets the new
  version there, so the tag matches what the CI reads.

## 1.2.0

- **Platform Documentation**: a book button on the platform in the project panel (and a
  command) opens the host's page about the platform — the `docs` link of the platform's
  `tooling` in `GET /build/platforms`. Hosts without one show no button.
- **Templates can name files after the game**: in a template's `warp-template.json`, `{name}` in a
  target path becomes the game's name (`"hello/hello.inc": "{name}.inc"`), and the files listed
  under `fill` get `{name}` replaced in their content too (`name = "{name}"` in a `Cargo.toml`).
- The interface in Hungarian too: VS Code's display language picks it.
- The code is rebuilt in layers (domain model, ports, services; infrastructure; VS Code
  adapters), described in STRUCTURE.md. Nothing changes in how the toolbox works.

## 1.1.0

Release channels (needs WarpEngine 4.0 on the host).

- **Release…** asks for the channel first: **stable** (finishing a running beta, or the next
  patch, minor, major) or **beta** (`1.3.0-beta.1`, then the next beta number).
- **This branch** in the project panel: the development build of the branch you are on, with
  its play link; a notification when a push has built it; **Copy Link** on every link.
- Releases show their channel; development builds stay out of the release list.

## 1.0.1

- **Release…** fetches the tags from the remote before writing the changelog: a tag the
  pipeline set on the forge (the first release after Connect) no longer goes unseen, so the
  changelog lists only the commits since the last release.

## 1.0.0

The first release. Needs a WarpEngine 3.9 or later host (`warpengine.url`).

- **New Game…** from the host's template and demo; **Add WarpEngine to This Project**.
- **Connect**: forge repository, CI, CI token and a draft catalog entry in one step, then push.
- **Metadata** checked against the host's schema for the platform, a form editor, and the
  host's publish check on save (TIC-80 Lua headers too).
- **Pipeline marker** completion and hover, and the full pipeline the host serves.
- **Tasks** from the Makefile with problem matchers, and **Build Like CI** in the builder image.
- **Play**: the local build in the host's web runtime, in a panel or a browser tab.
- **Pipeline status** of the current commit, **Release…** (version, changelog, tag, push).
- **Catalog** view: softwares, releases with an asset checklist, links, pipelines, downloads.
- **Sign In** through the host's tool sign-in; the Admin API registered as an MCP server.
