/**
 * The {@link domain/repository/host/build.repository!BuildRepository} port implemented on the WarpEngine build API.
 *
 * @module
 */
import { AssetKinds } from '../../../domain/model/host/asset-kind.model'
import type { Category } from '../../../domain/model/host/catalog.model'
import { DomainError, msg } from '../../../domain/model/shared/message.model'
import type { PlatformDescription } from '../../../domain/model/host/platform-description.model'
import type { PublishCheck } from '../../../domain/model/host/publish-check.model'
import type { BuildRepository, MarkerCheckRequest, PlayPreviewRequest, PublishCheckRequest } from '../../../domain/repository/host/build.repository'
import type { HttpAnswer, WarpEngineHttpClient } from '../shared/warp-engine.http-client'
import { Loopback } from '../shared/loopback'

const PAGE_TIMEOUT_MS = 30_000
const UNPROCESSABLE = 422

/**
 * The build side of a host over HTTP: platforms, vocabulary, metadata schemas, the
 * pipeline preview, the publish check and the play URLs.
 *
 * The requests throw a `WarpEngineError` when the host fails or cannot be reached.
 */
export class HttpBuildRepository implements BuildRepository {
  /**
   * Creates the repository.
   *
   * @param client - The client of the host.
   */
  public constructor(private readonly client: WarpEngineHttpClient) {}

  /**
   * Lists the platforms the host builds (`GET /build/platforms`), with the kind names of WECP api 6
   * (an older host's `cartridge` reads as `package`).
   *
   * @returns The platform descriptions.
   */
  public async platforms(): Promise<PlatformDescription[]> {
    return (await this.client.json<{ platforms: PlatformDescription[] }>('GET', '/build/platforms')).platforms
      .map((platform: PlatformDescription) => AssetKinds.platform(platform))
  }

  /**
   * Lists the software categories of the host's vocabulary (`GET /api/software/vocabulary`).
   *
   * @returns The categories; an empty list when the host has none.
   */
  public async categories(): Promise<Category[]> {
    return (await this.client.json<{ categories?: Category[] }>('GET', '/api/software/vocabulary')).categories ?? []
  }

  /**
   * Fetches the JSON schema of a platform's `we.metadata.json` (`GET /build/platforms/:platform/metadata-schema`).
   *
   * @param platform - The platform name.
   * @returns The schema as parsed JSON.
   */
  public async metadataSchema(platform: string): Promise<unknown> {
    return this.client.json('GET', `/build/platforms/${encodeURIComponent(platform)}/metadata-schema`)
  }

  /**
   * Fetches the CI pipeline the host serves for a platform (`GET /build/config?platform=…&name=…`).
   *
   * @param platform - The platform name.
   * @param name - The software name, or `null` to leave it out.
   * @returns The pipeline YAML.
   */
  public async pipelinePreview(platform: string, name: string | null): Promise<string> {
    const query: URLSearchParams = new URLSearchParams({ platform })
    if (name) query.set('name', name)
    return this.client.text('GET', `/build/config?${query.toString()}`)
  }

  /**
   * Asks the host for the pipeline of a marker (`GET /build/config?platform=…&name=…&options[key]=value…`): a 200 takes
   * the marker, a 422 lists its `problems` (or its `error` when it lists none).
   *
   * @param request - The marker's platform, name and options.
   * @returns The problems; empty when the host takes the marker.
   */
  public async markerProblems(request: MarkerCheckRequest): Promise<string[]> {
    const query: URLSearchParams = new URLSearchParams({ platform: request.platform })
    if (request.name) query.set('name', request.name)
    for (const [key, value] of Object.entries(request.options)) query.set(`options[${key}]`, value)
    const answer: HttpAnswer = await this.client.answer(`/build/config?${query.toString()}`, [UNPROCESSABLE])
    return answer.status === UNPROCESSABLE ? HttpBuildRepository.problems(answer.text) : []
  }

  /**
   * Asks the host whether it would accept a release (`POST /build/check`).
   *
   * @param request - The platform, the metadata and the version, if any.
   * @returns The host's verdict.
   */
  public async check(request: PublishCheckRequest): Promise<PublishCheck> {
    const body: Record<string, unknown> = { platform: request.platform, metadata: request.metadata }
    if (request.version) body['version'] = request.version
    return this.client.json('POST', '/build/check', body)
  }

  /**
   * Builds the URL of the host's play preview page for a platform (`/play-preview/:platform[/:binding]`); sends nothing.
   *
   * @param request - The platform, binding, title, parameters, start file and category of the preview.
   * @returns The absolute URL, with `payload=message` and the given options in the query.
   */
  public playPreviewUrl(request: PlayPreviewRequest): string {
    const query: URLSearchParams = new URLSearchParams({ payload: 'message' })
    if (request.title) query.set('title', request.title)
    if (request.params !== undefined && request.params !== null) query.set('params', JSON.stringify(request.params))
    if (request.start) query.set('start', request.start)
    if (request.category) query.set('category', request.category)
    const binding: string = request.binding ? `/${encodeURIComponent(request.binding)}` : ''
    return `${this.client.baseUrl}/play-preview/${encodeURIComponent(request.platform)}${binding}?${query.toString()}`
  }

  /**
   * Downloads a page, such as the play preview, with a plain `fetch` and a 30-second timeout.
   *
   * @param url - The absolute URL.
   * @returns The page's HTML.
   * @throws {@link domain/model/shared/message.model!DomainError} when the answer is not 2xx.
   */
  public async page(url: string): Promise<string> {
    const response: Response = await fetch(Loopback.reach(url), { signal: AbortSignal.timeout(PAGE_TIMEOUT_MS) })
    if (!response.ok) throw new DomainError(msg('{0} answered {1} for the play preview', this.client.baseUrl, response.status))
    return response.text()
  }

  /**
   * Builds the URL of a released version's play page (`/play/:name/:version`); sends nothing.
   *
   * @param name - The software name.
   * @param version - The release version.
   * @returns The absolute URL.
   */
  public playUrl(name: string, version: string): string {
    return `${this.client.baseUrl}/play/${encodeURIComponent(name)}/${encodeURIComponent(version)}`
  }

  private static problems(text: string): string[] {
    try {
      const body: { problems?: unknown, error?: unknown } = JSON.parse(text) as { problems?: unknown, error?: unknown }
      if (Array.isArray(body.problems) && body.problems.length > 0) return body.problems.map(String)
      return [typeof body.error === 'string' ? body.error : text]
    } catch {
      return [text]
    }
  }
}
