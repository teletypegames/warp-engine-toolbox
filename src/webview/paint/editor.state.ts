/**
 * The state of the Paint webview: the sprite, the current layer, frame, tool, brush and colors, the zoom, and the
 * edits that go to the extension host.
 *
 * @module
 */
import { PixelValues } from '@/domain/model/paint/sprite/pixel-value.model'
import { SpriteEdits } from '@/domain/model/paint/sprite/sprite-edits.model'
import type { PaintGuide } from '@/domain/model/paint/format/paint-guide.model'
import type { Brush } from '@/domain/model/paint/editor/pixel-tools.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { SpriteEdit } from '@/domain/model/paint/sprite/sprite-edit.model'
import { DEFAULT_PAINT_PREFERENCES } from '@/domain/model/paint/editor/sprite-message.model'
import type { InitMessage, PaintPreferences, ProfilePalette, WebviewMessage } from '@/domain/model/paint/editor/sprite-message.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PixelPoint } from '@/domain/model/paint/editor/pixel-tools.model'
import type { PixelMask } from '@/domain/model/paint/editor/selection.model'
import type { CellRule, SharedSlot } from '@/domain/model/paint/sprite/cell-check.model'
import type { CelPosition } from '@/domain/model/paint/sprite/sprite.model'
import type { FloatingPixels } from '@/domain/model/paint/editor/transform.model'
import { AnimationSettingsRules } from '@/webview/paint/timeline/animation-settings'
import type { AnimationSettings } from '@/webview/paint/timeline/animation-settings'
import { ToolSettings } from '@/webview/paint/tools/tool-options'
import type { ToolName, ToolOptions } from '@/webview/paint/tools/tool-options'

/** Pixels lifted off a cel by the move tool or a paste, until they are dropped. */
export interface Float {
  /** The pixels and where they are. */
  pixels: FloatingPixels
  /** The cel they came from and go back to. */
  readonly at: CelPosition
  /** That cel's image before the lift, for the patch of the drop. */
  readonly before: PixelImage
}

/** Everything the panels draw from; they redraw on {@link EditorState.onChange}. */
export class EditorState {
  /** The sprite, or `null` before it arrives or for a file that has to be converted. */
  public sprite: Sprite | null
  /** `false` when the sprite can only be looked at. */
  public editable: boolean
  /** The layer drawn on. */
  public layer: number
  /** The frame drawn on. */
  public frame: number
  /** The tool. */
  public tool: ToolName
  /** The brush of the pencil and the eraser. */
  public brush: Brush
  /** The palette index the left button paints. */
  public primary: number
  /** The palette index the right button paints. */
  public secondary: number
  /** Screen pixels per sprite pixel. */
  public zoom: number
  /** `true` until the canvas has fitted the zoom to its room, when the user's default zoom is `fit`. */
  public fitPending: boolean
  /** The user's Paint defaults and look the host sent; the canvas and the overlays take their colors and sizes from it. */
  public prefs: PaintPreferences
  /** The tool options. */
  public options: ToolOptions
  /** The selection, or `null` for none (every pixel). */
  public selection: PixelMask | null
  /** The pixels being moved, or `null`. */
  public floating: Float | null
  /** The pixels a shape in progress would paint, drawn over the canvas. */
  public preview: readonly PixelPoint[]
  /** What Copy or Cut took, for Paste. */
  public clipboard: PixelImage | null
  /** The custom brush made from the selection, or `null` for the round or square one. */
  public brushImage: PixelImage | null
  /** The onion skin, the selected tag and the loop section. */
  public animation: AnimationSettings
  /** The palettes the sprite's editable palette may be replaced with. */
  public profilePalettes: readonly ProfilePalette[]
  /** `true` when the palette is the hardware's: its colors can be neither edited nor replaced. */
  public paletteFixed: boolean
  /** `true` when the sprite is RGB and may be converted into a new indexed file. */
  public convertible: boolean
  /** The reference image drawn under the canvas, or `null`. */
  public reference: HTMLImageElement | null
  /** The cell rule of the sprite's export, for the red frames, or `null`. */
  public cellRule: CellRule | null
  /** The palette entries the project's sprites or cells share, and what the mode's color slots mean. */
  public shared: SharedColors
  /** The project's guides, every one; the canvas draws those of the sprite's size. */
  public guides: readonly PaintGuide[]
  /** The sprite pixel under the pointer, for the status bar, or `null`. */
  public cursor: PixelPoint | null
  private texts: Readonly<Record<string, string>>
  private readonly listeners: (() => void)[]

  /**
   * Creates the state.
   *
   * @param post - Sends a message to the extension host.
   */
  public constructor(private readonly post: (message: WebviewMessage) => void) {
    this.sprite = null
    this.editable = false
    this.layer = 0
    this.frame = 0
    this.tool = 'pencil'
    this.brush = { size: 1, shape: 'square' }
    this.primary = 1
    this.secondary = 0
    this.zoom = 1
    this.fitPending = false
    this.prefs = DEFAULT_PAINT_PREFERENCES
    this.options = ToolSettings.defaults()
    this.animation = AnimationSettingsRules.defaults()
    ;[this.profilePalettes, this.paletteFixed, this.convertible, this.reference, this.cellRule, this.cursor] = [[], false, false, null, null, null]
    this.guides = []
    this.shared = { slots: [], hint: null }
    ;[this.selection, this.floating, this.clipboard, this.brushImage, this.preview] = [null, null, null, null, []]
    this.texts = {}
    this.listeners = []
  }

  /**
   * A text in the editor's language.
   *
   * @param english - The English text.
   * @returns The translation, or the English text.
   */
  public text(english: string): string {
    return this.texts[english] ?? english
  }

  /**
   * Calls a function after every change.
   *
   * @param listener - The function.
   */
  public onChange(listener: () => void): void {
    this.listeners.push(listener)
  }

  /** Tells the listeners that something changed. */
  public changed(): void {
    for (const listener of this.listeners) listener()
  }

  /**
   * Takes the sprite and the texts the host sent.
   *
   * @param init - The host's first message.
   */
  public load(init: InitMessage): void {
    this.texts = init.texts
    this.editable = init.editable
    this.profilePalettes = init.palettes
    this.paletteFixed = init.paletteFixed
    this.convertible = init.convertible
    this.options = { ...this.options, ...init.view, pixelPerfect: init.prefs.pixelPerfect }
    this.prefs = init.prefs
    ;[this.zoom, this.fitPending] = init.prefs.zoom === 'fit' ? [1, true] : [init.prefs.zoom, false]
    if (init.sprite?.colorMode === 'rgb') [this.primary, this.secondary] = [init.sprite.palette.colors.length > 1 ? PixelValues.ofEntry(init.sprite, 1) : PixelValues.pack({ red: 0, green: 0, blue: 0, alpha: 255 }), 0]
    this.animation = { ...this.animation, onionBefore: init.prefs.onionBefore, onionAfter: init.prefs.onionAfter, onionOpacity: init.prefs.onionOpacity, timeline: init.prefs.layout === 'auto' ? AnimationSettingsRules.animated(init.sprite) : init.prefs.layout === 'animation' }
    this.replace(init.sprite)
  }

  /**
   * Replaces the sprite (first load, revert), keeping the layer and frame in range.
   *
   * @param sprite - The sprite.
   */
  public replace(sprite: Sprite | null): void {
    this.sprite = sprite
    this.clamp()
    this.changed()
  }

  /**
   * Sends a finished edit to the host, applying it here first unless the drawing already did.
   *
   * @param edit - The edit.
   * @param appliedHere - `true` when the sprite here already shows it (a stroke drawn live).
   */
  public commit(edit: SpriteEdit, appliedHere: boolean): void {
    if (this.sprite === null || !this.editable) return
    if (!appliedHere) SpriteEdits.apply(this.sprite, edit)
    this.post({ kind: 'edit', edit })
    this.clamp()
    this.changed()
  }

  /**
   * Replays VS Code's undo or redo.
   *
   * @param edit - The edit.
   * @param direction - `undo` reverts it, `redo` applies it again.
   */
  public replay(edit: SpriteEdit, direction: 'undo' | 'redo'): void {
    if (this.sprite === null) return
    if (direction === 'undo') SpriteEdits.revert(this.sprite, edit)
    else SpriteEdits.apply(this.sprite, edit)
    this.clamp()
    this.changed()
  }

  /**
   * Sends a message to the host.
   *
   * @param message - The message.
   */
  public send(message: WebviewMessage): void {
    this.post(message)
  }

  private clamp(): void {
    const sprite: Sprite | null = this.sprite
    if (sprite === null) return
    this.layer = Math.min(Math.max(0, this.layer), sprite.layers.length - 1)
    this.frame = Math.min(Math.max(0, this.frame), sprite.frames.length - 1)
  }
}

/** The shared palette entries of a sprite's export, as the host sent them. */
export interface SharedColors {
  /** The shared entries with their registers. */
  readonly slots: readonly SharedSlot[]
  /** What the mode's color slots mean, or `null`. */
  readonly hint: string | null
}
