/**
 * The exports of the modern engines: the first frame as a PNG, and a sprite sheet (one per layer when split) with the
 * animation data the engine reads next to it.
 *
 * @module
 */
import { Composite } from '@/domain/model/paint/sprite/composite.model'
import { EngineMetadata } from '@/domain/model/paint/platform/sheet/engine-metadata.model'
import { PngWriter } from '@/domain/model/paint/file/png-writer.model'
import { Sheets } from '@/domain/model/paint/platform/sheet/sheet.model'
import { FilePath } from '@/domain/model/shared/path.model'
import type { EngineMeta } from '@/domain/model/paint/platform/sheet/engine-metadata.model'
import type { SheetPart, SpriteSheet } from '@/domain/model/paint/platform/sheet/sheet.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { CompressionRepository } from '@/domain/repository/paint/compression.repository'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'

/** A sprite sheet export. */
export interface SheetJob {
  /** The project folder (the Godot project is looked for up to it). */
  readonly folder: string
  /** The PNG's absolute path. */
  readonly png: string
  /** Frames per row (0: all in one row). */
  readonly columns: number
  /** Transparent pixels around and between the frames. */
  readonly padding: number
  /** How many times every frame's edge pixels are repeated around it. */
  readonly extrude: number
  /** The animation data the engine reads, or `null` for the PNG alone. */
  readonly meta: EngineMeta | null
  /** `merged`: the layers composited into one sheet; `split`: one sheet per visible layer, laid out alike. */
  readonly layers: 'merged' | 'split'
}

/** Writes PNGs and sprite sheets. */
export class SheetExportService {
  /**
   * Creates the service.
   *
   * @param files - Reads and writes the project's files.
   * @param compression - The zlib of the PNG and Aseprite files.
   */
  public constructor(private readonly files: FileSystemRepository, private readonly compression: CompressionRepository) {}

  /**
   * Writes the first frame as a PNG: indexed, or RGBA for an RGB sprite.
   *
   * @param sprite - The sprite.
   * @param path - The absolute path.
   */
  public async writePng(sprite: Sprite, path: string): Promise<void> {
    const pixels: Uint32Array = Composite.values(sprite, 0)
    await this.files.writeBytes(path, PngWriter.of(sprite, { width: sprite.width, height: sprite.height, pixels }, (bytes: Uint8Array) => this.compression.deflate(bytes)))
  }

  /**
   * Writes a sprite sheet (indexed PNG, or RGBA for an RGB sprite) — or, with `layers: 'split'`, one sheet per visible
   * layer — and, when the engine has one, its animation data next to the first.
   *
   * @param sprite - The sprite.
   * @param job - The PNG's path, the frames per row, the animation data's format and path.
   * @returns The written files.
   */
  public async writeSheet(sprite: Sprite, job: SheetJob): Promise<string[]> {
    const parts: readonly SheetPart[] = job.layers === 'split' ? Sheets.split(sprite, job.png) : [{ png: job.png, sprite }]
    for (const part of parts) await this.files.writeBytes(part.png, PngWriter.of(sprite, Sheets.of(part.sprite, job).image, (bytes: Uint8Array) => this.compression.deflate(bytes)))
    const written: string[] = parts.map((part: SheetPart) => part.png)
    if (job.meta === null) return written
    const sheet: SpriteSheet = Sheets.of(sprite, job)
    const metaPath: string = job.png.replace(/\.png$/i, `.${EngineMetadata.extension(job.meta)}`)
    const image: string = job.meta === 'godot_tres' ? await this.godotPath(job.png, job.folder) : FilePath.basename(job.png)
    await this.files.writeText(metaPath, EngineMetadata.write(job.meta, { sprite, name: FilePath.basename(job.png).replace(/\.png$/i, ''), image, frames: sheet.frames, size: sheet.image }))
    return [...written, metaPath]
  }

  private async godotPath(png: string, folder: string): Promise<string> {
    for (let dir: string = FilePath.dirname(png); dir.length >= folder.length; dir = FilePath.dirname(dir)) {
      if (await this.files.exists(FilePath.join(dir, 'project.godot'))) return `res://${FilePath.relative(dir, png)}`
      if (dir === FilePath.dirname(dir)) break
    }
    return `res://${FilePath.relative(folder, png)}`
  }
}
