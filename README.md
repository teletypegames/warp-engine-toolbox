# WarpEngine Toolbox

Make a game from nothing to a released, playable [WarpEngine](https://git.teletypegames.org/engines/warp_engine)
catalog entry without leaving VS Code.

WarpEngine is the engine behind a game catalog: a repository holds one line
(`platform: c64`), the host generates its pipeline, the build is published into the
catalog and goes out to the web, the desktop client and the store feeds. The toolbox is
the developer's side of it.

**It needs a WarpEngine host.** The toolbox works against a site that runs WarpEngine 3.9 or
later (for example [teletypegames.org](https://teletypegames.org)); it ships no host of its own,
so set `warpengine.url` first. Without one, there is nothing for it to do.

![The toolbox with the C64 demo open: the WarpEngine panel and the metadata form built from the host's schema](https://wiki.teletypegames.org/wiki-assets/development/warpengine-toolbox-metadata.png)

## What it does

| | |
|---|---|
| **New Game…** | Pick a platform, name the game, and get a project from the host's template (and demo): Makefile, tasks, pipeline marker (with `app:` for the variant you pick, such as Go's `cli` or `gui`), metadata, README, `LICENSE` (for MIT), a git repository. |
| **Add WarpEngine to This Project** | The marker, the metadata and the template's files for a project you already have; your own files are kept. |
| **Dev container** | A template with a dev container gives the project `.devcontainer/` on the platform's CI builder image: with Docker alone on the computer, the project builds with the same toolchain as the pipeline (see [Develop with only Docker](#develop-with-only-docker)). **Add Dev Container** adds it to a project you have. |
| **Connect** | One step on the host: repository on the host's git server, CI for it, a CI token in its secret and a draft catalog entry. The working copy gets the remote and is pushed: the first build starts. |
| **Metadata** | `we.metadata.json` is validated against the host's schema for the platform (or edited in a form, with a *Tags* section for the named tags the host declares), `we.paint.json` against the Toolbox's own ([Validating the project files](#validating-the-project-files)), and on every save the host says what a publish would refuse. TIC-80 headers are read the same way. |
| **Pipeline marker** | Completion and hover in `.woodpecker.yaml`: the platforms, and the keys and values the platform takes (`release`, `app`, `build`…, as the host describes them); a lens that shows the full pipeline the host serves. |
| **CI Settings…** | A form for the options of the pipeline marker (`.woodpecker.yaml` or `.woodpecker/warp.yaml`), built from what the host says about the platform: see [CI Settings](#ci-settings). |
| **Build** | The Makefile's targets as tasks with problem matchers (ACME, cc65, gcc-style, Lua), and **Build Like CI**: the same builder image the pipeline uses, in Docker. |
| **Play** | Builds and plays the game in a panel: in the runtime its release will play in on the web (EmulatorJS, TIC-80 …) with your local build, or its own web build. One click starts it: the browser lets the game's sound start only after a click. |
| **Platform docs** | A book button on the platform in the project panel opens the host's page about the platform (the `docs` link of its tooling), when the host gives one. |
| **Pipeline** | The status bar follows the run of your current commit, wherever it was pushed from; when it ends, a notification says so: a failure with its log, a published release with *Play*. |
| **Release…** | Asks for the version in one list (the stable bumps, the betas such as `1.3.0-beta.1`), connects the project first when it has no remote, bumps the version where the platform reads it, writes the changelog from the commits, tags and pushes; the CI publishes. |
| **Upload Build…** | For a host that gives application keys (a game compo, for example): uploads a file you built here and publishes it, without a git repository or a pipeline. Asks for the version, and the first time for the key. |
| **This branch** | On a branch other than the default one: its development build (not listed in the catalog), with a play link to share with testers; a notification when a push has built it. |
| **Catalog** | Your own game first, then your host's softwares, releases with an asset checklist, images, links, CI repositories and download statistics; it redraws by itself when a build publishes; status, category and highlight can be changed in place; *Delete from Catalog…* removes a software once you type its slug (its catalog `name`), *Delete Release…* removes a release after a confirmation. A host that refuses the stored token shows *Not authorized*: one click signs in again. |
| **Images** | A software's gallery under *Images* in the catalog: **Add Image…** uploads PNG, JPEG, GIF or WebP files, a star makes one the default, the order changes with *Move Up* / *Move Down*. |
| **Admin page** | The project panel links the software's page in the host's admin web UI. |
| **Local CI** | When the local engine runs a git server and a CI, the toolbox offers to set the open project up on them (a `wplocal` remote); *Release…* asks which remote a tag goes to. |
| **Local Server** | Shown only when a local engine is among the hosts (one running here, or a saved host on 127.0.0.1/localhost), like **Sync**. The WarpEngine containers on this machine (the engine, the git server, the CI) with their state and ports, and the dev containers of the projects (a stopped one can be started there, a running one stopped); **Purge Local Engine…** removes all of the WarpEngine's: containers, data, volumes, network and images. |
| **Dashboard** | **WarpEngine: Open Dashboard** (the dashboard button of the project panel) opens a tab that sums up the sidebar in tables, on tabs: *Project* (health with its fixes, the latest pipeline runs, the releases with play links), *Files* (the files the project should hold, in three groups — *Common*: the metadata file checked against its schema, `we.paint.json` and `assets_src/` as a pair, README, licence and changelog recommended, `.gitignore` and the dev container optional, older and unknown `we.*.json` files as warnings; *CI*: the marker, with the host's problems with it; *Platform*: what the host names for the platform, following the marker's settings —; a file that is not needed is grey), *Paint* (on a platform with Paint: every `.aseprite` source with its preset and export settings — in `we.paint.json`, still in the sprite, or not set up yet —, the files Paint generates from it with their times, whether each is what Paint writes now as `warpengine-paint check` sees it, and the `we.paint.json` entries whose source is gone; nothing is written), *This Machine* (the local containers, the sync partners) and *Catalog* (with *Open* on the entries whose project you opened in VS Code before). It reopens on the tab you left; its buttons run the same commands. |
| **Health** | What is set up and what is not — the host, the sign-in, the local engine and its CI, the project's metadata, catalog entry, CI repository and last run — green, yellow or red; a click on a gap runs the step that fixes it. |
| **Sync** | A local engine's releases go on to another WarpEngine instance (e.g. `https://games.example.org`): **Sync to…** pairs them once, the *Sync* view shows each partner, its channels and what went over. |
| **Clone, Fork** | A software whose catalog entry gives a source: **Clone…** on its node clones it into a folder of yours and opens it; **Fork…** (when the author allows it) makes it your own version under a new name on a host you can connect to; *Forks* lists the versions others made (see [Clone and fork](#clone-and-fork)). |
| **AI** | The host's Admin API is registered as an MCP server, so Copilot or Claude in the editor see the catalog and the CI repositories. |

A template repository can say exactly what a new game gets in a `warp-template.json`:

```json
{
  "files": { "example-makefile.make": "Makefile", "hello/hello.inc": "{name}.inc", "hello/Cargo.toml": "Cargo.toml" },
  "fill": ["hello/Cargo.toml"]
}
```

`files` maps a template path to its place in the project; `{name}` in a target becomes the
game's name. The files under `fill` get the placeholders replaced in their content: `{name}`,
`{title}`, `{author}`, `{description}`, `{catalogUrl}` (the address of the host the toolbox is
connected to) and `{builderImage}` (the platform's CI builder image, from the host). `json` sets fields of a JSON file by dotted path, with the placeholders filled in
the values. `templateOnly` lists the template files a project gets only when it starts without
the demo (the Hello World the demo replaces). Without a manifest the template's top-level `example-*` files are taken
(`example-makefile.make` → `Makefile`).

`devcontainer` gives the project a dev container: its `files` are copied (and filled when listed
under its `fill`), and the tasks of its `tasks` file are merged into `.vscode/tasks.json` by
label, the project's own tasks and comments kept. A toolbox that does not know the key leaves it
out, so a template can carry it before every user has a toolbox that understands it:

```json
{
  "devcontainer": {
    "files": { "example-devcontainer.json": ".devcontainer/devcontainer.json", "example-devcontainer.Dockerfile": ".devcontainer/Dockerfile" },
    "fill": ["example-devcontainer.json", "example-devcontainer.Dockerfile"],
    "tasks": "example-devcontainer-tasks.json"
  }
}
```

A demo repository may carry a `warp-template.json` too, for the demo's own files: `fill`, `json`,
and `keep` for files a demo copy otherwise leaves out (its `LICENSE`, `README`, CI and
`we.metadata.json`). The demo keeps working values in its own repository; the new project gets them
rewritten. The WarpEngine Desktop is the `electron` platform's demo this way:

```json
{
  "keep": ["LICENSE"],
  "json": {
    "package.json": {
      "name": "{name}",
      "warpEngine.brand": { "name": "{title}", "catalogUrl": "{catalogUrl}" },
      "warpEngine.registryUrl": "{catalogUrl}/api/stores"
    }
  }
}
```

Everything a platform needs — what it publishes, where its metadata and version live, how it
plays on the web, its builder image, template and documentation — comes from the host
(`GET /build/platforms`). A platform the host adds works here without a new toolbox.

## Themes

Three color themes in the look of teletypegames.org come with the toolbox; pick one with
**Preferences: Color Theme** (the toolbox never switches the theme itself):

| Theme | |
|---|---|
| **WarpEngine - Dark** | zinc greys and the green accent of the site's dark mode |
| **WarpEngine - Light** | the same in the site's light mode |
| **WarpEngine - Retro** | teletypegames.org's retro mode: the dark palette with green borders, green phosphor code and amber numbers |

And one per platform, in its own colors:

| Theme | Its look |
|---|---|
| **WarpEngine - C64** | the BASIC boot screen: blue editor in a light blue frame |
| **WarpEngine - Plus/4** | the BASIC 3.5 boot screen: white editor in a light purple frame, black text |
| **WarpEngine - TIC-80** | Sweetie 16, the TIC-80 default palette |
| **WarpEngine - LÖVE** | LÖVE's pink and light blue on deep blue |
| **WarpEngine - Phaser** | neon arcade: deep violet, magenta and cyan |
| **WarpEngine - Ebitengine** | the Go look: white, Go blue, the gopher's yellow on the current line |
| **WarpEngine - Godot** | the Godot editor's slate blue and script colors |
| **WarpEngine - DOS** | the blue editor of the classic DOS IDEs: yellow text, a grey menu and status bar |
| **WarpEngine - Electron** | charcoal with Electron's teal |
| **WarpEngine - Go** | Go after dark: a deep Go-blue editor, Go blue, aqua and the gopher's yellow |
| **WarpEngine - Batocera** | a retro gaming front end at night: near-black with warm amber |
| **WarpEngine - RetroArch** | the deep blue of RetroArch's classic XMB menu |

Keywords take the green accent, types its lighter shade, strings amber, numbers blue, comments
the muted grey (the platform themes take their palette's colors instead); every text color passes a contrast check (4.5:1, comments 3:1). The remote
indicator is green, so a window in a dev container shows at a glance. A font is not part of a
theme: for the retro look set `editor.fontFamily` to a monospace like Lucida Console yourself.

## In the editor

![Play: the locally built C64 demo running in the host's EmulatorJS runtime, inside VS Code](https://wiki.teletypegames.org/wiki-assets/development/warpengine-toolbox-play.png)

![New Game: the platform list comes from the host](https://wiki.teletypegames.org/wiki-assets/development/warpengine-toolbox-new-game.png)

More on the [wiki page](https://wiki.teletypegames.org/development/warpengine-toolbox).

## CI Settings

**WarpEngine: CI Settings…**, or *CI Settings…* in the project panel, opens the options of the
project's pipeline marker as a form. The fields, their captions, help texts and allowed values come
from the host's description of the platform, in three sections: *Build*, *Check* and *Release*.

- A choice left on *(not set: default)* is not written: the host's default applies.
- *Turned off* (`disable`) takes several of the kinds the platform can turn off; a list of names (such
  as DOS `programs`) takes names separated by spaces, checked against the host's rule and count.
- **Save** writes only the keys that changed: comments, the order of the lines and keys the form does
  not show stay as they are; a key set back to *not set* is removed, a new one goes at the end.
- **Check with the host** asks the host whether it serves a pipeline for the marker as the form has
  it, without writing. After a save the host is asked as well; what it refuses is shown in the form
  and in the Problems view on the marker file.
- A key the platform does not know stays in the file and is shown as a problem; remove it with
  **Open as text**.

## WarpEngine Paint

A pixel-art sprite editor for `.aseprite` and `.ase` files, inside a WarpEngine project whose
platform the host gives a graphics profile (TIC-80, C64, Plus/4, DOS, Phaser, Electron, Godot, LÖVE, Ebitengine). Elsewhere
it does not edit.

- **WarpEngine: New Image…** offers the canvases of the platform's profile (a C64 hires or
  multicolor sprite, a TIC-80 tile, sprite or bank, …) and, where there are several, its palettes;
  the new file opens in Paint. An existing `.aseprite` or `.ase` file (Aseprite, LibreSprite) opens
  in Paint too; outside a WarpEngine project with Paint it opens read-only, saying why.
- **The editor** is laid out like LibreSprite and Pixelorama: the tools as icons on the left, the
  current tool's settings in the bar on top (with the mirror, tile, snap, grid and checkerboard
  switches and the zoom, 100% when a sprite opens),
  the colors, the palette and the preview on the right, the timeline at the bottom (a row per
  layer with its visibility, lock and background switches, a cell per frame — filled for a cel
  with pixels, a ring for a linked one — the tags as bars over their frames), and a status bar
  with the pixel and color under the pointer. Every button has a tooltip with its key.
- **Two layouts**: a picture with one frame and no tags opens in the layout of a still picture —
  no timeline, the layers (visibility, lock, background, name, new, delete, up, down, opacity) in
  a *Layers* panel on the right, the preview without its play buttons. A sprite with more frames
  or a tag opens with the timeline. The film button of the top bar switches between the two.
- **Export**: the blue *Export* button at the right end of the top bar writes the sprite where its
  export goes (*WarpEngine: Export Sprite*; also the export icon of the editor's title bar).
- **WarpEngine: Import Image…** makes a new sprite of a PNG on the project's palette: the whole
  image as one frame, or a sprite sheet cut into frames (cell size, offset, gap; empty cells left
  out). The PNG is not touched; Paint says first how many pixels change color.
- **Tools**: pencil (B), eraser (E), fill (G; Shift: every pixel of that color on the layer),
  eyedropper (I, or Alt), line (L), rectangle (R), ellipse (O), curve (K: a drag for the ends, one
  for each control point), polygon (P: a click on the first corner closes it), filled contour (D),
  select (M), lasso (Q), magic wand (W), move (V). Left button the primary color, right button the
  secondary; brush size 1–16 (`[` and `]`), square or round, or a brush made from the selection.
- **Options**: filled shapes; the ink — paint, a dither between the two colors with its level, or
  shading one step along the palette from the primary to the secondary color (right button: back);
  pixel-perfect lines; mirror X and Y; tile X and Y (the canvas repeats around itself and strokes
  wrap, for seamless tiles); snapping to the tile grid. The canvas and the area around it are
  plain; **Show grid** draws the pixel grid (from 400%, `warpengine.paint.pixelGridZoom`) and the tile grid over the canvas, and
  **Show transparency checkerboard** puts a checkerboard under it so the transparent pixels show.
  The grid and the project's guides start on, the checkerboard off; the switches are remembered in the
  settings `warpengine.paint.showGrid`, `warpengine.paint.showCheckerboard` and
  `warpengine.paint.showGuides`.
- **Selection**: Shift adds, Alt takes away; Ctrl+C, Ctrl+X, Ctrl+V (then move), Delete, Ctrl+D;
  flip, rotate 90°, scale ×2, Scale2x; Mask by Color, Replace Color (Shift: every layer and
  frame), Autocrop, Crop to selection, New sprite from selection, Selection as grid.
- **Layers and frames**: add, delete, move (buttons, or drag a layer onto another), rename (double click), show, lock, preview opacity;
  frames added empty or duplicated, deleted, each with its duration; ← and → step (inside the
  selected tag); a cel linked to the previous frame's, or unlinked; frames reversed; a loop section.
- **Tags**: name, range, direction (forward, reverse, ping-pong, ping-pong reverse), repeat and
  color. The **onion skin** shows up to three frames before (red) and after (blue). The **preview**
  plays the loop section, the selected tag or all frames, with its own zoom, and saves the
  animation as a GIF.
- **Palette**: on an editable palette (TIC-80, DOS, the modern engines) pick a preset — the
  profile's own palette or one of the 38 built-in palettes of LibreSprite (DawnBringer 16/32,
  PICO-8, AAP-64, NES, Game Boy, CGA, ZX Spectrum, …), only those that fit the sprite's color limit
  (16 on TIC-80) —, change a color, add or remove one, make a ramp between the primary and the
  secondary color, drag a swatch to reorder (the pixels keep their colors). A fixed palette (the
  hardware's: C64, Plus/4) cannot be changed or replaced; it shows the nearest colors of a ramp
  instead. Import (editable only) and export JASC `.pal`, GIMP `.gpl` and Lospec `.hex` (also
  **WarpEngine: Import Palette…**).
- **Reference image**: drawn half-transparent under the canvas, remembered with the sprite,
  never exported.
- **Undo, save, revert** are VS Code's own (Ctrl+Z, Ctrl+S, *Revert File*); unsaved changes
  survive a restart.
- The file keeps its format and color mode, as in LibreSprite and Aseprite (they open it): an
  indexed file is edited on its palette and stays indexed; an RGB file (RGBA or grayscale) is edited
  in RGB mode, any number of colors — a pixel is its color, the palette only a set of swatches (the
  file's own), the color picker sets any color — and saved back as it was, every pixel unchanged.
  *Convert to indexed…* (in the palette tools) makes a new indexed file next to it,
  `<name>.indexed.aseprite`, on the file's palette, the colors it uses or a palette of the profile,
  after saying how many pixels change color. What a save would not keep (group layers, tilemaps,
  slices, blend modes) is listed when the file opens.
- **WarpEngine: Export Sprite** (the editor's title bar or the command palette) writes the sprite in
  the game's own format, as the platform's profile says; what it asks the first time is kept in the
  sprite (undoable: the preset, the palette, the color set, the TIC-80 place) or in the project's
  `we.paint.json` (the shared colors and the export settings, see below):
  - **TIC-80**: the frames go into the text cart's `-- <TILES>` or `-- <SPRITES>` section side by
    side from the first tile you choose; only the sprite's own tiles are written, a sprite whose
    tiles overlap another's is refused, and when the cart's tiles changed since the last export
    (edited in TIC-80) Paint asks before overwriting — or saves the cart's version next to the file.
    The message tells the `spr()` call for a frame. The screen preset writes an indexed PNG.
  - **C64**: hires and multicolor sprites (64 bytes a frame), character sets, hires bitmaps and
    Koala pictures, packed pictures (the distinct cells and one run-length packed table of cell indexes and colors)
    cell figures (cells with their own colors and see-through pixels) and screen sets (multicolor
    character screens, one a frame, sharing a character set per band of rows, with their own
    background/$D022/$D023 per character row and one color per character) into a generated include file (`gfx/<name>.asm`, `.c` or `.bin`) the game pulls
    in with `!src`; Paint never writes into a file with code. The colors every multicolor sprite or
    cell shares ($D021, $D022/$D023, $D025/$D026) are the project's, asked once; the palette marks
    them with their registers (a multicolor sprite with its bit pairs) and follows
    `we.paint.json` when it changes. Cells — and sprite frames — with more colors than the
    mode allows are framed in red while you draw, and the export refuses them.
  - **Plus/4**: hires and multicolor character sets, and hires (320×200) and multicolor (160×200)
    bitmaps as the TED shows them: `<name>_bitmap` (8000 bytes), `<name>_screen` (the cells' color
    codes) and `<name>_attributes` (their luminances), 1000 bytes each; a palette index is a TED
    attribute plus one (luminance in the high nibble). The shared colors ($FF15, $FF16, $FF17) are
    asked once from the 128 TED colors and kept under `plus4` in `we.paint.json`.
    The bitmaps as packed pictures too, as on the C64: the distinct cells, then the cell indexes, the color
    codes and the luminances run-length packed.
  - **DOS**: linear 8-bit pixels (VGA mode 13h, every frame after the other; a transparent pixel is
    color 0) as a binary or a C array, and the palette next to it as a 768-byte `.pal` of 6-bit
    values; the canvas shows the 320×200 screen's 5:6 pixels.
  - An **RGB sprite** goes to TIC-80, the C64, the Plus/4 and DOS as TIC-80 imports an image: every pixel takes the
    nearest color of the palette (the hardware's, or on TIC-80 the sprite's swatches — the cart's
    colors), and the message says how many pixels did.
- **Import Image…** can dither (ordered or error diffusion) and, for a cell-based preset of the
  same size, keeps each cell to the colors the mode allows.
- **WarpEngine: Import from File…** makes an indexed `.aseprite` source from graphics data a game already
  loads — an ACME include (`gfx/*.asm`), a `.bin`, a `.kla` or a `.prg` (its load address skipped), inside the
  project folder — so Paint can export
  it from then on. Pick the file, the preset (what the data is) and, when the source has several labels, which
  of them (one sprite each, or all the data as one sprite). The data is read back with the inverse of the
  preset's export: C64 hires and multicolor sprites (64 or 63 bytes a frame, several frames are the
  animation), character sets, hires bitmaps and Koala pictures, packed pictures, cell figures, character
  backgrounds and screen sets (all frames); Plus/4 character sets, TED bitmaps and packed pictures (TIC-80, PNG sheets and DOS are not supported yet). The
  ACME reader takes `!byte`/`!by`/`!8`, `!word`/`!wo`/`!16`, `!fill`, `!bin` (relative to the project folder
  as ACME run by the Makefile reads it, else to the source),
  `$hex`, `%binary` (also with `.` and `#`), decimals, `NAME = value` symbols and simple expressions
  (`+ - * /`, shifts, `&`, `|`, and `<`/`>` with ACME's priority, below the arithmetic); a value it cannot
  evaluate fails the import of its label with the line, code lines in a label are skipped and named. What
  the data does not hold — a sprite's own color, a character's color RAM — becomes the first color the shared
  ones leave free. A character set is laid out 16 characters a row; when the last row is not full, the
  export entry gets `count` (the number of characters) and the export writes only those. The shared colors
  come from `we.paint.json` (asked when missing). The original is never
  written: a trial export in memory tells whether Paint reproduces it byte for byte; only then is the pair
  registered in `we.paint.json` (the original as the export's target), else it says from which line or byte
  it differs (a hand-written source with several labels or constants never matches Paint's file; a `.prg`
  whose load address the import skipped differs at byte 0 unless the export writes a load address).
- The bottom layer can be the **background**: there the eraser paints the background color.
  - **Backgrounds** are cut into 8×8 tiles, each distinct tile once: on TIC-80 (*Background (map)*,
    240×136) the tiles go into TILES from the first tile you choose and the cells into the cart's MAP
    at the cell you choose — the message names the `map()` call. A background whose tiles would overlap
    another sprite's is refused; Paint asks before overwriting tiles drawn in TIC-80 in its range, or
    its own tiles or map cells changed in the cart since the last export, and says when a moved
    background left its old cells on the map. On the C64 (*Background
    (characters)*, 320×200) the include file holds the character set, the screen and the color map.
  - **Phaser, Electron, Godot, LÖVE, Ebitengine**: a sprite sheet (an indexed PNG, or RGBA for an RGB sprite, the frames left to
    right; `columns` in the sprite's `we.paint.json` export entry sets the frames per row,
    `padding` the transparent pixels between them and `extrude` how many times their edge pixels are
    repeated around them) and the
    engine's animation data next to it: Aseprite's JSON (Phaser `this.load.aseprite` +
    `this.anims.createFromAseprite`, Electron, Ebitengine), a Godot `SpriteFrames` `.tres` (an
    animation per tag, the texture by its `res://` path; set the PNG's filter to Nearest) or a LÖVE
    Lua module (`frames` for `love.graphics.newQuad`, `tags`).
- On the modern engines a sprite may have any size up to 2048×2048: *New Sprite…* offers
  *Custom size…*, **WarpEngine: Canvas Size…** resizes the canvas around an anchor, and **WarpEngine:
  Sprite Size…** resizes the whole sprite — every layer and frame — by the nearest pixel, to a width and
  height or a percentage such as `50%`. Both are on the Info panel (with the sprite's size) and in the
  editor title's menu.
- **WarpEngine: Remove Background…** (any platform; on the Info panel too) makes the background
  transparent: in every cel, the pixels joined to the edge through pixels of about the top-left pixel's
  color (the tolerance it asks, 0–255) become transparent, and the same color inside the figure stays.
  *Autocrop* then cuts the canvas to what is left.
- **WarpEngine: Export All Sprites** exports every sprite of the project that was exported once
  (with the answers it keeps); the others are named. With `warpengine.sprite.exportOnSave` on, a
  sprite is exported each time it is saved.
- Every button, switch and field of the editor has a **tooltip**: its name, its key, and in a sentence what
  it does (resting the pointer on it for a moment shows it, on a greyed-out button too).
- The **Info** panel (right sidebar) shows the sprite's profile, preset, palette, shared color set
  (C64, Plus/4) and its export: the target file and form, a sheet's columns, padding and extrusion,
  a character set's tile count — for a TIC-80 sprite the cart, the place (`SPRITES:0:46`) and the
  `spr()` id of its first frame — or *No export yet*. **Change export…** asks the form, then the target
  path (with the form's extension: `.asm`, `.c`, a binary's `.bin`, `.prg`, `.kla`, `.koa`, `.raw`, `.chr`,
  `.spr` or `.64c`, a PNG's `.png`), saves them into `we.paint.json` and offers to delete what the
  export wrote at the old target.
- A failure of an editor action (Change export…, Export Palette, GIF, …) shows like a command's, with
  the button that fixes it.

#### C64 bitmap sets

A bitmap set (export `bitmap_set`, on a host that offers it) is one multicolor picture a frame over a shared base,
for a game that animates parts of a bitmap by copying only the cells that change. Its entry takes `region`
(`column,row,width,height` in cells), `base` (a frame, 0), `parts` (`name:frames …`, animated on their own, never
sharing a cell), `unions` (`name:frames …`, smaller redraw areas inside a part) and `files` (`suffix:block,… …`:
blocks written into `<name>_<suffix>` files, so a game can place them apart). Frames count from 0, here and in its
error messages (the timeline's first frame, labeled 1, is frame 0). It writes `<name>_base_bmp`,
`_base_scr` and `_base_col`; for every part and union `_<name>_runs` (row, column, number of cells; 255 ends) with
`<NAME>_<UNION>_CELLS` and `_MASK`; and for every frame of a part `_<part><i>`: a bit mask (least significant first)
over the part's cells, one over each of its unions, then the frame's own cells, 8 bitmap bytes and the screen byte (a frame
with cells outside a union has an empty mask there).
Every cell keeps one color RAM value through all frames; a cell where no color can is refused. So are a frame (other
than the base) that is not in exactly one part, a part that changes no cell, and part names that would label two
blocks alike.

#### `we.paint.json`

The project's Paint file, at the project root and committed with it: the colors every sprite or cell
shares, in named sets, and every sprite's export settings by its source path (relative to the project,
`/` separators). The keys of an export entry are `path`, `wrapper`, for a PNG sheet `columns`,
`padding`, `extrude` and `layers`, for a character set `count` (how many characters it writes), and for a
C64 screen set `bands` and `rows`. A screen set (preset *Character screens (multicolor)*) is one screen a
frame, cut into bands of character rows: `bands` gives each as `rows:first code:most characters`,
separated by spaces (`"11:64:190 11:0:251"`: 11 rows with codes from 64, then 11 rows with codes from 0;
one band of every row when left out), `rows` the background, $D022 and $D023 of every character row
(`"0,11,12 0,11,12 …"`). A pixel of the row's background is %00, of $D022 %01, of $D023 %10, any other
%11: the cell's own color (0–7, one a cell). `codes` is `sorted` (the default: each band's characters in
ascending order) or `stable` (a character keeps the code the current export gives it, a new one takes the
lowest free code, a code no longer used stays empty — for games that know their characters by code);
`fixed` pins characters to codes (`"32@0:5,3"`: the character of cell 5,3 of frame 0 is code 32);
`colors` is `char` (the default: one color RAM value a character) or `cell` (a color map a frame); `map`
is `rle` (the default) or `raw`. The export writes an info block (`<name>_info`: the number of bands, of
frames, the flags — 1 a color map a frame, 2 unpacked — then per band its rows, first code and number of
codes), for each band its characters by code (`<name>_chars<b>`, 8 bytes a code, an empty code zeros)
and, with `colors: char`, their color RAM values (`<name>_colors<b>`, own color + 8; characters without a
%11 pixel are one character whatever their color), the row colors (`<name>_rows`, 3 bytes a row) and for
each frame the character codes row by row (`<name>_map<f>`) and with `colors: cell` the color RAM value of
every cell (`<name>_colormap<f>`), packed by runs as a packed picture's tables are unless `map: raw`; a
band that needs more codes than it may is refused. The import reads a screen set back by its info block
(ACME or binary) and stores its settings with `codes: stable`, so that the export writes the same bytes.
`"layers": "split"` writes one sheet per visible layer instead of compositing them — the lowest at
`path`, every other beside it as `<name>_<layer>.png` (the layer's name in lower case, `Coat & Hat`
→ `paul_coat_hat.png`), all laid out alike, the animation data once beside the first — so a figure
drawn as body, clothes and eyes in one `.aseprite` gives an engine its layers (inkwell's `Layers`);
*Change export…* asks it for a sprite with several layers. The color
sets are kept under the graphics profile's name (`c64`, `plus4`); when the project has them, every
export and import uses them. Renaming, moving or deleting an `.aseprite` (or its folder) in VS Code
takes its entry along; `warpengine-paint check` names an entry whose source is gone.

```json
{
  "colors": { "c64": { "default": { "background": 0, "d022": 11, "d023": 12, "d025": 1, "d026": 2 } } },
  "exports": {
    "assets_src/bigfont.aseprite": { "path": "gfx/bigfont.asm", "wrapper": "acme" }
  }
}
```

**`guides`** (optional) lists lines and frames the editor draws over the canvas in amber, so a game
sees its own proportions while drawing — the numbers are the project's, Paint has none built in:
`{ "every": 320, "axis": "x" }` a vertical line every 320 pixels (`"axis": "y"`: horizontal lines),
`{ "at": 15, "axis": "y" }` one line, `{ "line": [x1, y1, x2, y2] }` a segment in any direction (a
diagonal, a line to a vanishing point), `{ "area": [x, y, width, height] }` a dashed frame.
`"color": "#rrggbb"` gives a guide its own color, and `"when": { "width": 960, "height": 150 }` limits
it to a canvas size (a size left out matches any) — together enough for a perspective grid. A game
whose backgrounds show 320 pixels a screen and lose 15 rows top and bottom to its window:

```json
"guides": [
  { "every": 320, "axis": "x", "when": { "height": 150 } },
  { "area": [0, 15, 320, 121], "when": { "width": 320, "height": 150 } }
]
```

The switch **Show the project's guides** in the bar on top turns them off and on.

It replaces `.warpengine/paint.json` and the `warpengine.export.*` properties sprites kept in the
`.aseprite` before: the older file is still read while there is no `we.paint.json` (and never
written), and the next export of a sprite moves its export settings out of the file.
`warpengine-paint migrate` moves a whole project at once.

### Paint on the command line

`warpengine-paint` runs the same export without the editor: in CI, in a script, or for an agent that
writes a game. It is one file with no dependencies, attached to every Toolbox release
(`warpengine-paint.cjs`, Node 22) and inside the extension (`dist/cli/`). It reads the project's
platform from `.woodpecker.yaml` and the graphics profile from the host.

```sh
node warpengine-paint.cjs export                 # every sprite, with the answers it keeps
node warpengine-paint.cjs export assets_src/hero.aseprite
node warpengine-paint.cjs check                  # exit 1 when an export is not what Paint writes
node warpengine-paint.cjs presets                # the platform's presets and palettes
node warpengine-paint.cjs new assets_src/hero.aseprite --preset sprite_hires \
     --pixels hero.txt --set warpengine.export.wrapper=acme
node warpengine-paint.cjs edit assets_src/hero.aseprite --remove-background --tolerance 48 --trim \
     [--resize 64x96|50%] [--canvas 128x128:bottom]
node warpengine-paint.cjs import gfx/hero.asm --preset sprite_multicolor [--label hero] \
     [--out assets_src/hero.aseprite] [--wrapper acme|c|bin] [--colors background=0,d022=11,d023=12,d025=1,d026=2]
node warpengine-paint.cjs migrate [folder]       # onto we.paint.json (needs no host)
node warpengine-paint.cjs validate               # exit 1 when a we.*.json file breaks its schema
```

- **check** exports everything into memory and fails (exit 1) when a committed export differs or is
  missing, when a sprite's stored answers would change, when a sprite needs an answer, or when an entry
  of `we.paint.json` has no source file (`orphan entry: <key>`); nothing is written. A project without `we.paint.json` is checked with the export settings its sprites keep,
  as before. Exit 2 is a wrong call or an unreachable host.
- **edit** changes a sprite file with the editor's code, in this order: **--remove-background** floods
  the top-left pixel's color away from the edges (`--tolerance`, 0–255, how far a color may be from it;
  32 by default), so a figure drawn on white gets a transparent background and keeps the white inside
  it; **--trim** cuts the canvas to the content; **--resize** resizes every layer and frame by the
  nearest pixel to a size or a percentage; **--canvas** cuts or widens the canvas around an anchor
  (`top-left`, `top`, `top-right`, `left`, `center`, `right`, `bottom-left`, `bottom`, `bottom-right`;
  `center` by default). The size steps work on the platforms that allow any size. Run `export` after it.
- **new** makes a sprite from a preset, empty, from a PNG (`--png`, the nearest palette colors; with `--palette image` the PNG's own colors become
  the sprite's palette, at most 255 — on a profile whose palette is not fixed) or
  from text pixel art (`--pixels`): one character a pixel, `.` see-through, `0`–`9` `a`–`z` `A`–`Z`
  the palette's colors (on the C64 its color numbers), `---` the next frame, `#` a comment line; the
  art is drawn from the canvas's top-left corner. `--set key=value` stores the answers an export
  needs (`warpengine.export.wrapper`, `warpengine.export.path`, `warpengine.tic80.place`, …), so the
  export asks nothing; the `warpengine.export.*` ones go into `we.paint.json`.
- **import** is *Import from File…* on the command line: one sprite for all the data of the file, or the
  data of `--label`; `--colors` gives the shared colors when `we.paint.json` has none (they are kept there):
  every color the format needs, each from 0 to the palette's size less one. When `we.paint.json` has them,
  different `--colors` fail: change them in `we.paint.json`.
  On TIC-80, `--place SPRITES:<bank>:<first tile>` (or `TILES:…`) reads a text cart's tiles there into one
  sprite of the preset, `--frames <n>` of them side by side (`import inc/meta/meta.assets.lua --preset sprite16
  --place SPRITES:0:4 --frames 2 --label cat`); the cart and the place are stored in the sprite, and the import
  compares the rows its export would write with the cart's.
  Exit 0 when every new sprite's export reproduces the original (and was registered), 1 when not.
- **migrate** (`migrate [folder]`, default the current folder or `--project`) writes `we.paint.json`
  from the colors of `.warpengine/paint.json` and the `warpengine.export.*` properties of every
  `.aseprite`, and writes those sprites again without them (nothing else changes; a sprite a save
  would lose something of — group layers, tilemaps — is skipped and named). It does not delete
  `.warpengine/paint.json`: it tells you to (`git rm`). Running it again changes nothing.
- Options: `--project <folder>`, `--platform <name>`, `--host <url>` (or `WARPENGINE_HOST`, default
  teletypegames.org), `--platforms <file.json>` (a saved `GET /build/platforms`, offline).
- A sprite that needs an answer, or whose TIC-80 tiles were edited in the cart, is reported and left
  for the editor, where the question is asked.

## Validating the project files

The WarpEngine project files are the `we.<name>.json` files at a project's root, each with a schema:

| File | Schema |
|---|---|
| `we.metadata.json` (and the older `metadata.json`) | the host's metadata schema of the project's platform (`GET /build/platforms/:platform/metadata-schema`) |
| `we.paint.json` | shipped with the Toolbox (JSON Schema draft 2020-12): the shared colors (`colors.<profile>.<set>`: `background`, `d022`, `d023`, `d025`, `d026`, each 0–255) and the export settings (`exports.<source path>`: `path`, `wrapper`, the whole numbers `columns`, `padding`, `extrude`, `count`, a screen set's `bands`, `rows`, `codes`, `fixed`, `colors` and `map`, a bitmap set's `region`, `base`, `parts`, `unions` and `files`) |

In the editor, VS Code's JSON support validates and completes them against their schemas, and a
`we.*.json` the Toolbox does not know gets one warning at its start naming the known files.

On the command line (and in CI), `warpengine-paint validate` checks the same files:

```sh
node warpengine-paint.cjs validate [--project <folder>] [--host <url>] [--platform <name>]
```

It prints one `<file>: <pointer>: <message>` line a problem, the pointer a JSON pointer into the file
(`/exports/assets_src~1hero.aseprite/count`, `/` for the whole file); a deprecated member and an
unknown `we.*.json` are warnings. Exit 1 when a file has an error — a file that is not JSON included —
else 0. `we.metadata.json` is checked against the host's schema of the platform in `.woodpecker.yaml`
(or `--platform`); without a platform it is reported as skipped, and the other files are still checked.
A host that does not answer is an error.

The validator knows the JSON Schema keywords these schemas use — `type` (with `integer`), `properties`,
`required`, `additionalProperties`, `enum`, `pattern`, `minLength`, `maxLength`, `minimum`, `maximum`,
`format`, `deprecated` and the annotations, vendor ones (`x-…`) included — and refuses a schema with any other keyword, naming it, so
a host schema that grows a new keyword fails loudly instead of being half checked. Of the formats only
`uri` is checked, loosely (a scheme, a colon, no white space).

## Signing in

**WarpEngine: Sign In** asks the host for an Admin API token through the device grant: a
browser opens the host's *Tool Sign In* page, an administrator approves the code, and the
token lands in VS Code's secret storage. Signing in is only needed for Connect, the catalog,
the pipeline status and releases; templates, metadata checks, builds and play work without it.

## Hosts

The toolbox knows no host of its own: set `warpengine.url` to the address of the site that runs
WarpEngine (or run **WarpEngine: Set Host…**, which asks for it). `warpengine.hosts` may list more
hosts for Set Host to switch between; in its list the pencil of a saved host changes its address or name and the bin removes it (a host only found running on this machine has neither). A host needs WarpEngine 4.0 or later (3.9 works without the release channels). Hosts speaking WECP api 8 and api 9 both work: the toolbox reads only the fields both send.

## A local engine

[WarpEngine Local](https://git.teletypegames.org/engines/warp-engine-local) is a WarpEngine on
your own machine: one container, one port, installed by one command (**WarpEngine: Install
Local Engine** runs the installer in a terminal). The toolbox looks for it on every start and
refresh: it asks `http://127.0.0.1:<port>/.well-known/warp-engine` (the port from
`~/.warpengine/config.json`, or 7470; `warpengine.localPort` sets another), lists it as
**Local** among the hosts, makes it the host when none is set, and offers to connect.
Connecting signs in with the engine's token file (`~/.warpengine/local-token`;
`warpengine.localData` names another folder) — no device code, no approval. A local engine
needs WarpEngine 5.2 or later.

### When the host does not answer

Every "cannot be reached" — a view, a notification, the *Health* line — comes with **Fix…**
(**WarpEngine: Fix Host Connection…**). It looks at why and offers the step that puts it right:

| What it finds | The steps |
|---|---|
| a host on another machine does not answer | *Try Again*, *Open in Browser*, *Set Host…* |
| Docker is not installed | *Get Docker*, *Docker Command Setting* (`warpengine.docker`) |
| Docker does not run | *Start Docker*: opens OrbStack or Docker Desktop (macOS, Windows), runs `sudo systemctl start docker` in a terminal (Linux), and waits for it |
| the engine is not installed (its data may still be in `~/.warpengine`) | *Reinstall* (the installer with `--yes`: the saved answers and the data stay), *Remove Its Data…*, *Set Host…* |
| the engine or its CI is stopped | *Start*, *Reinstall*, *Remove…*, *Set Host…* |
| the engine answers at another port than the host set | *Use* that address |
| the engine runs but does not answer | *Restart*, *Show Log*, *Reinstall* |

When the host set is a local engine that does not answer, the toolbox offers **Fix…** by itself,
once per window, and again whenever the installer closes without the engine answering. A dev
container from a current template mounts the computer's Docker socket, so *Fix…* starts and
restarts the engine from there too; installing or removing it needs a window on the computer
(*Reopen Folder Locally*), since the installer writes its data folder there.

## Local CI

The local engine's installer asks whether you want a local CI: a git server (Gitea,
`127.0.0.1:7471`) and a CI (Woodpecker) beside the engine, started and wired by it — no sign-in,
no browser (`--ci on` later turns it on, `--ci off` stops it). With it running, the toolbox
offers to set up a project without a CI repository there (*Not for this project* stops asking);
**Set up local CI** in the project panel and in the command palette does it any time:

1. puts the project into the local catalog if it is not there, and gives it its repository, CI
   and CI token on the local git server;
2. adds the `wplocal` git remote (a push token in its URL) to the repository open in VS Code and
   pushes: the first build starts.

**Release…** asks which remote the tag goes to (*Release to*) when the repository has more than
one: `wplocal` builds it on the local Woodpecker with the pipeline the engine serves, publishes
it on the local engine, and Sync sends it on; `origin` builds it where it always did.

## Local Server

The *Local Server* view lists the containers the local engine's installer and the engine started
(label `org.teletypegames.warp-engine.local=1`): `warp-engine-local`, `warp-engine-local-gitea`,
`warp-engine-local-woodpecker` and its agent, with their state and ports; a click opens the
engine or the git server, a stopped one has a start button (**Start the Local Engine** starts
every stopped one). **Purge Local Engine…** (the trash button) asks once, then removes the
containers, the data folder (`~/.warpengine`: the catalog, the releases, the token — also when
the containers are gone already), the volumes, the network and the images — the same as the
installer's `--uninstall --purge`. When Docker does not answer, the view says so with *Start
Docker*. In a dev container the view lists the computer's containers through the mounted Docker
socket; a dev container built before the socket was part of the template says so, with *Reopen
Folder Locally*.

The *Catalog* and *Local Server* views start collapsed. While the WarpEngine sidebar is open, the
toolbox opens *Local Server* when no local engine is installed (its *Install Local Engine* line
shows), and *Catalog* once, the first time it has something to show. It never closes a view: one
you open or close yourself stays as you left it.

## Reset

**WarpEngine: Reset…** (also a button on the Dashboard) removes what WarpEngine left on this
computer. Pick any of the parts, or *Everything*:

| Part | What goes |
|---|---|
| **Local engine** | its containers (engine, git server, CI), volumes, network, images and its data folder (`~/.warpengine`) — also when the containers are gone already |
| **Dev containers** | every VS Code dev container on this computer with its image and named volumes (including the Dev Containers' shared `vscode` volume); windows open in them close |
| **WarpEngine Toolbox** | its settings (user, workspace and folder), the sign-ins of every host, its stored state, then the extension itself; a reload finishes it |

One confirmation lists what goes, with the counts; nothing is undone. In a window in a dev
container *Reset…* offers *Reopen Folder Locally* instead, as it would remove its own container.

## Health

The *Health* view checks everything the toolbox depends on, in three groups: the **host**
(set, answering, signed in, the token taken), the **local engine** (shown when it is installed
or it is the host: its container, its git server and CI) and the **project** (its platform, the
host's publish check of its metadata, its catalog entry, CI repository and last run). A click on a
yellow or red line runs the step that fixes it — *Fix…*, *Start Docker*, *Start the Local
Engine*, *Set Host…*, *Sign in*, *Sign In Again*, *Install Local Engine*, *Connect*, *Set up local
CI*, *Edit Metadata*, *Add WarpEngine to This Project* — or opens the page that tells more (a
run's log, the admin page). The same buttons come with the error messages.

When a host refuses the stored token, the status bar, the views and Health offer *Sign In
Again*. On the local engine the sign-in tries the token file and then the token the running
container gives, and keeps the one the engine takes, so a reinstalled engine does not leave the
toolbox stuck on an old token.

## Sync

**WarpEngine: Sync to…** (the *Sync* view's cloud button) pairs your local engine with another
WarpEngine, so its releases go on there by themselves:

1. pick the engine — the known hosts whose `/.well-known/warp-engine` says they take pairing
   (WarpEngine 5.3 with `sync { inbound { enabled true } }`), or another address;
2. sign in to it if you have not (the toolbox switches to it for the sign-in and back);
3. choose the channels that go (stable and beta by default) and the name it calls your engine.

The toolbox pairs on the other engine (`POST /sync_pairings`: an inbound peer of your own and
its token), adds the outbound peer on your local engine with that token, and checks that the
other side takes it. An engine on this machine (`localhost`) is reached from the container
through `host.docker.internal`. From then on every release published on the local engine — and
the software's images — goes over by itself; **Push Now** sends what is there already.

The *Sync* view lists the partners with their channels and the last pushes; per partner: *Push
Now*, *Edit Channels…*, *Check Connection*, *Disconnect* (removes the pairing on both sides when
you are signed in to the other engine). The other engine must allow pairing: an `admin:write`
sign-in always may, any signed-in tool where it says `pairing :anyone`.

## Clone and fork

The Catalog view reads the host's public catalog (`/api/software`, no sign-in needed) beside the
admin one. A software node whose entry gives a **source** gets *Clone…* in its context menu, one
whose host allows forking it also *Fork…*, and on hosts that count forks (WECP `api: 3`) the node
has a *Forks* child: the versions made of it, with the engine they live on (*this engine* when
it is the same). An older host gives none of these, and the toolbox shows none.

**Clone…** asks for a parent folder and clones the source into `<folder>/<name>`: over SSH when
the source gives an SSH address that answers without asking, over HTTPS otherwise, without the
blobs of the old history (`--filter=blob:none`). Then it offers to open the folder, in its dev
container when it has one. A folder that exists, a repository that cannot be reached, is not
found or does not let git sign in each get *Try Again…*.

**Fork…** shows the original's owner and licence (and warns when it has none: ask the author
before you publish your version), then asks:

1. the host the fork goes to — only the configured hosts you are signed in to;
2. its name — `<name>-<you>` on that host, `-2`, `-3` while it is taken there, checked as you type;
3. its title and the parent folder.

It clones the whole history, renames `origin` to `upstream`, writes the new `name` and `title`
into the metadata, removes `repo` and records the parent in `fork_of_engine`, `fork_of_name`,
`fork_of_version` and `fork_of_repo`, and commits `Fork of <title> from <engine>`. When the
original has no licence it asks for one (MIT, GPL-3.0, CC-BY-4.0, CC0-1.0 or none). Then the
chosen host becomes the current one and **Connect** runs on the fork: a repository, the CI, a
catalog entry that already knows its parent, the first push. Last, it offers to open the fork.

**WarpEngine: Pull from Upstream** fetches a fork's `upstream` and merges its default branch into
yours. Conflicts stay in the working copy for the editor's merge view; commit when they are solved.

## Develop with only Docker

A project with `.devcontainer/devcontainer.json` builds in its dev container — the platform's CI
builder image with git and a `dev` user — so ACME, cc65, Go or Rust never have to be installed on
the computer:

- **In a window on this computer** the `warpengine` tasks (`build`, `clear`, `rebuild`, and the
  build Play runs) go into the container through the Dev Containers CLI that comes with the
  toolbox, on the editor's own Node: nothing to install but Docker. The first task starts the
  container; the ones this window started stop when it closes, and one left running (the editor
  crashed) shows in *Local Server* with a stop button.
- **Reopened in the container** (the Dev Containers extension; New Game offers *Open in
  Container*) the toolbox runs there and the tasks run as they are.
- **dev image** builds the container image ahead of time; **play** builds and plays the game in
  the host's web runtime — the way to try it, as the container has no emulator window. A task
  with `"host": true` (the template's *run (VICE)*) builds in the container, then runs its
  target on this computer, for a local emulator.
- Play needs the host: its runtime page and files come from there.

The Dev Containers extension connects to `/var/run/docker.sock`; with OrbStack or Colima turn on
their compatibility link (OrbStack: *Use admin privileges for enhanced compatibility*). The
toolbox's own route follows the Docker CLI's context and needs none. Inside the container the
toolbox reaches a local engine on this computer at `host.docker.internal` (its HTTP API and its
git server alike), and the computer's Docker through the socket the template mounts (the
container has the Docker CLI, and `dev` joins the socket's group when the container starts): one
local engine per computer, used from every window, contained or not. Mounting the socket gives
the container the computer's Docker; that socket must exist, so a Docker without
`/var/run/docker.sock` needs its compatibility link here too.

## Settings

The settings are in groups under *WarpEngine* in VS Code's Settings (search `warpengine`). Each one's default
is the toolbox's usual behaviour and look, and a change takes effect without a reload (Paint's from the next
sprite you open).

| Group | Setting | Default | What it does |
|---|---|---|---|
| Host | `warpengine.url`, `warpengine.hosts` | — | The current host and the ones *Set Host…* switches between. |
| Host | `warpengine.http.timeoutSeconds` | 30 | The time limit of a request to the WarpEngine API. |
| Host | `warpengine.discovery.probeTimeoutMs` | 1500 | The time limit of one probe while looking for a WarpEngine on this machine. |
| Local engine | `warpengine.local.enabled` | on | Use the local engine. Off: the Local Server and Sync views, its commands, the Dashboard's *This Machine* tab, its Health checks, *Set up local CI* and every offer disappear, and nothing looks for it. |
| Local engine | `warpengine.localPort`, `warpengine.localData`, `warpengine.docker` | — | Where the local engine listens, its data folder, the docker command. |
| Local engine | `warpengine.local.startTimeoutSeconds` | 90 | How long *Repair* waits for Docker and then for the engine to come up. |
| Local engine | `warpengine.local.offerSetup`, `warpengine.localCi.offer` | on, on | Offer to install a local engine when no host is set; offer to set a project up on the local CI. |
| Local engine | `warpengine.localCi.timeoutMinutes` | 30 | How long a task of the local engine (such as setting up the local CI) is followed. |
| Release & pipeline | `warpengine.checkOnSave` | on | Ask the host what a publish would refuse whenever the metadata is saved. |
| Release & pipeline | `warpengine.pipeline.pollSeconds`, `pollLimitMinutes` | 10, 20 | How often a waiting or running pipeline is asked again, and when the polling stops. |
| Projects | `warpengine.defaultLocation` | — | The folder *New Game*, *Clone* and *Fork* offer. |
| Projects | `warpengine.template.downloadTimeoutSeconds` | 120 | The time limit of downloading a project template. |
| Views | `warpengine.pipeline.showStatusBar`, `statusBarAlignment`, `statusBarText` | on, `left`, `full` | The pipeline item in the status bar, its side, and what it shows (`full`, `name`, `icon`; the rest goes into the tooltip). |
| Views | `warpengine.projectView.runs`, `releases`, `showVersion` | 10, 15, `description` | How many runs and releases the project view lists; the version after the name, in it (`label`) or only in the tooltip (`hidden`). |
| Views | `warpengine.catalogView.groupBy` | `platform` | The catalog's groups: `platform`, `status`, `category` or `none`. |
| Views | `warpengine.dashboard.openOnStartup` | `firstStart` | When the Dashboard opens by itself: `firstStart`, `always` or `never`. |
| Views | `warpengine.dashboard.defaultTab`, `timeFormat` | `last`, `relative` | The tab it opens on (`last` or a fixed one); relative times or dates. |
| Paint | `warpengine.sprite.exportOnSave` | off | Export a sprite on every save (once it was exported by hand). |
| Paint | `warpengine.paint.showGrid`, `showCheckerboard`, `showGuides` | on, off, on | The view switches; the editor's buttons change them. |
| Paint | `warpengine.paint.defaultZoom`, `layout` | `1` (100%), `auto` | The zoom a sprite opens at (`fit` fits the canvas); the still-picture or timeline layout, or by the sprite. |
| Paint | `warpengine.paint.sidePanel`, `swatchSize` | `right`, 18 | The side of the colors, palette, preview and Info panels; a palette swatch's size. |
| Paint | `warpengine.paint.pixelGridZoom`, `gridColor`, `tileGridColor` | 4, `#80808040`, `#8080ff99` | From which zoom the pixel grid shows; the grids' colors. |
| Paint | `warpengine.paint.checkerboard.light`, `.dark`, `.size` | `#dddddd`, `#999999`, 8 | The transparency checkerboard. |
| Paint | `warpengine.paint.canvasBackground` | empty (theme) | The background around the canvas. |
| Paint | `warpengine.paint.cellWarningColor`, `guideColor`, `selectionColors.first`, `.second` | `#ff2828e6`, `#ffb000e6`, `#ffffff`, `#000000` | The frame of a cell that breaks the color rule, a guide without a color, the selection's dashes. |
| Paint | `warpengine.paint.onionSkin.before`, `.after`, `.opacity`, `.tintBefore`, `.tintAfter` | 0, 0, 0.35, `#ff4040`, `#4080ff` | The onion skin a sprite opens with. |
| Paint | `warpengine.paint.pixelPerfect`, `tooltipDelayMs` | off, 350 | Pixel-perfect strokes on when a sprite opens; the tooltip delay (`0` shows none). |
| Play | `warpengine.play.openIn` | `beside` | Where Play opens: `beside`, `active` (a tab in the editor's group) or `window`. |
| Play | `warpengine.play.upstreamTimeoutSeconds` | 120 | How long Play's preview server waits for the host for a build's file. |

## Requirements

- VS Code 1.101 or later and git; for a project with a dev container, Docker is enough.
- Without a dev container: `make` and the platform's own tools for local builds (`make deps` in a
  new project installs them where the template knows how), and Docker (or OrbStack) for Build
  Like CI.

## Development

The code is a domain core with VS Code adapters around it; [STRUCTURE.md](https://git.teletypegames.org/tools/warp-engine-toolbox/src/branch/master/STRUCTURE.md) describes
the layers, the naming and the rules ESLint holds them to.

```sh
make check          # typecheck, lint, documentation gate, l10n check, unit tests
make docs           # the API reference (TypeDoc) in doc/
make package        # dist/warpengine-toolbox.vsix
make localinstall   # package and install it into your VS Code (code --install-extension --force)
make uninstall
```

The API reference is built from the TSDoc comments of the source and published on every release tag: [wiki.teletypegames.org/typedoc/warp-engine-toolbox](https://wiki.teletypegames.org/typedoc/warp-engine-toolbox/latest/), with a generated *Commands and Settings* page. `CLAUDE.md` has the rules; CI fails while anything is undocumented.

`npm run test:integration` runs the extension in a downloaded VS Code against the default host.

`npm run test:walkthrough` plays a new studio's first hour against the WarpEngine example stack
(`bin/setup` in [warp-engine-example](https://git.teletypegames.org/engines/warp-engine-example), `COMPOSE_PROJECT_NAME=warpkittest`): New Game, Sign In, Connect, the
first published release, then Release and the second one. The dialogs get scripted answers, VS Code's own
access prompt is skipped, and the admin's approval is given with `docker exec` on the app container
(`WALK_APP_CONTAINER`, default `warpkittest-app-1`). `WARPENGINE_TEST_URL` points it at another host, `WALK_PLATFORM` (default `phaser`) picks the platform and
`WALK_START=template` starts from the template instead of the demo.

The interface speaks English and Hungarian (`l10n/`, `package.nls*.json`). `npm run l10n` rewrites the
English bundle from the code; `npm run l10n:check` fails while a text has no Hungarian translation.

Press F5 in this folder to run it in an Extension Development Host.
