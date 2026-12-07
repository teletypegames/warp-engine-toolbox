/**
 * The WarpEngine Paint custom editor of `.aseprite` and `.ase` files: the webview draws, the host keeps the sprite
 * in step with the same edits, so VS Code's undo, redo, save, revert and hot exit work as for any file.
 *
 * @packageDocumentation
 */
import type { PaintPreferencesService } from '@/domain/service/paint/editor/paint-preferences.service'
import * as vscode from 'vscode'
import { PaintAccess } from '@/domain/model/paint/editor/paint-access.model'
import { PalettePresets } from '@/domain/model/paint/editor/palette-preset.model'
import type { AsepriteFile } from '@/domain/model/paint/file/aseprite-reader.model'
import type { CellsMessage, HostMessage, InfoMessage, InitMessage, ReferenceMessage, WebviewMessage } from '@/domain/model/paint/editor/sprite-message.model'
import type { GraphicsDescription } from '@/domain/model/host/graphics-description.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'
import type { GifJob } from '@/domain/model/paint/file/gif-writer.model'
import type { SpriteEdit } from '@/domain/model/paint/sprite/sprite-edit.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { Message } from '@/domain/model/shared/message.model'
import type { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'
import { t, translate } from '@/extension/ui/shared/l10n'
import { RemedyDialog } from '@/extension/ui/shared/remedy.dialog'
import type { ProjectRegistry } from '@/extension/workspace/project/project.registry'
import { WebviewHtml } from '@/extension/view/shared/webview.html'
import { SpriteDocument } from '@/extension/view/paint/sprite.document'
import { SpritePage } from '@/extension/view/paint/sprite-page.renderer'
import { SpriteTexts } from '@/extension/view/paint/sprite-texts'

/** The view type of the Paint editor. */
export const SPRITE_EDITOR_VIEW = 'warpengine.spriteEditor'

/** What the editor needs. */
export interface SpriteEditorDependencies {
  /** The extension's folder: `dist/webview` and `media/webview` hold the page's script and style. */
  readonly extensionUri: vscode.Uri
  /** Reads and writes the files. */
  readonly files: SpriteFileService
  /** Finds the project of a file. */
  readonly projects: ProjectRegistry
  /** The flows the page's requests start (they ask the user, read and write files). */
  readonly flows: SpriteFlows
  /** The view switches, the defaults and the look a sprite opens with. */
  readonly preferences: PaintPreferencesService
}

/** The flows behind the page's requests, served by the Paint controller. */
export interface SpriteFlows {
  /**
   * Converts a true-color file into a new indexed one.
   *
   * @param document - The editor's document.
   */
  convert(document: SpriteDocument): Promise<void>
  /**
   * Saves a sprite the page made (New Sprite from Selection) into a new file and opens it.
   *
   * @param sprite - The sprite.
   * @param near - The editor's file.
   */
  saveNew(sprite: Sprite, near: vscode.Uri): Promise<void>
  /**
   * Asks for a palette file and reads it.
   *
   * @returns The colors, or `null` when cancelled.
   */
  importPalette(): Promise<PaletteColor[] | null>
  /**
   * Asks where to save the palette and writes it.
   *
   * @param colors - The colors.
   * @param near - The editor's file.
   */
  exportPalette(colors: readonly PaletteColor[], near: vscode.Uri): Promise<void>
  /**
   * Asks where to save an animated GIF of the sprite and writes it.
   *
   * @param sprite - The sprite.
   * @param job - The frames in playing order and the zoom.
   * @param near - The editor's file.
   */
  exportGif(sprite: Sprite, job: GifJob, near: vscode.Uri): Promise<void>
  /**
   * Asks for a reference image and reads it.
   *
   * @param near - The editor's file.
   * @returns The image and its path relative to the file, or `null` when cancelled.
   */
  pickReference(near: vscode.Uri): Promise<ReferenceMessage | null>
  /**
   * Reads the reference image a sprite names.
   *
   * @param sprite - The sprite.
   * @param near - The editor's file.
   * @returns The image, or `null` when the sprite names none or it cannot be read.
   */
  reference(sprite: Sprite, near: vscode.Uri): Promise<ReferenceMessage | null>
  /**
   * Runs after a save (the export on save, when the setting is on).
   *
   * @param document - The saved document.
   */
  saved(document: SpriteDocument): Promise<void>
  /**
   * The color limits of a sprite's export: the cell rule, the shared palette entries and their meaning.
   *
   * @param sprite - The sprite.
   * @param near - The editor's file.
   * @returns The message for the page.
   */
  cells(sprite: Sprite, near: vscode.Uri): Promise<CellsMessage>
  /**
   * What the Info panel shows of a sprite: its profile, preset, palette, color set and export settings.
   *
   * @param sprite - The sprite.
   * @param near - The editor's file.
   * @returns The message for the page.
   */
  info(sprite: Sprite, near: vscode.Uri): Promise<InfoMessage>
  /**
   * Asks the export target and form of a sprite and saves them into the project's `we.paint.json`.
   *
   * @param sprite - The sprite.
   * @param near - The editor's file.
   */
  changeExport(sprite: Sprite, near: vscode.Uri): Promise<void>
}

/** The Paint editor provider. */
export class SpriteEditorProvider implements vscode.CustomEditorProvider<SpriteDocument> {
  private readonly changed: vscode.EventEmitter<vscode.CustomDocumentEditEvent<SpriteDocument>> = new vscode.EventEmitter<vscode.CustomDocumentEditEvent<SpriteDocument>>()
  /** Fires for every edit, with its undo and redo; VS Code marks the file dirty and records the step. */
  public readonly onDidChangeCustomDocument: vscode.Event<vscode.CustomDocumentEditEvent<SpriteDocument>> = this.changed.event
  private readonly panels: Map<SpriteDocument, vscode.WebviewPanel> = new Map<SpriteDocument, vscode.WebviewPanel>()
  private active: SpriteDocument | null = null

  /**
   * Creates the provider; when the projects are read again (at start-up, after a host change), the open files are
   * checked again, so a file opened before its project was known becomes editable.
   *
   * @param deps - The extension folder, the file service, the projects and the conversion flow.
   */
  public constructor(private readonly deps: SpriteEditorDependencies) {
    deps.projects.onDidChange(() => { void this.recheck() })
  }

  /**
   * Opens a sprite file: from the hot-exit backup when there is one, else from the file.
   *
   * @param uri - The file.
   * @param context - The backup id VS Code kept, if any.
   * @returns The document; Paint's refusal set when the file is in no project with a graphics profile.
   * @throws {@link domain/model/shared/message.model!DomainError} When the file is not an Aseprite file Paint can read.
   */
  public async openCustomDocument(uri: vscode.Uri, context: vscode.CustomDocumentOpenContext): Promise<SpriteDocument> {
    const source: vscode.Uri = context.backupId === undefined ? uri : vscode.Uri.parse(context.backupId)
    const file: AsepriteFile = await this.deps.files.open(source.fsPath)
    return new SpriteDocument(uri, file, PaintAccess.refusal(this.deps.projects.byFile(uri)))
  }

  /**
   * Fills the editor panel: the page, and the answers to its messages (ready, edit, convert); a request that fails
   * shows its error with its remedy, as a command's failure does.
   *
   * @param document - The document.
   * @param panel - The panel.
   */
  public resolveCustomEditor(document: SpriteDocument, panel: vscode.WebviewPanel): void {
    const roots: vscode.Uri[] = [vscode.Uri.joinPath(this.deps.extensionUri, 'dist', 'webview'), vscode.Uri.joinPath(this.deps.extensionUri, 'media', 'webview')]
    panel.webview.options = { enableScripts: true, localResourceRoots: roots }
    const [script, style] = [vscode.Uri.joinPath(roots[0] ?? this.deps.extensionUri, 'paint.js'), vscode.Uri.joinPath(roots[1] ?? this.deps.extensionUri, 'paint.css')]
    panel.webview.html = SpritePage.render({
      cspSource: panel.webview.cspSource, nonce: WebviewHtml.nonce(),
      script: panel.webview.asWebviewUri(script).toString(), style: panel.webview.asWebviewUri(style).toString()
    })
    this.panels.set(document, panel)
    this.active = document
    panel.onDidChangeViewState(() => { if (panel.active) this.active = document })
    panel.onDidDispose(() => { this.panels.delete(document); if (this.active === document) this.active = null })
    panel.webview.onDidReceiveMessage((message: WebviewMessage) => { void RemedyDialog.guard(async () => this.receive(document, message)) })
  }

  /**
   * Saves the sprite to its file, then runs what follows a save (the export on save).
   *
   * @param document - The document.
   */
  public async saveCustomDocument(document: SpriteDocument): Promise<void> {
    await this.saveCustomDocumentAs(document, document.uri)
    await this.deps.flows.saved(document)
  }

  /**
   * Saves the sprite to another file, in the color depth the file was in (indexed, or RGBA or grayscale).
   *
   * @param document - The document.
   * @param destination - The file to write.
   */
  public async saveCustomDocumentAs(document: SpriteDocument, destination: vscode.Uri): Promise<void> {
    await this.deps.files.save(destination.fsPath, document.sprite, document.depth)
  }

  /**
   * Reads the file again, dropping the unsaved edits, and sends the page the sprite.
   *
   * @param document - The document.
   */
  public async revertCustomDocument(document: SpriteDocument): Promise<void> {
    document.replace(await this.deps.files.open(document.uri.fsPath))
    this.post(document, { kind: 'replace', sprite: document.sprite })
  }

  /**
   * Writes the unsaved sprite where VS Code keeps hot-exit backups.
   *
   * @param document - The document.
   * @param context - Where to write it.
   * @returns The backup; deleting it removes the file.
   */
  public async backupCustomDocument(document: SpriteDocument, context: vscode.CustomDocumentBackupContext): Promise<vscode.CustomDocumentBackup> {
    await this.saveCustomDocumentAs(document, context.destination)
    return { id: context.destination.toString(), delete: (): void => { void vscode.workspace.fs.delete(context.destination).then(undefined, () => undefined) } }
  }

  /**
   * The document of the active Paint editor.
   *
   * @returns The document, or `null` when no Paint editor is active.
   */
  public activeDocument(): SpriteDocument | null {
    return this.active
  }

  /**
   * The open document of a file.
   *
   * @param uri - The file.
   * @returns The document, or `null` when no Paint editor has it open.
   */
  public documentFor(uri: vscode.Uri): SpriteDocument | null {
    return [...this.panels.keys()].find((document: SpriteDocument) => document.uri.toString() === uri.toString()) ?? null
  }

  /**
   * Applies an edit the host makes (an export remembering its settings in the sprite's properties): VS Code records
   * it for undo and the page replays it.
   *
   * @param document - The document.
   * @param edit - The edit.
   */
  public applyHostEdit(document: SpriteDocument, edit: SpriteEdit): void {
    this.record(document, edit)
    this.post(document, { kind: 'applyEdit', edit, direction: 'redo' })
  }

  /**
   * Sends the colors of a palette file to the active editor (the Import Palette… command).
   *
   * @param colors - The colors.
   * @returns `false` when no Paint editor is active.
   */
  public paletteToActive(colors: readonly PaletteColor[]): boolean {
    if (this.active === null) return false
    this.post(this.active, { kind: 'palette', colors })
    return true
  }

  /**
   * Sends every open page its color limits and its Info panel again (the project's `we.paint.json` changed: the
   * shared colors or the export settings).
   */
  public async refreshProject(): Promise<void> {
    for (const document of this.panels.keys()) {
      this.post(document, await this.deps.flows.cells(document.sprite, document.uri))
      this.post(document, await this.deps.flows.info(document.sprite, document.uri))
    }
  }

  private async recheck(): Promise<void> {
    for (const document of this.panels.keys()) {
      if (document.recheck(PaintAccess.refusal(this.deps.projects.byFile(document.uri)))) await this.ready(document)
    }
  }

  private async receive(document: SpriteDocument, message: WebviewMessage): Promise<void> {
    const flows: SpriteFlows = this.deps.flows
    if (message.kind === 'ready') await this.ready(document)
    else if (message.kind === 'edit' && document.editable) this.record(document, message.edit)
    else if (message.kind === 'convert') await flows.convert(document)
    else if (message.kind === 'newSprite') await flows.saveNew(message.sprite, document.uri)
    else if (message.kind === 'exportPalette') await flows.exportPalette(message.colors, document.uri)
    else await this.request(document, message)
  }

  private async request(document: SpriteDocument, message: WebviewMessage): Promise<void> {
    if (message.kind === 'importPalette') {
      const colors: PaletteColor[] | null = await this.deps.flows.importPalette()
      if (colors !== null) this.post(document, { kind: 'palette', colors })
    }
    if (message.kind === 'pickReference') this.postIf(document, await this.deps.flows.pickReference(document.uri))
    if (message.kind === 'exportGif') await this.deps.flows.exportGif(document.sprite, message, document.uri)
    if (message.kind === 'runCommand') await vscode.commands.executeCommand(`warpengine.sprite.${message.command}`)
    if (message.kind === 'viewSwitch') await this.deps.preferences.saveSwitch(message.name, message.on)
    if (message.kind === 'changeExport') {
      await this.deps.flows.changeExport(document.sprite, document.uri)
      this.post(document, await this.deps.flows.info(document.sprite, document.uri))
    }
  }

  private async ready(document: SpriteDocument): Promise<void> {
    this.post(document, this.init(document))
    this.post(document, await this.deps.flows.cells(document.sprite, document.uri))
    this.post(document, await this.deps.flows.info(document.sprite, document.uri))
    this.postIf(document, await this.deps.flows.reference(document.sprite, document.uri))
  }

  private postIf(document: SpriteDocument, message: HostMessage | null): void {
    if (message !== null) this.post(document, message)
  }

  private record(document: SpriteDocument, edit: SpriteEdit): void {
    document.apply(edit)
    if (edit.kind === 'properties' || edit.kind === 'batch') void this.deps.flows.info(document.sprite, document.uri).then((info: InfoMessage) => { this.post(document, info) })
    this.changed.fire({
      document, label: t('Paint edit'),
      undo: (): void => { document.revert(edit); this.post(document, { kind: 'applyEdit', edit, direction: 'undo' }) },
      redo: (): void => { document.apply(edit); this.post(document, { kind: 'applyEdit', edit, direction: 'redo' }) }
    })
  }

  private init(document: SpriteDocument): InitMessage {
    const refusal: Message | null = document.refusal
    const profile: GraphicsDescription | null = PaintAccess.profile(this.deps.projects.byFile(document.uri))
    const fixed: boolean = PaintAccess.paletteFixed(profile, document.sprite)
    return {
      palettes: PalettePresets.choices(profile, document.sprite, fixed), paletteFixed: fixed,
      kind: 'init', sprite: document.sprite, editable: document.editable, convertible: refusal === null && document.sprite.colorMode === 'rgb',
      notice: refusal === null ? null : translate(refusal), texts: SpriteTexts.all(), warnings: document.warnings.map((warning: Message) => translate(warning)),
      view: this.deps.preferences.switches(), prefs: this.deps.preferences.preferences()
    }
  }

  private post(document: SpriteDocument, message: HostMessage): void {
    void this.panels.get(document)?.webview.postMessage(message)
  }
}
