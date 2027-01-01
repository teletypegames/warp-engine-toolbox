/**
 * Port to the publish endpoints of a WarpEngine host, and the requests it takes.
 *
 * @module
 */

/** The release a build is uploaded into. */
export interface BuildTarget {
  /** The software name, as the host knows it. */
  readonly name: string
  /** The version. */
  readonly version: string
}

/** A file of a build. */
export interface BuildFile {
  /** The name the host stores it under, `<name>-<version>` and the kind's suffix. */
  readonly name: string
  /** The content. */
  readonly bytes: Uint8Array
}

/**
 * Port to the endpoints that publish a build without a pipeline, used with an application key.
 *
 * Every member rejects with a {@link domain/model/shared/host-error.model!HostError} when the host refuses the key
 * (status `401`), the software (`403`) or the build.
 */
export interface PublishRepository {
  /**
   * Uploads a file of a build; the host keeps it until {@link PublishRepository.publish}.
   *
   * @param target - The release.
   * @param file - The file.
   */
  upload(target: BuildTarget, file: BuildFile): Promise<void>
  /**
   * Publishes the uploaded files as a release.
   *
   * @param target - The release.
   * @param platform - The platform id.
   */
  publish(target: BuildTarget, platform: string): Promise<void>
}
