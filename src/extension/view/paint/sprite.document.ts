/**
 * The document of the WarpEngine Paint editor: one Aseprite file as read, the sprite the edits change, and whether it
 * may be edited.
 *
 * @packageDocumentation
 */
import type * as vscode from 'vscode'
import { SpriteEdits } from '../../../domain/model/paint/sprite-edits.model'
import type { AsepriteDepth } from '../../../domain/model/paint/aseprite-header.model'
import type { AsepriteFile } from '../../../domain/model/paint/aseprite-reader.model'
import type { Sprite } from '../../../domain/model/paint/sprite.model'
import type { SpriteEdit } from '../../../domain/model/paint/sprite-edit.model'
import type { Message } from '../../../domain/model/shared/message.model'

/** One open sprite file. */
export class SpriteDocument implements vscode.CustomDocument {
  private file: AsepriteFile
  private disposed: boolean
  private why: Message | null

  /**
   * Creates the document.
   *
   * @param uri - The file.
   * @param file - The file as read.
   * @param refusal - Why Paint does not edit it (not a WarpEngine project, no Paint for the platform), or `null`.
   */
  public constructor(public readonly uri: vscode.Uri, file: AsepriteFile, refusal: Message | null) {
    this.file = file
    this.why = refusal
    this.disposed = false
  }

  /** Why Paint does not edit the file (not a WarpEngine project, no Paint for the platform), or `null`. */
  public get refusal(): Message | null {
    return this.why
  }

  /**
   * Sets why Paint does not edit the file, after the projects were read again.
   *
   * @param refusal - The reason, or `null`.
   * @returns `true` when it changed.
   */
  public recheck(refusal: Message | null): boolean {
    const changed: boolean = JSON.stringify(refusal) !== JSON.stringify(this.why)
    this.why = refusal
    return changed
  }

  /** The sprite: indexed, or RGB for an RGBA or grayscale file. */
  public get sprite(): Sprite {
    return this.file.sprite
  }

  /** The file's color depth, which a save keeps: 8 indexed, 32 RGBA, 16 grayscale. */
  public get depth(): AsepriteDepth {
    return this.file.depth
  }

  /** What a save would not keep. */
  public get warnings(): readonly Message[] {
    return this.file.warnings
  }

  /** `true` when the user may draw on it: a file Paint is available for. */
  public get editable(): boolean {
    return this.refusal === null
  }

  /**
   * Applies an edit the webview made.
   *
   * @param edit - The edit.
   */
  public apply(edit: SpriteEdit): void {
    SpriteEdits.apply(this.sprite, edit)
  }

  /**
   * Reverts an edit (undo).
   *
   * @param edit - The edit.
   */
  public revert(edit: SpriteEdit): void {
    SpriteEdits.revert(this.sprite, edit)
  }

  /**
   * Replaces the content (a revert, the file read again).
   *
   * @param file - The file as read.
   */
  public replace(file: AsepriteFile): void {
    this.file = file
  }

  /** `true` once the editor closed the document. */
  public get closed(): boolean {
    return this.disposed
  }

  /** Marks the document closed; it holds no resource of its own. */
  public dispose(): void {
    this.disposed = true
  }
}
