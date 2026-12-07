/**
 * Pixel art as text, one character a pixel, for drawing a sprite without the editor (a script, an agent): `.` is
 * see-through, `0`–`9`, `a`–`z`, `A`–`Z` are the palette's colors 0–61 (on a fixed palette the hardware's color
 * numbers: C64 `1` is white), a line `---` starts the next frame, and `#` starts a comment line.
 *
 * @example
 * ```text
 * # a 4×2 sprite, two frames
 * .11.
 * 1..1
 * ---
 * 1..1
 * .11.
 * ```
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** Reads text pixel art into the frames of a sprite. */
export class PixelTexts {
  /**
   * Reads the frames of text pixel art as palette indexes (the sprite's: see-through is 0, color `n` is `n + 1`).
   *
   * @param text - The pixel art.
   * @returns The frames, each the rows of its indexes.
   * @throws {@link domain/model/shared/message.model!DomainError} When a character is not a color, or the frames differ in size.
   */
  public static parse(text: string): number[][][] {
    const frames: string[][] = [[]]
    for (const line of text.split(/\r?\n/)) {
      const trimmed: string = line.trim()
      if (trimmed === '---') frames.push([])
      else if (trimmed !== '' && !trimmed.startsWith('#')) frames[frames.length - 1]?.push(trimmed)
    }
    const parsed: number[][][] = frames.filter((rows: string[]) => rows.length > 0).map((rows: string[]) => rows.map((row: string) => PixelTexts.row(row)))
    PixelTexts.refuseSizes(parsed)
    return parsed
  }

  /**
   * Puts frames into a sprite: one frame each on its first layer, from the top-left corner. A sprite of a fixed
   * canvas (a hardware sprite, a tile) keeps its size; one of any size takes the frames' size.
   *
   * @param sprite - The sprite.
   * @param frames - The frames from {@link PixelTexts.parse}.
   * @param fixedSize - `true` keeps the sprite's canvas.
   * @returns The sprite with the pixels.
   * @throws {@link domain/model/shared/message.model!DomainError} When a color is not in the sprite's palette, or the art is larger than a fixed canvas.
   */
  public static fill(sprite: Sprite, frames: readonly (readonly (readonly number[])[])[], fixedSize: boolean): Sprite {
    const { width, height } = PixelTexts.canvas(sprite, frames, fixedSize)
    const images: PixelImage[] = frames.map((rows: readonly (readonly number[])[]) => PixelTexts.image(rows, { width, height }, sprite.palette.colors.length))
    return {
      ...sprite, width, height,
      frames: images.map((_image: PixelImage, index: number) => ({ duration: sprite.frames[index]?.duration ?? 100 })),
      cels: [images.map((image: PixelImage) => ({ kind: 'image' as const, opacity: 255, image })), ...sprite.cels.slice(1).map(() => images.map(() => null))]
    }
  }

  private static canvas(sprite: Sprite, frames: readonly (readonly (readonly number[])[])[], fixedSize: boolean): { readonly width: number, readonly height: number } {
    const art = PixelTexts.size(frames)
    if (!fixedSize) return art
    if (art.width > sprite.width || art.height > sprite.height) throw new DomainError(msg('The pixel art ({0}×{1}) is larger than the canvas ({2}×{3}).', art.width, art.height, sprite.width, sprite.height))
    return { width: sprite.width, height: sprite.height }
  }

  private static size(frames: readonly (readonly (readonly number[])[])[]): { readonly width: number, readonly height: number } {
    const rows: readonly (readonly number[])[] = frames[0] ?? []
    return { width: rows[0]?.length ?? 0, height: rows.length }
  }

  private static row(row: string): number[] {
    return Array.from(row, (ch: string) => {
      if (ch === '.') return 0
      const value: number = DIGITS.indexOf(ch)
      if (value < 0) throw new DomainError(msg('"{0}" is not a pixel: use . or 0-9, a-z, A-Z.', ch))
      return value + 1
    })
  }

  private static refuseSizes(frames: readonly (readonly number[][])[]): void {
    const [first] = frames
    if (first === undefined) throw new DomainError(msg('The pixel art has no rows.'))
    const width: number = first[0]?.length ?? 0
    const uneven: boolean = frames.some((rows: readonly number[][]) => rows.length !== first.length || rows.some((row: number[]) => row.length !== width))
    if (uneven) throw new DomainError(msg('Every row and every frame of the pixel art has to be the same size.'))
  }

  private static image(rows: readonly (readonly number[])[], size: { readonly width: number, readonly height: number }, colors: number): PixelImage {
    const image: PixelImage = PixelImages.create(size.width, size.height)
    rows.forEach((row: readonly number[], y: number) => {
      row.forEach((index: number, x: number) => {
        if (index >= colors) throw new DomainError(msg('Color {0} is not in the palette.', index - 1))
        PixelImages.set(image, x, y, index)
      })
    })
    return image
  }
}
