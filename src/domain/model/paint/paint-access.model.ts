/**
 * Where WarpEngine Paint edits: only in a WarpEngine project whose platform the host gave a graphics profile.
 *
 * @module
 */
import { msg } from '../shared/message.model'
import type { Message } from '../shared/message.model'
import type { GraphicsDescription } from '../host/graphics-description.model'
import type { Project } from '../project/project.model'

/** Decides whether Paint may edit a file. */
export class PaintAccess {
  /**
   * The graphics profile Paint edits a project's sprites with.
   *
   * @param project - The project the file is in, or `null`.
   * @returns The profile, or `null` when Paint is off there.
   */
  public static profile(project: Project | null): GraphicsDescription | null {
    return project?.platform?.graphics ?? null
  }

  /**
   * Why Paint does not edit a file.
   *
   * @param project - The project the file is in, or `null`.
   * @returns The reason, or `null` when Paint edits it.
   */
  public static refusal(project: Project | null): Message | null {
    if (project === null) return msg('WarpEngine Paint edits sprites inside a WarpEngine project only; this file is in none.')
    if (PaintAccess.profile(project) === null) return msg('WarpEngine Paint is not available for {0} projects.', project.platform?.label ?? project.platformName)
    return null
  }
}
