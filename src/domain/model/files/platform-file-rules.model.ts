/**
 * The rules of the Files check the project's platform gives: what the host's platform description names, or, from
 * an older host, the version file it reads.
 *
 * @module
 */
import { FileRules } from '@/domain/model/files/file-rule.model'
import { msg } from '@/domain/model/shared/message.model'
import type { FileRule, FileRuleSource } from '@/domain/model/files/file-rule.model'
import type { Platform } from '@/domain/model/host/platform.model'
import type { Project } from '@/domain/model/project/project.model'
import type { ProjectFileDescription } from '@/domain/model/host/platform-description.model'

/** The rules of the project's platform; none when the host does not know the platform. */
export class PlatformFileRules implements FileRuleSource {
  /**
   * Gives the platform's rules: every file its description names, and the file its version is read from.
   *
   * @param project - The project.
   * @returns The rules.
   */
  public rules(project: Project): FileRule[] {
    const platform: Platform | null = project.platform
    if (!platform) return []
    const named: FileRule[] = (platform.projectFiles ?? []).map((file: ProjectFileDescription) => PlatformFileRules.rule(file))
    return FileRules.unique([...named, ...PlatformFileRules.version(platform)])
  }

  private static rule(file: ProjectFileDescription): FileRule {
    return { ...FileRules.of('platform', file.path, file.need, msg('{0}', file.why)), alternatives: file.alternatives ?? [], when: file.when }
  }

  private static version(platform: Platform): FileRule[] {
    const file: string | null = platform.versionFromCommand ? platform.versionFile : null
    return file ? [FileRules.of('platform', file, 'required', msg('The version is read from it.'))] : []
  }
}
