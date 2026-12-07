/**
 * Moves a project onto `we.paint.json`: the shared colors of the older `.warpengine/paint.json` and the export settings
 * every sprite still keeps in its `warpengine.export.*` properties go into the new file, and the sprites are written
 * again without those properties. Running it again changes nothing.
 *
 * @module
 */
import { PaintExportEntries } from '@/domain/model/paint/format/paint-export-entry.model'
import { PaintSettingsFiles } from '@/domain/model/paint/format/paint-settings.model'
import type { AsepriteFile } from '@/domain/model/paint/file/aseprite-reader.model'
import type { PaintSettings } from '@/domain/model/paint/format/paint-settings.model'
import type { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import type { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'

/** What {@link PaintMigrationService} works with. */
export interface PaintMigrationDependencies {
  /** Opens and saves the sprite files. */
  readonly files: SpriteFileService
  /** Finds the sprites, reads and writes the settings. */
  readonly paintProject: PaintProjectService
}

/** What a migration did. */
export interface PaintMigration {
  /** `true` when `we.paint.json` was written (created or changed). */
  readonly written: boolean
  /** The sprites whose export settings moved, by their key in `we.paint.json`. */
  readonly moved: readonly string[]
  /** The sprites left as they were because a save would lose something of them (group layers, tilemaps, …). */
  readonly skipped: readonly string[]
  /** `true` when the older `.warpengine/paint.json` is still there, for the caller to delete. */
  readonly legacy: boolean
}

/** A sprite whose export settings move. */
interface Move {
  readonly path: string
  readonly file: AsepriteFile
}

/** Migrates a project's Paint settings into `we.paint.json`. */
export class PaintMigrationService {
  /**
   * Creates the service.
   *
   * @param deps - The sprite files and the settings.
   */
  public constructor(private readonly deps: PaintMigrationDependencies) {}

  /**
   * Writes `we.paint.json` from the older `.warpengine/paint.json` colors and every sprite's in-file export settings
   * (an entry already in `we.paint.json` wins), then writes those sprites again without their `warpengine.export.*`
   * properties. The older file is not deleted.
   *
   * @param folder - The project folder.
   * @returns What it did.
   * @throws {@link domain/model/shared/message.model!DomainError} When a sprite cannot be read.
   */
  public async migrate(folder: string): Promise<PaintMigration> {
    let settings: PaintSettings = await this.deps.paintProject.settings(folder)
    const [moves, skipped] = [[] as Move[], [] as string[]]
    for (const path of await this.deps.paintProject.sprites(folder)) {
      const file: AsepriteFile = await this.deps.files.open(path)
      const key: string = PaintExportEntries.key(folder, path)
      if (!Object.keys(file.sprite.properties).some((name: string) => name.startsWith(PaintExportEntries.PREFIX))) continue
      if (file.warnings.length > 0) skipped.push(key)
      else {
        settings = PaintSettingsFiles.withExport(settings, key, { ...PaintExportEntries.of(file.sprite.properties), ...settings.exports[key] })
        moves.push({ path, file })
      }
    }
    const written: boolean = await this.deps.paintProject.saveSettings(folder, settings)
    for (const move of moves) await this.deps.files.save(move.path, { ...move.file.sprite, properties: PaintExportEntries.without(move.file.sprite.properties) }, move.file.depth)
    return { written, moved: moves.map((move: Move) => PaintExportEntries.key(folder, move.path)), skipped, legacy: await this.deps.paintProject.hasSettingsFile(folder, true) }
  }
}
