/**
 * The entry of the WarpEngine Paint webview, bundled by esbuild for the browser (`dist/webview/paint.js`): it tells
 * the extension host it is ready for the sprite. The canvas and the panels arrive with the editor.
 *
 * @module
 */
import type { WebviewMessage } from '../../domain/model/paint/sprite-message.model'

/** The part of the VS Code webview API Paint uses. */
interface VsCodeApi {
  /** Sends a message to the extension host. */
  postMessage(message: WebviewMessage): void
}

declare function acquireVsCodeApi(): VsCodeApi

const vscode: VsCodeApi = acquireVsCodeApi()
vscode.postMessage({ kind: 'ready' })
