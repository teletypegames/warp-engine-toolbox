/**
 * The tooltips of the Paint webview: what a control is, its key and what it does, shown in a box of the page's own
 * when the pointer rests on an element with a `data-tip` (the webview does not show the browser's `title` reliably).
 *
 * @module
 */

/** Something that gives a text in the editor's language by its English text. */
export interface TipTexts {
  /**
   * A text in the editor's language.
   *
   * @param english - The English text.
   * @returns The translation, or the English text.
   */
  text(english: string): string
}

const GAP = 6

/**
 * The tooltip of a control: its name, its key in brackets, and on the next line what it does (the text keyed
 * `hint:<label>`, left out when there is none).
 *
 * @param texts - The editor's texts.
 * @param label - The control's English name.
 * @param key - The key that does the same, or nothing.
 * @returns The tooltip.
 */
export function tip(texts: TipTexts, label: string, key?: string): string {
  const name: string = key === undefined ? texts.text(label) : `${texts.text(label)} (${key})`
  const hint: string = texts.text(`hint:${label}`)
  return hint === `hint:${label}` ? name : `${name}\n${hint}`
}

/** Shows the `data-tip` of the element under the pointer after a short rest, and hides it when the pointer moves on. */
export class Tooltip {
  /** How long the pointer rests before the tooltip shows, in milliseconds; `0` shows none. */
  public delayMs: number
  private readonly box: HTMLElement
  private timer: ReturnType<typeof setTimeout> | null
  private target: HTMLElement | null

  /**
   * Creates the tooltip box in the page and listens to the pointer.
   *
   * @param root - The element the box goes into (the body).
   */
  public constructor(root: HTMLElement) {
    this.box = document.createElement('div')
    this.box.className = 'tooltip'
    this.box.hidden = true
    this.box.setAttribute('role', 'tooltip')
    root.append(this.box)
    this.timer = null
    this.target = null
    this.delayMs = 350
    document.addEventListener('pointerover', (event: PointerEvent) => { this.over(event.target) })
    for (const name of ['pointerdown', 'keydown', 'wheel', 'blur'] as const) window.addEventListener(name, () => { this.hide() }, true)
  }

  private over(node: EventTarget | null): void {
    const found: HTMLElement | null = node instanceof Element ? node.closest<HTMLElement>('[data-tip]') : null
    if (found === this.target) return
    this.hide()
    this.target = found
    if (found !== null && this.delayMs > 0) this.timer = setTimeout(() => { this.show(found) }, this.delayMs)
  }

  private show(target: HTMLElement): void {
    const text: string | undefined = target.dataset['tip']
    if (text === undefined || text === '' || !target.isConnected) return
    this.box.textContent = text
    this.box.hidden = false
    const at: DOMRect = target.getBoundingClientRect()
    const size: DOMRect = this.box.getBoundingClientRect()
    const below: boolean = at.bottom + GAP + size.height <= window.innerHeight
    this.box.style.left = `${String(Math.max(GAP, Math.min(at.left, window.innerWidth - size.width - GAP)))}px`
    this.box.style.top = `${String(below ? at.bottom + GAP : Math.max(GAP, at.top - GAP - size.height))}px`
  }

  private hide(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    this.target = null
    this.box.hidden = true
  }
}
