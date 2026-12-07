/**
 * The tool options of the Paint webview — filled shapes, the ink, pixel-perfect, the symmetry axes, the tiled mode,
 * snapping to the grid, the grids and the checkerboard shown on the canvas — and how they become an ink and a stroke repeat for the domain.
 *
 * @module
 */
import type { PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Ink, InkKind, StrokeRepeat } from '@/domain/model/paint/editor/ink.model'
import type { PixelPoint } from '@/domain/model/paint/editor/pixel-tools.model'
import { PixelValues } from '@/domain/model/paint/sprite/pixel-value.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** The tools. */
export type ToolName = 'pencil' | 'eraser' | 'fill' | 'eyedropper' | 'line' | 'rectangle' | 'ellipse' | 'curve' | 'polygon' | 'contour' | 'select' | 'lasso' | 'wand' | 'move'

/** The options the tools share. */
export interface ToolOptions {
  /** Rectangles, ellipses and polygons filled. */
  filled: boolean
  /** The ink of the pencil and the shapes. */
  ink: InkKind
  /** The dither's share of the primary color, 0–16 sixteenths. */
  ditherLevel: number
  /** The pencil takes back L corners (1-pixel brush). */
  pixelPerfect: boolean
  /** Mirror left ↔ right. */
  mirrorX: boolean
  /** Mirror top ↔ bottom. */
  mirrorY: boolean
  /** Wrap around the left and right edges. */
  tileX: boolean
  /** Wrap around the top and bottom edges. */
  tileY: boolean
  /** Selections, shapes and moves snap to the tile grid. */
  snap: boolean
  /** The pixel grid (at 400% and more) and the tile grid drawn over the canvas. */
  grid: boolean
  /** A checkerboard under the canvas, showing which pixels are transparent. */
  checker: boolean
  /** The project's guides drawn over the canvas. */
  guides: boolean
}

/** Turns the options into what the domain takes. */
export class ToolSettings {
  /**
   * The options a new editor starts with.
   *
   * @returns The options.
   */
  public static defaults(): ToolOptions {
    return { filled: false, ink: 'paint', ditherLevel: 8, pixelPerfect: false, mirrorX: false, mirrorY: false, tileX: false, tileY: false, snap: false, grid: true, checker: false, guides: true }
  }

  /**
   * The ink a stroke paints with.
   *
   * @param options - The options.
   * @param colors - The value painted, the other color, and the shading ramp's ends.
   * @param sprite - The sprite: the shading ramp is the palette entries between the two colors, as pixel values.
   * @returns The ink.
   */
  public static ink(options: ToolOptions, colors: { readonly index: number, readonly other: number, readonly back: boolean }, sprite: Sprite): Ink {
    const ends: number[] = [PixelValues.entryOf(sprite, colors.index), PixelValues.entryOf(sprite, colors.other)]
    const [low, high] = [Math.min(...ends), Math.max(...ends)]
    const ramp: number[] = low < 0 ? [] : Array.from({ length: high - low + 1 }, (_unused: unknown, step: number) => PixelValues.ofEntry(sprite, low + step))
    return { kind: options.ink, index: colors.index, other: colors.other, level: options.ditherLevel, ramp, back: colors.back }
  }

  /**
   * The mirror axes and the wrapping of a stroke on a sprite.
   *
   * @param options - The options.
   * @param sprite - The sprite.
   * @returns The repeat.
   */
  public static repeat(options: ToolOptions, sprite: Sprite): StrokeRepeat {
    return { width: sprite.width, height: sprite.height, mirrorX: options.mirrorX, mirrorY: options.mirrorY, tileX: options.tileX, tileY: options.tileY }
  }

  /**
   * Snaps a drag between two pixels to the grid: the start to the top-left of its cell, the end to the bottom-right of
   * its cell.
   *
   * @param grid - The grid, or `null` (no snapping).
   * @param from - Where the drag started.
   * @param to - Where it is now.
   * @returns The two corners.
   */
  public static snap(grid: PixelRect | null, from: PixelPoint, to: PixelPoint): [PixelPoint, PixelPoint] {
    if (grid === null) return [from, to]
    const cell = (value: number, origin: number, size: number): number => Math.floor((value - origin) / size) * size + origin
    const [left, top] = [Math.min(from.x, to.x), Math.min(from.y, to.y)]
    const [right, bottom] = [Math.max(from.x, to.x), Math.max(from.y, to.y)]
    return [
      { x: cell(left, grid.x, grid.width), y: cell(top, grid.y, grid.height) },
      { x: cell(right, grid.x, grid.width) + grid.width - 1, y: cell(bottom, grid.y, grid.height) + grid.height - 1 }
    ]
  }
}
