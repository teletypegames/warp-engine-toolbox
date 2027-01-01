/**
 * The {@link domain/repository/host/publish.repository!PublishRepository} port implemented on the WarpEngine build API.
 *
 * @module
 */
import type { BuildFile, BuildTarget, PublishRepository } from '@/domain/repository/host/publish.repository'
import type { WarpEngineHttpClient } from '@/infrastructure/http/shared/warp-engine.http-client'

/**
 * Publishes a build over `/build/upload` and `/build/publish`.
 *
 * The requests throw a `WarpEngineError` when the host refuses them or cannot be reached.
 */
export class HttpPublishRepository implements PublishRepository {
  /**
   * Creates the repository.
   *
   * @param client - The client of the host, with an application key.
   */
  public constructor(private readonly client: WarpEngineHttpClient) {}

  /**
   * Uploads a file as a multipart `file` field (`POST /build/upload?name=…&version=…`).
   *
   * @param target - The release.
   * @param file - The file.
   */
  public async upload(target: BuildTarget, file: BuildFile): Promise<void> {
    const form: FormData = new FormData()
    form.append('file', new Blob([new Uint8Array(file.bytes)]), file.name)
    const query: URLSearchParams = new URLSearchParams({ name: target.name, version: target.version })
    await this.client.json<unknown>('POST', `/build/upload?${query.toString()}`, form)
  }

  /**
   * Publishes the uploaded files (`POST /build/publish?name=…&platform=…&version=…`).
   *
   * @param target - The release.
   * @param platform - The platform id.
   */
  public async publish(target: BuildTarget, platform: string): Promise<void> {
    const query: URLSearchParams = new URLSearchParams({ name: target.name, platform, version: target.version })
    await this.client.json<unknown>('POST', `/build/publish?${query.toString()}`)
  }
}
