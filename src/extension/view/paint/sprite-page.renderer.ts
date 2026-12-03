/**
 * The HTML of the WarpEngine Paint editor and the translated texts its script shows.
 *
 * @packageDocumentation
 */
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
   * Writes the page: the containers the script fills — context bar, tools, canvas, side panels, timeline, status bar — its style and its script.
   *
   * @param assets - The style, the script, the CSP source and the nonce.
   * @returns The HTML, with a Content Security Policy that runs only the page's own script and allows `blob:` images.
   */
  public static render(assets: SpritePageAssets): string {
    return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${assets.cspSource} blob: data:; style-src ${assets.cspSource}; script-src 'nonce-${assets.nonce}'">
<link rel="stylesheet" href="${assets.style}"></head><body>
<div class="app">
<div id="notice" class="notice" hidden></div>
<header id="context" class="context"></header>
<nav id="tools" class="tools"></nav>
<section id="stage" class="stage"><canvas id="canvas"></canvas></section>
<aside class="side"><section id="colors" class="panel colors"></section><section id="palette" class="panel"></section><section id="layers" class="panel layers"></section><section id="preview" class="panel"></section><section id="info" class="panel"></section></aside>
<section id="timeline" class="timeline"></section>
<footer id="status" class="status"></footer>
</div>
<script nonce="${assets.nonce}" src="${assets.script}"></script>
</body></html>`
  }
}
