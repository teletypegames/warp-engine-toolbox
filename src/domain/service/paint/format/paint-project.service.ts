/**
 * A project's Paint files: its `we.paint.json` (the shared colors and every source's export settings, the older
 * `.warpengine/paint.json` still read), its sources, and the export targets the export checks or removes.
 *
 * @module
 */
import { PaintSettingsFiles } from '@/domain/model/paint/format/paint-settings.model'
import { FilePath } from '@/domain/model/shared/path.model'
import type { C64Colors, ColorFamily } from '@/domain/model/paint/format/shared-colors.model'
import type { PaintSettings } from '@/domain/model/paint/format/paint-settings.model'
import type { PaintExportEntry } from '@/domain/model/paint/format/paint-export-entry.model'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'

/** Reads and writes a project's Paint settings and finds its sources. */
export class PaintProjectService {
  /**
   * Creates the service.
   *
   * @param files - Reads and writes the project's files.
   */
  public constructor(private readonly files: FileSystemRepository) {}

  /**
   * Reads the project's Paint settings: `we.paint.json`, else the older `.warpengine/paint.json`.
   *
   * @param folder - The project folder.
   * @returns The settings (none when neither file is there).
   */
  public async settings(folder: string): Promise<PaintSettings> {
    const text: string | null = await this.files.readText(FilePath.join(folder, PaintSettingsFiles.PATH))
    return PaintSettingsFiles.parse(text ?? await this.files.readText(FilePath.join(folder, PaintSettingsFiles.LEGACY_PATH)))
  }

  /**
   * Tells whether the project has its `we.paint.json`, or the older `.warpengine/paint.json`.
   *
   * @param folder - The project folder.
   * @param legacy - `true` asks about the older file.
   * @returns `true` when the file is there.
   */
  public async hasSettingsFile(folder: string, legacy: boolean = false): Promise<boolean> {
    return this.files.exists(FilePath.join(folder, legacy ? PaintSettingsFiles.LEGACY_PATH : PaintSettingsFiles.PATH))
  }

  /**
   * Writes the project's `we.paint.json` when its text changes (or the file is not there yet); the older
   * `.warpengine/paint.json` is never written.
   *
   * @param folder - The project folder.
   * @param settings - The settings.
   * @returns `true` when the file was written.
   */
  public async saveSettings(folder: string, settings: PaintSettings): Promise<boolean> {
    const path: string = FilePath.join(folder, PaintSettingsFiles.PATH)
    const text: string = PaintSettingsFiles.serialize(settings)
    if ((await this.files.readText(path)) === text) return false
    await this.files.writeText(path, text)
    return true
  }

  /**
   * Saves a shared color set into the project's `we.paint.json`.
   *
   * @param folder - The project folder.
   * @param family - The machine (`c64` or `plus4`).
   * @param name - The set's name.
   * @param colors - The colors.
   */
  public async saveColors(folder: string, family: ColorFamily, name: string, colors: C64Colors): Promise<void> {
    await this.saveSettings(folder, PaintSettingsFiles.withSet(await this.settings(folder), family, name, colors))
  }

  /**
   * Saves one sprite's export settings into the project's `we.paint.json`.
   *
   * @param folder - The project folder.
   * @param source - The source's key ({@link domain/model/paint/format/paint-export-entry.model!PaintExportEntries.key}).
   * @param entry - The export settings; an empty entry removes the source.
   */
  public async saveExport(folder: string, source: string, entry: PaintExportEntry): Promise<void> {
    await this.saveSettings(folder, PaintSettingsFiles.withExport(await this.settings(folder), source, entry))
  }

  /**
   * Moves the export settings of a renamed or moved source, or of every source under a renamed or moved folder, to
   * the new key in the project's `we.paint.json`; writes only when an entry moved.
   *
   * @param folder - The project folder.
   * @param from - The old key: a source or a folder relative to the project (`/` separators).
   * @param to - The new key.
   * @returns `true` when the file was written.
   */
  public async moveSource(folder: string, from: string, to: string): Promise<boolean> {
    const settings: PaintSettings = await this.settings(folder)
    const moved: PaintSettings = PaintSettingsFiles.renamed(settings, from, to)
    return moved !== settings && this.saveSettings(folder, moved)
  }

  /**
   * Removes the export settings of a deleted source, or of every source under a deleted folder, from the project's
   * `we.paint.json`; writes only when an entry was removed.
   *
   * @param folder - The project folder.
   * @param key - The deleted source or folder relative to the project (`/` separators).
   * @returns `true` when the file was written.
   */
  public async removeSource(folder: string, key: string): Promise<boolean> {
    const settings: PaintSettings = await this.settings(folder)
    const kept: PaintSettings = PaintSettingsFiles.removed(settings, key)
    return kept !== settings && this.saveSettings(folder, kept)
  }

  /**
   * Tells whether a file of the project exists.
   *
   * @param path - The absolute path.
   * @returns `true` when it is there.
   */
  public async exists(path: string): Promise<boolean> {
    return this.files.exists(path)
  }

  /**
   * Deletes a file of the project (an export's old target).
   *
   * @param path - The absolute path.
   */
  public async delete(path: string): Promise<void> {
    await this.files.delete(path)
  }

  /**
   * The sprite files of a project.
   *
   * @param folder - The project folder.
   * @returns Their absolute paths.
   */
  public async sprites(folder: string): Promise<string[]> {
    return this.files.find({ folder, include: '**/*.{aseprite,ase}', exclude: null, limit: 500 })
  }
}
