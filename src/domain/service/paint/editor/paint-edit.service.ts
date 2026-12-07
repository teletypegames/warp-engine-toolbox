/**
 * The image edits of `warpengine-paint edit` on a sprite file: Remove Background, Trim, Sprite Size and Canvas Size,
 * in that order, with the same code the editor runs, the file written back.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { SpriteEdits } from '@/domain/model/paint/sprite/sprite-edits.model'
import { SpriteOps } from '@/domain/model/paint/editor/sprite-ops.model'
import { SpriteReshape } from '@/domain/model/paint/editor/sprite-reshape.model'
import type { AsepriteFile } from '@/domain/model/paint/file/aseprite-reader.model'
import type { GraphicsDescription } from '@/domain/model/host/graphics-description.model'
import type { SpriteEdit } from '@/domain/model/paint/sprite/sprite-edit.model'
import type { SpriteSize } from '@/domain/model/paint/editor/sprite-reshape.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'

/** A new size in pixels. */
export interface PixelSize {
  /** Tells the sizes apart. */
  readonly kind: 'pixels'
  /** The width. */
  readonly width: number
  /** The height. */
  readonly height: number
}

/** A new size as a percentage of the current one. */
export interface PercentSize {
  /** Tells the sizes apart. */
  readonly kind: 'percent'
  /** The percentage, 100 keeping the size. */
  readonly percent: number
}

/** A new size: in pixels, or a percentage of the current one. */
export type SizeSpec = PixelSize | PercentSize

/** Where Canvas Size keeps the old canvas: 0 left or top, 0.5 the middle, 1 right or bottom. */
export interface CanvasAnchor {
  /** Across. */
  readonly x: number
  /** Down. */
  readonly y: number
}

/** A Canvas Size step. */
export interface CanvasStep {
  /** The new canvas size. */
  readonly size: SpriteSize
  /** Where the old canvas stays. */
  readonly anchor: CanvasAnchor
}

/** What `edit` does to a sprite; a step left out (`null`, `false`) is skipped. */
export interface EditPlan {
  /** Remove Background with this tolerance (0–255). */
  readonly removeBackground: number | null
  /** Trim the canvas to the content. */
  readonly trim: boolean
  /** Sprite Size: every cel resized by the nearest pixel. */
  readonly resize: SizeSpec | null
  /** Canvas Size: the canvas cut or widened around an anchor. */
  readonly canvas: CanvasStep | null
}

/** What `edit` did. */
export interface EditOutcome {
  /** The steps that changed the sprite, by name. */
  readonly steps: readonly string[]
  /** The sprite's size after the edits. */
  readonly size: SpriteSize
}

/** Edits sprite files. */
export class PaintEditService {
  /**
   * Creates the service.
   *
   * @param files - Reads and writes the sprite files.
   */
  public constructor(private readonly files: SpriteFileService) {}

  /**
   * Runs a plan on a sprite file and writes it back when anything changed.
   *
   * @param path - The absolute path of the `.aseprite` file.
   * @param plan - The steps.
   * @param limit - The largest size the platform allows, or `null` when it keeps preset sizes (no size may change).
   * @returns The steps that changed the sprite and its size.
   * @throws {@link domain/model/shared/message.model!DomainError} When a save would lose part of the file, the size may not change on the platform, or a size is out of range.
   */
  public async edit(path: string, plan: EditPlan, limit: GraphicsDescription['freeSize']): Promise<EditOutcome> {
    const file: AsepriteFile = await this.files.open(path)
    if (file.warnings.length > 0) throw new DomainError(msg('{0} has parts a save would lose (group layers, tilemaps, …); edit it in Aseprite or LibreSprite.', path))
    const sprite: Sprite = file.sprite
    const steps: string[] = []
    const run = (name: string, edit: SpriteEdit | null): void => {
      if (edit === null) return
      SpriteEdits.apply(sprite, edit)
      steps.push(name)
    }
    if (plan.removeBackground !== null) run('remove-background', SpriteReshape.removeBackground(sprite, plan.removeBackground))
    if (plan.trim) run('trim', PaintEditService.sized(SpriteReshape.trim(sprite), limit))
    if (plan.resize !== null) run('resize', SpriteReshape.scale(sprite, PaintEditService.fit(PaintEditService.target(sprite, plan.resize), limit)))
    if (plan.canvas !== null) run('canvas', SpriteOps.resize(sprite, PaintEditService.fit(plan.canvas.size, limit), plan.canvas.anchor))
    if (steps.length > 0) await this.files.save(path, sprite, file.depth)
    return { steps, size: { width: sprite.width, height: sprite.height } }
  }

  private static target(sprite: Sprite, spec: SizeSpec): SpriteSize {
    if (spec.kind === 'pixels') return spec
    return { width: Math.round(sprite.width * spec.percent / 100), height: Math.round(sprite.height * spec.percent / 100) }
  }

  private static sized<T>(edit: T | null, limit: GraphicsDescription['freeSize']): T | null {
    if (edit !== null && limit === null) throw new DomainError(msg('The platform keeps preset sizes: the size of a sprite cannot change.'))
    return edit
  }

  private static fit(size: SpriteSize, limit: GraphicsDescription['freeSize']): SpriteSize {
    if (limit === null) throw new DomainError(msg('The platform keeps preset sizes: the size of a sprite cannot change.'))
    if (size.width < 1 || size.height < 1 || size.width > limit.maxWidth || size.height > limit.maxHeight) {
      throw new DomainError(msg('{0}x{1} is out of range: a sprite is 1x1 to {2}x{3} pixels.', size.width, size.height, limit.maxWidth, limit.maxHeight))
    }
    return size
  }
}
