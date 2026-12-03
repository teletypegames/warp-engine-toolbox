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
  /** The tooltip, shown by {@link webview/paint/tooltip!Tooltip} (kept as `data-tip`, not as `title`). */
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
  Object.assign(created, Object.fromEntries(Object.entries({ className: options.className, textContent: options.text }).filter(([, value]) => value !== undefined)))
  if (options.title !== undefined) created.dataset['tip'] = options.title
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

/** What {@link iconButton} draws. */
export interface IconButtonOptions {
  /** The icon's name (`media/webview/icons/<name>.svg`). */
  readonly icon: string
  /** The tooltip: the name and, where there is one, the key. */
  readonly title: string
  /** `true` draws it pressed (the active tool, an option that is on). */
  readonly active?: boolean
  /** `true` greys it out. */
  readonly disabled?: boolean
  /** The click handler. */
  readonly onClick: (event: MouseEvent) => void
}

/**
 * An icon of the Paint icon set.
 *
 * @param name - The icon's name.
 * @returns The element (colored by the text color).
 */
export function icon(name: string): HTMLElement {
  return element('span', { className: `icon i-${name}`, attributes: { 'aria-hidden': 'true' } })
}

/**
 * A square button with an icon and a tooltip.
 *
 * @param options - The icon, the tooltip, the state and the click handler.
 * @returns The button.
 */
export function iconButton(options: IconButtonOptions): HTMLButtonElement {
  const button: HTMLButtonElement = element('button', { className: options.active === true ? 'ib active' : 'ib', title: options.title, attributes: { 'aria-label': options.title.split('\n')[0] ?? options.title }, onClick: options.onClick }, [icon(options.icon)])
  button.disabled = options.disabled === true
  return button
}
