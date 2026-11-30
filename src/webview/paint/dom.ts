/**
 * Small DOM helpers of the Paint webview: creating elements without HTML strings.
 *
 * @module
 */
/** The attributes and handlers of {@link element}. */
export interface ElementOptions {
  /** The class names. */
  readonly className?: string
  /** The text content. */
  readonly text?: string
  /** The tooltip. */
  readonly title?: string
  /** Attributes set with `setAttribute`. */
  readonly attributes?: Readonly<Record<string, string>>
  /** The click handler. */
  readonly onClick?: (event: MouseEvent) => void
}

/**
 * Creates an element.
 *
 * @param tag - The tag name.
 * @param options - Classes, text, title, attributes and the click handler.
 * @param children - The child nodes.
 * @returns The element.
 */
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, options: ElementOptions = {}, children: readonly Node[] = []): HTMLElementTagNameMap[K] {
  const created: HTMLElementTagNameMap[K] = document.createElement(tag)
  Object.assign(created, Object.fromEntries(Object.entries({ className: options.className, textContent: options.text, title: options.title }).filter(([, value]) => value !== undefined)))
  for (const [name, value] of Object.entries(options.attributes ?? {})) created.setAttribute(name, value)
  const onClick: ((event: MouseEvent) => void) | undefined = options.onClick
  const target: HTMLElement = created
  if (onClick !== undefined) target.addEventListener('click', onClick)
  created.append(...children)
  return created
}

/**
 * Finds an element of the page by id.
 *
 * @param id - The id.
 * @returns The element.
 * @throws When the page has no such element.
 */
export function byId(id: string): HTMLElement {
  const found: HTMLElement | null = document.getElementById(id)
  if (found === null) throw new Error(`The page has no #${id}.`)
  return found
}

/**
 * Formats a palette color as a CSS color.
 *
 * @param color - Red, green, blue and alpha, 0–255.
 * @param color.red - Red.
 * @param color.green - Green.
 * @param color.blue - Blue.
 * @param color.alpha - Alpha.
 * @returns An `rgba(…)` value.
 */
export function cssColor(color: { readonly red: number, readonly green: number, readonly blue: number, readonly alpha: number }): string {
  return `rgba(${String(color.red)}, ${String(color.green)}, ${String(color.blue)}, ${String(color.alpha / 255)})`
}
