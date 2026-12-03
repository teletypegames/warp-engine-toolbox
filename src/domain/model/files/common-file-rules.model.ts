/**
 * The rules of the Files check every WarpEngine project has, whatever its platform: the metadata, the WarpEngine
 * Paint files, the documents and the editor setup.
 *
 * @module
 */
import { FilePath } from '@/domain/model/shared/path.model'
import { FileRules } from '@/domain/model/files/file-rule.model'
import { LEGACY_METADATA_FILE, METADATA_FILE } from '@/domain/model/host/platform.model'
import { msg } from '@/domain/model/shared/message.model'
import type { FileRule, FileRuleSource } from '@/domain/model/files/file-rule.model'
import type { Project } from '@/domain/model/project/project.model'

/** The WarpEngine Paint settings file of a project. */
export const PAINT_SETTINGS_FILE = 'we.paint.json'

/** The folder of a project's `.aseprite` sources. */
export const PAINT_SOURCES_FOLDER = 'assets_src/'

/** The rules every project has. */
export class CommonFileRules implements FileRuleSource {
  /**
   * Gives the common rules: the metadata file the platform reads, `we.paint.json` and `assets_src/` as a pair, the
   * older files that should be gone, the README, licence and changelog, and the editor setup.
   *
   * @param project - The project.
   * @returns The rules.
   */
  public rules(project: Project): FileRule[] {
    return [...CommonFileRules.metadata(project), ...CommonFileRules.paint(), ...CommonFileRules.documents(), ...CommonFileRules.editor()]
  }

  private static metadata(project: Project): FileRule[] {
    if (project.metadataFormat === 'lua') return CommonFileRules.luaMetadata(project)
    if (project.metadataFormat === 'custom') return CommonFileRules.customMetadata(project)
    const path: string = project.platform?.metadataFile ?? CommonFileRules.found(project) ?? METADATA_FILE
    const rules: FileRule[] = [FileRules.of('common', path, 'required', msg('The software\'s metadata: the catalog entry is made from it.'))]
    if (path === METADATA_FILE) rules.push({ ...FileRules.of('common', LEGACY_METADATA_FILE, 'obsolete', msg('The older name of the metadata file.')), replacedBy: METADATA_FILE })
    return rules
  }

  private static luaMetadata(project: Project): FileRule[] {
    const path: string | null = project.platform?.luaFile ?? CommonFileRules.found(project)
    const header: FileRule[] = path ? [FileRules.of('common', path, 'required', msg('The Lua header the software\'s metadata is read from.'))] : []
    return [...header, FileRules.of('common', METADATA_FILE, 'optional', msg('More metadata, beside the Lua header, for the catalog entry.'))]
  }

  private static customMetadata(project: Project): FileRule[] {
    const path: string | null = CommonFileRules.found(project)
    return path ? [FileRules.of('common', path, 'required', msg('The software\'s metadata: the catalog entry is made from it.'))] : []
  }

  private static found(project: Project): string | null {
    return project.metadataPath ? FilePath.relative(project.folder, project.metadataPath) : null
  }

  private static paint(): FileRule[] {
    return [
      { ...FileRules.of('common', PAINT_SETTINGS_FILE, 'paired', msg('The WarpEngine Paint settings: the shared colors and the export of every source.')), pairedWith: PAINT_SOURCES_FOLDER },
      { ...FileRules.of('common', PAINT_SOURCES_FOLDER, 'paired', msg('The .aseprite sources the game\'s graphics are exported from.')), pairedWith: PAINT_SETTINGS_FILE },
      { ...FileRules.of('common', '.warpengine/paint.json', 'obsolete', msg('The older place of the Paint settings.')), replacedBy: PAINT_SETTINGS_FILE }
    ]
  }

  private static documents(): FileRule[] {
    return [
      FileRules.of('common', 'README.md', 'recommended', msg('What the game is and how to build it.')),
      FileRules.of('common', 'LICENSE*', 'recommended', msg('The licence the metadata\'s license field names.')),
      FileRules.of('common', 'CHANGELOG.md', 'recommended', msg('What changed in each release.'))
    ]
  }

  private static editor(): FileRule[] {
    return [
      FileRules.of('common', '.gitignore', 'optional', msg('Keeps the build output out of the repository.')),
      FileRules.of('common', '.devcontainer/devcontainer.json', 'optional', msg('The dev container the project\'s commands run in.'))
    ]
  }
}
