/**
 * The guides of a project's `we.paint.json`: lines and frames Paint draws over the canvas so a game sees its own
 * proportions while drawing — the width one screen shows of a wide background, the rows the game crops, a
 * perspective grid — from numbers the project gives, none built into Paint.
 *
 * @module
 */

/** The canvas size a guide is limited to; a size left out matches any. */
export interface GuideCondition {
  /** The canvas width the guide shows on. */
  readonly width?: number
  /** The canvas height the guide shows on. */
  readonly height?: number
}

/** What every guide has besides its shape. */
export interface GuideLook {
  /** The canvas size it is limited to, or `null`. */
  readonly when: GuideCondition | null
  /** Its color as `#rrggbb`, or `null` for the default amber. */
  readonly color: string | null
}

/** Lines across the canvas at every `step` pixels (`axis` x: vertical lines at x = step, 2·step, …). */
export interface RepeatedGuide extends GuideLook {
  /** Tells the guides apart. */
  readonly kind: 'every'
  /** The axis the positions are on. */
  readonly axis: 'x' | 'y'
  /** The distance between the lines in pixels. */
  readonly step: number
}

/** One line across the canvas (`axis` x: a vertical line at x = `at`). */
export interface LineGuide extends GuideLook {
  /** Tells the guides apart. */
  readonly kind: 'at'
  /** The axis the position is on. */
  readonly axis: 'x' | 'y'
  /** The position in pixels. */
  readonly at: number
}

/** A segment between two points, in any direction (a diagonal, a line to a vanishing point). */
export interface SegmentGuide extends GuideLook {
  /** Tells the guides apart. */
  readonly kind: 'line'
  /** The first point's x in pixels. */
  readonly x1: number
  /** The first point's y in pixels. */
  readonly y1: number
  /** The second point's x in pixels. */
  readonly x2: number
  /** The second point's y in pixels. */
  readonly y2: number
}

/** A frame on the canvas. */
export interface AreaGuide extends GuideLook {
  /** Tells the guides apart. */
  readonly kind: 'area'
  /** Its left edge in pixels. */
  readonly x: number
  /** Its top edge in pixels. */
  readonly y: number
  /** Its width in pixels. */
  readonly width: number
  /** Its height in pixels. */
  readonly height: number
}

/** A guide Paint draws over the canvas. */
export type PaintGuide = RepeatedGuide | LineGuide | SegmentGuide | AreaGuide

type Four = readonly [number, number, number, number]

/** Reads and picks the guides. */
export class PaintGuides {
  /**
   * Reads the `guides` list of `we.paint.json`: `{ "every": 320, "axis": "x" }`, `{ "at": 15, "axis": "y" }`,
   * `{ "line": [x1, y1, x2, y2] }`, `{ "area": [x, y, width, height] }`, each with an optional
   * `"when": { "width": …, "height": … }` and `"color": "#rrggbb"`.
   *
   * @param value - The JSON value.
   * @returns The guides; an entry that is none of the four, or has a number out of range, is left out.
   */
  public static parse(value: unknown): PaintGuide[] {
    return Array.isArray(value) ? value.flatMap((entry: unknown) => PaintGuides.one(entry)) : []
  }

  /**
   * The guides of a canvas size.
   *
   * @param guides - Every guide.
   * @param width - The canvas width.
   * @param height - The canvas height.
   * @returns The guides with no condition and those whose condition the size meets.
   */
  public static on(guides: readonly PaintGuide[], width: number, height: number): PaintGuide[] {
    return guides.filter((guide: PaintGuide) => guide.when === null || ((guide.when.width ?? width) === width && (guide.when.height ?? height) === height))
  }

  /**
   * Writes guides back as `we.paint.json` keeps them.
   *
   * @param guides - The guides.
   * @returns The JSON values.
   */
  public static serialize(guides: readonly PaintGuide[]): unknown[] {
    return guides.map((guide: PaintGuide) => ({ ...PaintGuides.shape(guide), ...(guide.when === null ? {} : { when: guide.when }), ...(guide.color === null ? {} : { color: guide.color }) }))
  }

  private static shape(guide: PaintGuide): Record<string, unknown> {
    if (guide.kind === 'every') return { every: guide.step, axis: guide.axis }
    if (guide.kind === 'at') return { at: guide.at, axis: guide.axis }
    if (guide.kind === 'line') return { line: [guide.x1, guide.y1, guide.x2, guide.y2] }
    return { area: [guide.x, guide.y, guide.width, guide.height] }
  }

  private static one(entry: unknown): PaintGuide[] {
    if (typeof entry !== 'object' || entry === null) return []
    const item: Record<string, unknown> = entry as Record<string, unknown>
    const color: unknown = item['color']
    const look: GuideLook = { when: PaintGuides.when(item['when']), color: typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : null }
    const shaped: PaintGuide | null = PaintGuides.line(item, look) ?? PaintGuides.boxed(item, look)
    return shaped === null ? [] : [shaped]
  }

  private static line(item: Record<string, unknown>, look: GuideLook): PaintGuide | null {
    const axis: unknown = item['axis']
    if (axis !== 'x' && axis !== 'y') return null
    const [every, at] = [item['every'], item['at']]
    if (PaintGuides.count(every, 1)) return { kind: 'every', axis, step: every as number, ...look }
    return PaintGuides.count(at, 0) ? { kind: 'at', axis, at: at as number, ...look } : null
  }

  private static boxed(item: Record<string, unknown>, look: GuideLook): PaintGuide | null {
    const segment: Four | null = PaintGuides.four(item['line'], [0, 0, 0, 0])
    if (segment !== null) return { kind: 'line', x1: segment[0], y1: segment[1], x2: segment[2], y2: segment[3], ...look }
    const area: Four | null = PaintGuides.four(item['area'], [0, 0, 1, 1])
    return area === null ? null : { kind: 'area', x: area[0], y: area[1], width: area[2], height: area[3], ...look }
  }

  private static four(value: unknown, minimum: Four): Four | null {
    if (!Array.isArray(value) || value.length !== 4) return null
    return value.every((part: unknown, at: number) => PaintGuides.count(part, minimum[at] ?? 0)) ? (value as unknown as Four) : null
  }

  private static when(value: unknown): GuideCondition | null {
    if (typeof value !== 'object' || value === null) return null
    const item: Record<string, unknown> = value as Record<string, unknown>
    const [width, height] = [item['width'], item['height']]
    return {
      ...(PaintGuides.count(width, 1) ? { width: width as number } : {}),
      ...(PaintGuides.count(height, 1) ? { height: height as number } : {})
    }
  }

  private static count(value: unknown, minimum: number): boolean {
    return typeof value === 'number' && Number.isInteger(value) && value >= minimum
  }
}
