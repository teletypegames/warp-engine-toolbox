/**
 * The messages between the Paint webview and the extension host: one discriminated union both sides import, so a
 * message the other side does not understand is a type error.
 *
 * @module
 */
import type { PaintGuide } from '@/domain/model/paint/format/paint-guide.model'
import type { CellRule, SharedSlot } from '@/domain/model/paint/sprite/cell-check.model'
import type { PaintExportEntry } from '@/domain/model/paint/format/paint-export-entry.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { SpriteEdit } from '@/domain/model/paint/sprite/sprite-edit.model'

/** The webview has loaded and waits for the sprite. */
export interface ReadyMessage {
  /** Tells the messages apart. */
  readonly kind: 'ready'
}

/** The sprite and everything the webview needs to show it. */
export interface InitMessage {
  /** Tells the messages apart. */
  readonly kind: 'init'
  /** The sprite, or `null` for a true-color file that has to be converted first. */
  readonly sprite: Sprite | null
  /** `false` when the sprite can only be looked at (Paint not available for the project, or a read-only file). */
  readonly editable: boolean
  /** Why the sprite cannot be edited, translated, or `null`. */
  readonly notice: string | null
  /** `true` when the file is true color and the editor offers to convert it into a new indexed file. */
  readonly convertible: boolean
  /** The user-facing texts of the webview, translated, by their English text. */
  readonly texts: Readonly<Record<string, string>>
  /** What a save would not keep, translated. */
  readonly warnings: readonly string[]
  /** The palettes an editable palette may be replaced with (the profile's, then the presets), or empty on a fixed one. */
  readonly palettes: readonly ProfilePalette[]
  /** `true` when the sprite's palette is the hardware's: its colors can be neither edited nor replaced. */
  readonly paletteFixed: boolean
  /** The view switches as the user left them (the `warpengine.paint.show*` settings). */
  readonly view: ViewSwitches
  /** The user's defaults for a sprite being opened (the other `warpengine.paint.*` settings). */
  readonly prefs: PaintPreferences
}

/** The zoom a sprite opens at: screen pixels per sprite pixel, or `fit` for the largest step that fits the canvas. */
export type PaintZoom = number | 'fit'

/** The user's Paint defaults, kept in the settings and applied when a sprite opens. */
export interface PaintPreferences {
  /** The zoom a sprite opens at (`warpengine.paint.defaultZoom`). */
  readonly zoom: PaintZoom
  /** The zoom from which the pixel grid is drawn (`warpengine.paint.pixelGridZoom`). */
  readonly pixelGridZoom: number
  /** How many earlier frames the onion skin shows, 0–3 (`warpengine.paint.onionSkin.before`). */
  readonly onionBefore: number
  /** How many later frames the onion skin shows, 0–3 (`warpengine.paint.onionSkin.after`). */
  readonly onionAfter: number
  /** The onion skin's opacity, 0–1 (`warpengine.paint.onionSkin.opacity`). */
  readonly onionOpacity: number
  /** The tint of the earlier frames, red, green and blue 0–255 (`warpengine.paint.onionSkin.tintBefore`). */
  readonly tintBefore: readonly [number, number, number]
  /** The tint of the later frames (`warpengine.paint.onionSkin.tintAfter`). */
  readonly tintAfter: readonly [number, number, number]
  /** Pixel-perfect strokes on when a sprite opens (`warpengine.paint.pixelPerfect`). */
  readonly pixelPerfect: boolean
  /** How long the pointer rests before a tooltip shows, `0` for no tooltips (`warpengine.paint.tooltipDelayMs`). */
  readonly tooltipDelayMs: number
  /** The light and the dark square of the transparency checkerboard, CSS colors (`warpengine.paint.checkerboard.colors`). */
  readonly checkerColors: readonly [string, string]
  /** The side of a checkerboard square in screen pixels (`warpengine.paint.checkerboard.size`). */
  readonly checkerSize: number
  /** The color of the pixel grid (`warpengine.paint.gridColor`). */
  readonly gridColor: string
  /** The color of the tile grid (`warpengine.paint.tileGridColor`). */
  readonly tileGridColor: string
  /** The background around the canvas, a CSS color, or an empty text for the theme's editor background (`warpengine.paint.canvasBackground`). */
  readonly canvasBackground: string
  /** The frame of a cell that breaks the color rule (`warpengine.paint.cellWarningColor`). */
  readonly cellWarningColor: string
  /** The two colors of the selection's marching ants (`warpengine.paint.selectionColors`). */
  readonly selectionColors: readonly [string, string]
  /** The color of a guide that names none in `we.paint.json` (`warpengine.paint.guideColor`). */
  readonly guideColor: string
  /** The layout a sprite opens in (`warpengine.paint.layout`). */
  readonly layout: PaintLayout
  /** The side of the colors, palette, preview and Info panels (`warpengine.paint.sidePanel`). */
  readonly sidePanel: 'left' | 'right'
  /** The side of a palette swatch in screen pixels (`warpengine.paint.swatchSize`). */
  readonly swatchSize: number
}

/** The layout a sprite opens in: by its frames and tags, always the still-picture layout, or always the timeline. */
export type PaintLayout = 'auto' | 'still' | 'animation'

/** Paint's defaults, used for every setting the user did not change. */
export const DEFAULT_PAINT_PREFERENCES: PaintPreferences = {
  zoom: 1, pixelGridZoom: 4, onionBefore: 0, onionAfter: 0, onionOpacity: 0.35, tintBefore: [255, 64, 64], tintAfter: [64, 128, 255],
  pixelPerfect: false, tooltipDelayMs: 350, layout: 'auto', checkerColors: ['#dddddd', '#999999'], checkerSize: 8,
  gridColor: '#80808040', tileGridColor: '#8080ff99', canvasBackground: '', cellWarningColor: '#ff2828e6',
  selectionColors: ['#ffffff', '#000000'], guideColor: '#ffb000e6', sidePanel: 'right', swatchSize: 18
}

/** The view switches of the canvas, kept in the user's settings. */
export interface ViewSwitches {
  /** The pixel and tile grid (`warpengine.paint.showGrid`). */
  readonly grid: boolean
  /** The transparency checkerboard (`warpengine.paint.showCheckerboard`). */
  readonly checker: boolean
  /** The project's guides (`warpengine.paint.showGuides`). */
  readonly guides: boolean
}

/** The user flipped a view switch; the host saves it into the user's settings. */
export interface ViewSwitchMessage {
  /** Tells the messages apart. */
  readonly kind: 'viewSwitch'
  /** The switch. */
  readonly name: keyof ViewSwitches
  /** Its new state. */
  readonly on: boolean
}

/** A palette an editable sprite palette may be replaced with: one of the profile's or a preset. */
export interface ProfilePalette {
  /** The palette's key. */
  readonly key: string
  /** The name shown. */
  readonly label: string
  /** The colors, the transparent entry at 0. */
  readonly colors: readonly PaletteColor[]
}

/** A finished edit in the webview: the host applies it to its copy and records it for undo. */
export interface EditMessage {
  /** Tells the messages apart. */
  readonly kind: 'edit'
  /** The edit. */
  readonly edit: SpriteEdit
}

/** An undo or redo from VS Code, for the webview to replay. */
export interface ApplyEditMessage {
  /** Tells the messages apart. */
  readonly kind: 'applyEdit'
  /** The edit. */
  readonly edit: SpriteEdit
  /** `undo` reverts it, `redo` applies it again. */
  readonly direction: 'undo' | 'redo'
}

/** The whole sprite replaced: a revert, or the file changed outside the editor. */
export interface ReplaceMessage {
  /** Tells the messages apart. */
  readonly kind: 'replace'
  /** The sprite. */
  readonly sprite: Sprite
}

/** The user asked to export the sprite from the editor. */
export interface ExportMessage {
  /** Tells the messages apart. */
  readonly kind: 'export'
}

/** The user asked to convert a true-color file into a new indexed file. */
export interface ConvertMessage {
  /** Tells the messages apart. */
  readonly kind: 'convert'
}

/** The user asked for a new sprite from the selection: the host asks where to save it and opens it. */
export interface NewSpriteMessage {
  /** Tells the messages apart. */
  readonly kind: 'newSprite'
  /** The new sprite. */
  readonly sprite: Sprite
}

/** The user asked to import a palette file. */
export interface ImportPaletteMessage {
  /** Tells the messages apart. */
  readonly kind: 'importPalette'
}

/** The user asked to save the palette as a file. */
export interface ExportPaletteMessage {
  /** Tells the messages apart. */
  readonly kind: 'exportPalette'
  /** The colors, without the transparent entry. */
  readonly colors: readonly PaletteColor[]
}

/** The colors of an imported palette file, for the page to make the palette. */
export interface PaletteMessage {
  /** Tells the messages apart. */
  readonly kind: 'palette'
  /** The colors. */
  readonly colors: readonly PaletteColor[]
}

/** The user asked to save the animation as a GIF. */
export interface ExportGifMessage {
  /** Tells the messages apart. */
  readonly kind: 'exportGif'
  /** The frames, in playing order. */
  readonly frames: readonly number[]
  /** The whole-number zoom. */
  readonly scale: number
}

/** The user asked to pick a reference image. */
export interface PickReferenceMessage {
  /** Tells the messages apart. */
  readonly kind: 'pickReference'
}

/** The reference image: picked by the user, or the one the sprite names. */
export interface ReferenceMessage {
  /** Tells the messages apart. */
  readonly kind: 'reference'
  /** The image's path relative to the sprite file, for the sprite's properties; `null` when it was already there. */
  readonly path: string | null
  /** The image file's bytes, for a `blob:` URL. */
  readonly bytes: Uint8Array
  /** The image's media type, e.g. `image/png`. */
  readonly mediaType: string
}

/** The user asked to change the sprite's export target and form (the Info panel's *Change export…*). */
export interface ChangeExportMessage {
  /** Tells the messages apart. */
  readonly kind: 'changeExport'
}

/** The Paint commands the Info panel's buttons run on the sprite. */
export type SpriteCommand = 'canvasSize' | 'spriteSize' | 'removeBackground' | 'export'

/** The user pressed one of the Info panel's command buttons; the host runs `warpengine.sprite.<command>`. */
export interface RunCommandMessage {
  /** Tells the messages apart. */
  readonly kind: 'runCommand'
  /** The command. */
  readonly command: SpriteCommand
}

/** What the webview sends to the host. */
export type WebviewMessage = ReadyMessage | EditMessage | ExportMessage | ConvertMessage | NewSpriteMessage | ImportPaletteMessage | ExportPaletteMessage | ExportGifMessage | PickReferenceMessage | ChangeExportMessage | RunCommandMessage | ViewSwitchMessage

/** What the Info panel shows of the sprite: its profile, preset, palette, color set and export settings. */
export interface InfoMessage {
  /** Tells the messages apart. */
  readonly kind: 'info'
  /** The graphics profile's name, or `null` outside a Paint project. */
  readonly profile: string | null
  /** The preset's name, or `null` when the sprite names none. */
  readonly preset: string | null
  /** The palette's name, or `null` when the sprite names none. */
  readonly palette: string | null
  /** The shared color set the sprite uses, or `null` when the profile has no shared colors. */
  readonly colorSet: string | null
  /** The export settings (`path`, `wrapper`, `columns`, `padding`, `extrude`) from `we.paint.json`, or `null` before the first export. */
  readonly export: PaintExportEntry | null
  /** Where a TIC-80 sprite's tiles go in the cart, or `null` for another platform or before its place is chosen. */
  readonly tic80: Tic80Info | null
  /** `true` when the export settings can be changed (*Change export…*). */
  readonly changeable: boolean
  /** `true` when the platform allows any size, so *Canvas Size…* and *Sprite Size…* work. */
  readonly resizable: boolean
}

/** Where a TIC-80 sprite's tiles go: the sprite keeps it, not `we.paint.json`. */
export interface Tic80Info {
  /** The text cart, relative to the project folder (`warpengine.tic80.cart`), or `null` before the first export picks it. */
  readonly cart: string | null
  /** The section, bank and first tile, as `SPRITES:0:46` (`warpengine.tic80.place`). */
  readonly place: string
  /** The id `spr()` takes for the first frame. */
  readonly spr: number
  /** `true` once the tiles were written into the cart (`warpengine.tic80.hash`). */
  readonly exported: boolean
}

/** The cell rule of the sprite's export, for the editor's red frames around cells with too many colors. */
export interface CellsMessage {
  /** Tells the messages apart. */
  readonly kind: 'cells'
  /** The rule, or `null` for a sprite without a color limit. */
  readonly rule: CellRule | null
  /** The palette entries the project's sprites or cells share, for the palette panel's marks. */
  readonly slots: readonly SharedSlot[]
  /** What the color slots of the mode mean (a multicolor sprite's bit pairs), or `null`. */
  readonly hint: string | null
  /** The project's guides (`we.paint.json`), every one; the editor draws those of the canvas size. */
  readonly guides: readonly PaintGuide[]
}

/** What the host sends to the webview. */
export type HostMessage = InitMessage | ApplyEditMessage | ReplaceMessage | PaletteMessage | ReferenceMessage | CellsMessage | InfoMessage
