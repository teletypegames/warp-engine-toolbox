/**
 * The rule of the Files check on the CI marker: the one-line pipeline file that names the platform.
 *
 * @module
 */
import { FilePath } from '../shared/path.model'
import { FileRules } from './file-rule.model'
import { msg } from '../shared/message.model'
import type { FileRule, FileRuleSource } from './file-rule.model'
import type { Project } from '../project/project.model'

/** The rule of the CI marker. */
export class CiFileRules implements FileRuleSource {
  /**
   * Gives the CI marker's rule: the marker file the project was found by (`.woodpecker.yaml`, `.woodpecker/warp.yaml`
   * or another name the toolbox reads).
   *
   * @param project - The project.
   * @returns The rule.
   */
  public rules(project: Project): FileRule[] {
    const path: string = FilePath.relative(project.folder, project.markerPath)
    return [FileRules.of('ci', path, 'required', msg('The CI marker: the host builds and publishes the project from it.'))]
  }
}
