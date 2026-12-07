/**
 * The entry of the WarpEngine Paint webview, bundled by esbuild for the browser (`dist/webview/paint.js`): it builds
 * the context bar, the tool bar, the canvas, the side panels (colors, palette, preview, info), the timeline and the status bar, tells the extension host it is ready, and follows the host's messages (the sprite, VS
 * Code's undo and redo, a revert).
 *
 * @module
 */
import type { CellsMessage, HostMessage, InitMessage, PaintPreferences, PaletteMessage, ReferenceMessage, WebviewMessage } from '@/domain/model/paint/editor/sprite-message.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import { ActionKeys } from '@/webview/paint/actions.view'
import { CanvasView } from '@/webview/paint/canvas/canvas.view'
import { ColorsPanel } from '@/webview/paint/panels/colors.panel'
import { ContextBar } from '@/webview/paint/panels/context.bar'
import { byId, element } from '@/webview/paint/dom'
import { EditorState } from '@/webview/paint/editor.state'
import { InfoPanel } from '@/webview/paint/panels/info.panel'
import { LayersPanel } from '@/webview/paint/panels/layers.panel'
import { PalettePanel } from '@/webview/paint/panels/palette.panel'
import { PreviewPanel } from '@/webview/paint/panels/preview.panel'
import { StatusBar } from '@/webview/paint/panels/status.bar'
import { TimelinePanel } from '@/webview/paint/timeline/timeline.panel'
import { ToolsBar } from '@/webview/paint/panels/tools.bar'
import { Tooltip } from '@/webview/paint/tooltip'

/** The part of the VS Code webview API Paint uses. */
interface VsCodeApi {
  /** Sends a message to the extension host. */
  postMessage(message: WebviewMessage): void
}

declare function acquireVsCodeApi(): VsCodeApi

const vscode: VsCodeApi = acquireVsCodeApi()
const state: EditorState = new EditorState((message: WebviewMessage) => { vscode.postMessage(message) })
const canvasElement: HTMLElement = byId('canvas')
if (!(canvasElement instanceof HTMLCanvasElement)) throw new Error('#canvas is not a canvas.')
const status: StatusBar = new StatusBar(state, byId('status'))
const canvas: CanvasView = new CanvasView(state, byId('stage'), canvasElement, () => { status.draw() })
const cancel = (): void => { canvas.cancel() }
const palette: PalettePanel = new PalettePanel(state, byId('palette'))
const info: InfoPanel = new InfoPanel(state, byId('info'))
const views: { draw(): void }[] = [
  canvas, new ContextBar(state, byId('context')), new ToolsBar(state, byId('tools'), cancel), new ColorsPanel(state, byId('colors')), palette,
  new LayersPanel(state, byId('layers')), new PreviewPanel(state, byId('preview')), info, new TimelinePanel(state, byId('timeline')), status,
  { draw: (): void => { document.querySelector('.app')?.classList.toggle('still', !state.animation.timeline) } }
]
new ActionKeys(state, cancel)
const tooltip: Tooltip = new Tooltip(document.body)
state.onChange(() => { for (const view of views) view.draw() })

function look(prefs: PaintPreferences): void {
  const app: HTMLElement | null = document.querySelector('.app')
  app?.classList.toggle('side-left', prefs.sidePanel === 'left')
  document.documentElement.style.setProperty('--swatch', `${String(prefs.swatchSize)}px`)
  if (prefs.canvasBackground !== '') byId('stage').style.backgroundColor = prefs.canvasBackground
}

function notice(init: InitMessage): void {
  const box: HTMLElement = byId('notice')
  const lines: HTMLElement[] = [
    ...(init.notice === null ? [] : [element('p', { text: init.notice })]),
    ...(init.sprite !== null && !init.editable ? [element('p', { className: 'muted', text: state.text('Read only') })] : []),
    ...(init.warnings.length === 0 ? [] : [element('p', { text: state.text('Not kept when saved:') }), element('ul', {}, init.warnings.map((warning: string) => element('li', { text: warning })))])
  ]
  box.replaceChildren(...lines)
  box.hidden = lines.length === 0
}

window.addEventListener('message', (event: MessageEvent<HostMessage>) => {
  const message: HostMessage = event.data
  if (message.kind === 'init') {
    tooltip.delayMs = message.prefs.tooltipDelayMs
    look(message.prefs)
    state.load(message)
    notice(message)
  } else if (message.kind === 'applyEdit') state.replay(message.edit, message.direction)
  else if (message.kind === 'replace') state.replace(message.sprite)
  else if (message.kind === 'info') info.show(message)
  else received(message)
})

function received(message: PaletteMessage | ReferenceMessage | CellsMessage): void {
  const sprite: Sprite | null = state.sprite
  if (sprite === null) return
  if (message.kind === 'cells') {
    state.cellRule = message.rule
    state.shared = { slots: message.slots, hint: message.hint }
    state.guides = message.guides
    state.changed()
    return
  }
  if (message.kind === 'palette') {
    palette.paletteTools.imported(sprite, message.colors)
    return
  }
  const image: HTMLImageElement = new Image()
  image.addEventListener('load', () => { state.changed() })
  image.src = URL.createObjectURL(new Blob([message.bytes.slice().buffer], { type: message.mediaType }))
  state.reference = image
  if (message.path !== null) palette.paletteTools.reference(sprite, message.path)
}

vscode.postMessage({ kind: 'ready' })
