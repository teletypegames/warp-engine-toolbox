/**
 * The HTML of the WarpEngine Paint editor and the translated texts its script shows.
 *
 * @packageDocumentation
 */
import { t } from '../../ui/shared/l10n'

/** Where the page finds its assets and what its scripts may run with. */
export interface SpritePageAssets {
  /** The webview's `cspSource`. */
  readonly cspSource: string
  /** The nonce of the page's script. */
  readonly nonce: string
  /** The webview URI of the style sheet. */
  readonly style: string
  /** The webview URI of the script. */
  readonly script: string
}

/** Writes the editor page. */
export class SpritePage {
  /**
   * Writes the page: the containers the script fills, its style and its script.
   *
   * @param assets - The style, the script, the CSP source and the nonce.
   * @returns The HTML, with a Content Security Policy that runs only the page's own script and allows `blob:` images.
   */
  public static render(assets: SpritePageAssets): string {
    return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${assets.cspSource} blob: data:; style-src ${assets.cspSource}; script-src 'nonce-${assets.nonce}'">
<link rel="stylesheet" href="${assets.style}"></head><body>
<div id="notice" class="notice" hidden></div>
<header id="toolbar" class="toolbar"></header>
<main class="main"><section id="stage" class="stage"><canvas id="canvas"></canvas></section>
<aside class="side"><section id="palette" class="panel"></section><section id="layers" class="panel"></section></aside></main>
<footer id="frames" class="frames"></footer>
<script nonce="${assets.nonce}" src="${assets.script}"></script>
</body></html>`
  }

  /**
   * The texts of the editor in the editor's language, by their English text.
   *
   * @returns The translations.
   */
  public static texts(): Record<string, string> {
    return {
      'Pencil': t('Pencil'), 'Eraser': t('Eraser'), 'Fill': t('Fill'), 'Eyedropper': t('Eyedropper'),
      'Brush': t('Brush'), 'Square': t('Square'), 'Round': t('Round'), 'Zoom': t('Zoom'),
      'Palette': t('Palette'), 'Layers': t('Layers'), 'New layer': t('New layer'), 'Delete layer': t('Delete layer'),
      'Move up': t('Move up'), 'Move down': t('Move down'), 'Rename': t('Rename'), 'Visible': t('Visible'),
      'Locked': t('Locked'), 'Opacity': t('Opacity'), 'Frames': t('Frames'), 'New frame': t('New frame'),
      'Duplicate frame': t('Duplicate frame'), 'Delete frame': t('Delete frame'), 'Duration (ms)': t('Duration (ms)'), 'Layer name': t('Layer name'),
      'Convert to the project palette…': t('Convert to the project palette…'), 'Not kept when saved:': t('Not kept when saved:'), 'Read only': t('Read only')
    }
  }
}
