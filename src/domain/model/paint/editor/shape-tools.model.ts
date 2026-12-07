/**
 * The shapes of WarpEngine Paint as pixel lists: rectangle and ellipse (outline or filled), a cubic Bézier curve,
 * and a polygon (outline or filled, which is also the filled contour of a freehand stroke).
 *
 * @module
 */
import { PixelTools } from '@/domain/model/paint/editor/pixel-tools.model'
import type { PixelPoint } from '@/domain/model/paint/editor/pixel-tools.model'

/** Computes the pixels of shapes. */
export class ShapeTools {
  /**
   * The pixels of a rectangle between two corners.
   *
   * @param a - One corner.
   * @param b - The opposite corner.
   * @param filled - `true` for the inside too.
   * @returns The pixels.
   */
  public static rectangle(a: PixelPoint, b: PixelPoint, filled: boolean): PixelPoint[] {
    const [left, right, top, bottom] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)]
    const points: PixelPoint[] = []
    for (let y: number = top; y <= bottom; y++) {
      for (let x: number = left; x <= right; x++) {
        if (filled || x === left || x === right || y === top || y === bottom) points.push({ x, y })
      }
    }
    return points
  }

  /**
   * The pixels of the ellipse inside the rectangle of two corners.
   *
   * @param a - One corner of the bounding box.
   * @param b - The opposite corner.
   * @param filled - `true` for the inside too.
   * @returns The pixels.
   */
  public static ellipse(a: PixelPoint, b: PixelPoint, filled: boolean): PixelPoint[] {
    const box: { left: number, top: number, width: number, height: number } = { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), width: Math.abs(a.x - b.x) + 1, height: Math.abs(a.y - b.y) + 1 }
    const rows: [number, number][] = Array.from({ length: box.height }, (_unused: unknown, row: number) => ShapeTools.ellipseRow(box.width, box.height, row))
    const points: PixelPoint[] = []
    rows.forEach(([from, to]: [number, number], row: number) => {
      const neighbours: [number, number][] = [rows[row - 1] ?? [from, to], rows[row + 1] ?? [from, to]]
      for (let x: number = from; x <= to; x++) {
        if (filled || ShapeTools.onEdge(x, [from, to], neighbours)) points.push({ x: box.left + x, y: box.top + row })
      }
    })
    return points
  }

  /**
   * The pixels of a cubic Bézier curve.
   *
   * @param ends - The start and the end.
   * @param controls - The two control points.
   * @returns The pixels, joined by lines so the curve has no gaps.
   */
  public static curve(ends: readonly [PixelPoint, PixelPoint], controls: readonly [PixelPoint, PixelPoint]): PixelPoint[] {
    const [p0, p3] = ends
    const [p1, p2] = controls
    const steps: number = Math.max(8, Math.ceil(Math.hypot(p3.x - p0.x, p3.y - p0.y) + Math.hypot(p1.x - p0.x, p1.y - p0.y) + Math.hypot(p2.x - p3.x, p2.y - p3.y)))
    const at = (t: number, values: readonly [number, number, number, number]): number =>
      Math.round((1 - t) ** 3 * values[0] + 3 * (1 - t) ** 2 * t * values[1] + 3 * (1 - t) * t ** 2 * values[2] + t ** 3 * values[3])
    const samples: PixelPoint[] = Array.from({ length: steps + 1 }, (_unused: unknown, step: number) => {
      const t: number = step / steps
      return { x: at(t, [p0.x, p1.x, p2.x, p3.x]), y: at(t, [p0.y, p1.y, p2.y, p3.y]) }
    })
    return ShapeTools.polyline(samples)
  }

  /**
   * The pixels of a polygon: its edges, and with `filled` its inside (even-odd scanlines).
   *
   * @param corners - The corners, in order; the last joins the first.
   * @param filled - `true` for the inside too.
   * @returns The pixels.
   */
  public static polygon(corners: readonly PixelPoint[], filled: boolean): PixelPoint[] {
    const first: PixelPoint | undefined = corners[0]
    if (first === undefined) return []
    const edges: PixelPoint[] = ShapeTools.polyline([...corners, first])
    return filled ? [...edges, ...ShapeTools.inside(corners)] : edges
  }

  /**
   * Tells whether a point is inside a polygon (even-odd rule, pixel centres).
   *
   * @param point - The point.
   * @param corners - The polygon's corners.
   * @returns `true` when inside.
   */
  public static contains(point: PixelPoint, corners: readonly PixelPoint[]): boolean {
    const [x, y] = [point.x + 0.5, point.y + 0.5]
    let inside = false
    corners.forEach((corner: PixelPoint, index: number) => {
      const previous: PixelPoint = corners[(index + corners.length - 1) % corners.length] ?? corner
      if ((corner.y > y) !== (previous.y > y) && x < ((previous.x - corner.x) * (y - corner.y)) / (previous.y - corner.y) + corner.x) inside = !inside
    })
    return inside
  }

  /**
   * The pixels of lines through points.
   *
   * @param points - The points, in order.
   * @returns The pixels, each joint once.
   */
  public static polyline(points: readonly PixelPoint[]): PixelPoint[] {
    return points.flatMap((point: PixelPoint, index: number) => {
      const next: PixelPoint | undefined = points[index + 1]
      return next === undefined ? (index === 0 ? [point] : []) : PixelTools.line(point, next).slice(index === 0 ? 0 : 1)
    })
  }

  private static inside(corners: readonly PixelPoint[]): PixelPoint[] {
    const xs: number[] = corners.map((corner: PixelPoint) => corner.x)
    const ys: number[] = corners.map((corner: PixelPoint) => corner.y)
    const points: PixelPoint[] = []
    for (let y: number = Math.min(...ys); y <= Math.max(...ys); y++) {
      for (let x: number = Math.min(...xs); x <= Math.max(...xs); x++) {
        if (ShapeTools.contains({ x, y }, corners)) points.push({ x, y })
      }
    }
    return points
  }

  private static ellipseRow(width: number, height: number, row: number): [number, number] {
    const [rx, ry] = [width / 2, height / 2]
    const dy: number = (row + 0.5 - ry) / ry
    const half: number = rx * Math.sqrt(Math.max(0, 1 - dy * dy))
    const from: number = Math.max(0, Math.round(rx - half))
    return [from, Math.min(width - 1, Math.max(from, Math.round(rx + half) - 1))]
  }

  private static onEdge(x: number, row: [number, number], neighbours: readonly [number, number][]): boolean {
    return x === row[0] || x === row[1] || neighbours.some(([from, to]: [number, number]) => x < from || x > to)
  }
}
