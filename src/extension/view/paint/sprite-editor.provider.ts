/**
 * The WarpEngine Paint custom editor of `.aseprite` and `.ase` files: the webview draws, the host keeps the sprite
 * in step with the same edits, so VS Code's undo, redo, save, revert and hot exit work as for any file.
 *
 * @packageDocumentation
 */
import * as vscode from 'vscode'
import { PaintAccess } from '../../../domain/model/paint/paint-access.model'
import type { AsepriteFile } from '../../../domain/model/paint/aseprite-reader.model'
import type { HostMessage, InitMessage, WebviewMessage } from '../../../domain/model/paint/sprite-message.model'
import type { SpriteEdit } from '../../../domain/model/paint/sprite-edit.model'
import type { Sprite } from '../../../domain/model/paint/sprite.model'
import type { Message } from '../../../domain/model/shared/message.model'
import type { SpriteFileService } from '../../../domain/service/paint/sprite-file.service'
import { t, translate } from '../../ui/shared/l10n'
import type { ProjectRegistry } from '../../workspace/project/project.registry'
import { WebviewHtml } from '../shared/webview.html'
import { SpriteDocument } from './sprite.document'
import { SpritePage } from './sprite-page.renderer'
import { SpriteTexts } from './sprite-texts'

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
  /** Converts a true-color file into a new indexed one when the page asks. */
  readonly convert: (document: SpriteDocument) => Promise<void>
  /** Saves a sprite the page made (New Sprite from Selection) into a new file and opens it. */
  readonly saveNew: (sprite: Sprite, near: vscode.Uri) => Promise<void>
}

/** The Paint editor provider. */
export class SpriteEditorProvider implements vscode.CustomEditorProvider<SpriteDocument> {
  private readonly changed: vscode.EventEmitter<vscode.CustomDocumentEditEvent<SpriteDocument>> = new vscode.EventEmitter<vscode.CustomDocumentEditEvent<SpriteDocument>>()
  /** Fires for every edit, with its undo and redo; VS Code marks the file dirty and records the step. */
  public readonly onDidChangeCustomDocument: vscode.Event<vscode.CustomDocumentEditEvent<SpriteDocument>> = this.changed.event
  private readonly panels: Map<SpriteDocument, vscode.WebviewPanel> = new Map<SpriteDocument, vscode.WebviewPanel>()

  /**
   * Creates the provider.
   *
   * @param deps - The extension folder, the file service, the projects and the conversion flow.
   */
  public constructor(private readonly deps: SpriteEditorDependencies) {}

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
   * Fills the editor panel: the page, and the answers to its messages (ready, edit, convert).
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
    panel.onDidDispose(() => { this.panels.delete(document) })
    panel.webview.onDidReceiveMessage((message: WebviewMessage) => { void this.receive(document, message) })
  }

  /**
   * Saves the sprite to its file.
   *
   * @param document - The document.
   */
  public async saveCustomDocument(document: SpriteDocument): Promise<void> {
    await this.saveCustomDocumentAs(document, document.uri)
  }

  /**
   * Saves the sprite to another file (an indexed Aseprite file).
   *
   * @param document - The document.
   * @param destination - The file to write.
   */
  public async saveCustomDocumentAs(document: SpriteDocument, destination: vscode.Uri): Promise<void> {
    if (document.sprite !== null) await this.deps.files.save(destination.fsPath, document.sprite)
  }

  /**
   * Reads the file again, dropping the unsaved edits, and sends the page the sprite.
   *
   * @param document - The document.
   */
  public async revertCustomDocument(document: SpriteDocument): Promise<void> {
    document.replace(await this.deps.files.open(document.uri.fsPath))
    if (document.sprite !== null) this.post(document, { kind: 'replace', sprite: document.sprite })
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

  private async receive(document: SpriteDocument, message: WebviewMessage): Promise<void> {
    if (message.kind === 'ready') this.post(document, this.init(document))
    if (message.kind === 'edit' && document.editable) this.record(document, message.edit)
    if (message.kind === 'convert') await this.deps.convert(document)
    if (message.kind === 'newSprite') await this.deps.saveNew(message.sprite, document.uri)
  }

  private record(document: SpriteDocument, edit: SpriteEdit): void {
    document.apply(edit)
    this.changed.fire({
      document, label: t('Paint edit'),
      undo: (): void => { document.revert(edit); this.post(document, { kind: 'applyEdit', edit, direction: 'undo' }) },
      redo: (): void => { document.apply(edit); this.post(document, { kind: 'applyEdit', edit, direction: 'redo' }) }
    })
  }

  private init(document: SpriteDocument): InitMessage {
    const refusal: Message | null = document.refusal
    return {
      kind: 'init', sprite: document.sprite, editable: document.editable, convertible: refusal === null && document.trueColor !== null,
      notice: refusal === null ? null : translate(refusal), texts: SpriteTexts.all(), warnings: document.warnings.map((warning: Message) => translate(warning))
    }
  }

  private post(document: SpriteDocument, message: HostMessage): void {
    void this.panels.get(document)?.webview.postMessage(message)
  }
}
