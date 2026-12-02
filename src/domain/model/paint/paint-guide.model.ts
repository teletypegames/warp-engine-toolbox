/**
 * The guides of a project's `we.paint.json`: lines and frames Paint draws over the canvas so a game sees its own
 * proportions while drawing — the width one screen shows of a wide background, the rows the game crops — from
 * numbers the project gives, none built into Paint.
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

/** Lines across the canvas at every `every` pixels (`axis` x: vertical lines at x = every, 2·every, …). */
export interface RepeatedGuide {
  /** Tells the guides apart. */
  readonly kind: 'every'
  /** The axis the positions are on. */
  readonly axis: 'x' | 'y'
  /** The distance between the lines in pixels. */
  readonly step: number
  /** The canvas size it is limited to, or `null`. */
  readonly when: GuideCondition | null
}

/** One line across the canvas (`axis` x: a vertical line at x = `at`). */
export interface LineGuide {
  /** Tells the guides apart. */
  readonly kind: 'at'
  /** The axis the position is on. */
  readonly axis: 'x' | 'y'
  /** The position in pixels. */
  readonly at: number
  /** The canvas size it is limited to, or `null`. */
  readonly when: GuideCondition | null
}

/** A frame on the canvas. */
export interface AreaGuide {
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
  /** The canvas size it is limited to, or `null`. */
  readonly when: GuideCondition | null
}

/** A guide Paint draws over the canvas. */
export type PaintGuide = RepeatedGuide | LineGuide | AreaGuide

/** Reads and picks the guides. */
export class PaintGuides {
  /**
   * Reads the `guides` list of `we.paint.json`: `{ "every": 320, "axis": "x" }`, `{ "at": 15, "axis": "y" }`,
   * `{ "area": [x, y, width, height] }`, each with an optional `"when": { "width": …, "height": … }`.
   *
   * @param value - The JSON value.
   * @returns The guides; an entry that is none of the three, or has a number out of range, is left out.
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
    return guides.map((guide: PaintGuide) => {
      const when: Record<string, unknown> = guide.when === null ? {} : { when: guide.when }
      if (guide.kind === 'every') return { every: guide.step, axis: guide.axis, ...when }
      if (guide.kind === 'at') return { at: guide.at, axis: guide.axis, ...when }
      return { area: [guide.x, guide.y, guide.width, guide.height], ...when }
    })
  }

  private static one(entry: unknown): PaintGuide[] {
    if (typeof entry !== 'object' || entry === null) return []
    const item: Record<string, unknown> = entry as Record<string, unknown>
    const when: GuideCondition | null = PaintGuides.when(item['when'])
    const line: PaintGuide | null = PaintGuides.line(item, when)
    if (line !== null) return [line]
    const area: readonly [number, number, number, number] | null = PaintGuides.area(item['area'])
    return area === null ? [] : [{ kind: 'area', x: area[0], y: area[1], width: area[2], height: area[3], when }]
  }

  private static line(item: Record<string, unknown>, when: GuideCondition | null): PaintGuide | null {
    const axis: unknown = item['axis']
    if (axis !== 'x' && axis !== 'y') return null
    const [every, at] = [item['every'], item['at']]
    if (PaintGuides.count(every, 1)) return { kind: 'every', axis, step: every as number, when }
    return PaintGuides.count(at, 0) ? { kind: 'at', axis, at: at as number, when } : null
  }

  private static area(value: unknown): readonly [number, number, number, number] | null {
    if (!Array.isArray(value) || value.length !== 4) return null
    return value.every((part: unknown, at: number) => PaintGuides.count(part, at < 2 ? 0 : 1)) ? (value as [number, number, number, number]) : null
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
