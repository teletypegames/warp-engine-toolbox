/**
 * The {@link domain/repository/host/warp-engine.gateway!WarpEngineGateway} port implemented with the HTTP repositories.
 *
 * @module
 */
import type { BuildRepository } from '@/domain/repository/host/build.repository'
import type { PublicCatalogRepository } from '@/domain/repository/host/public-catalog.repository'
import type { PublishRepository } from '@/domain/repository/host/publish.repository'
import type { SignInRepository } from '@/domain/repository/host/sign-in.repository'
import type { AdminRepositories, WarpEngineGateway } from '@/domain/repository/host/warp-engine.gateway'
import { HttpBuildRepository } from '@/infrastructure/http/host/build.http-repository'
import { HttpCatalogRepository } from '@/infrastructure/http/host/catalog.http-repository'
import { HttpImageRepository } from '@/infrastructure/http/host/image.http-repository'
import { HttpLocalProviderRepository } from '@/infrastructure/http/host/local-provider.http-repository'
import { HttpPipelineRepository } from '@/infrastructure/http/host/pipeline.http-repository'
import { HttpPublicCatalogRepository } from '@/infrastructure/http/host/public-catalog.http-repository'
import { HttpPublishRepository } from '@/infrastructure/http/host/publish.http-repository'
import { HttpSignInRepository } from '@/infrastructure/http/host/sign-in.http-repository'
import { HttpSyncPairingRepository, HttpSyncPeerRepository } from '@/infrastructure/http/host/sync.http-repository'
import { WarpEngineHttpClient } from '@/infrastructure/http/shared/warp-engine.http-client'
import type { TimeoutSource } from '@/infrastructure/http/shared/warp-engine.http-client'

/**
 * Hands out the HTTP repositories for a host and token, each on a fresh
 * {@link infrastructure/http/shared/warp-engine.http-client!WarpEngineHttpClient}.
 */
export class WarpEngineHttpGateway implements WarpEngineGateway {
  /**
   * Creates the gateway.
   *
   * @param timeoutMs - Gives the time limit of every request its clients make; the client's 30 seconds when left out.
   */
  public constructor(private readonly timeoutMs?: TimeoutSource) {}

  /**
   * Opens the build API of a host.
   *
   * @param hostUrl - The host URL.
   * @param token - The API token, or `null` for the anonymous endpoints.
   * @returns An {@link infrastructure/http/host/build.http-repository!HttpBuildRepository}.
   */
  public build(hostUrl: string, token: string | null): BuildRepository {
    return new HttpBuildRepository(new WarpEngineHttpClient(hostUrl, token, this.timeoutMs))
  }

  /**
   * Opens the public catalog (WECP) of a host.
   *
   * @param hostUrl - The host URL.
   * @param token - The API token, or `null` to read anonymously.
   * @returns An {@link infrastructure/http/host/public-catalog.http-repository!HttpPublicCatalogRepository}.
   */
  public publicCatalog(hostUrl: string, token: string | null): PublicCatalogRepository {
    return new HttpPublicCatalogRepository(new WarpEngineHttpClient(hostUrl, token, this.timeoutMs))
  }

  /**
   * Opens the admin API of a host: catalog, pipelines, images, sync peers and pairings,
   * local providers, all sharing one client.
   *
   * @param hostUrl - The host URL.
   * @param token - The API token of an administrator.
   * @returns The admin repositories.
   */
  public admin(hostUrl: string, token: string): AdminRepositories {
    const client: WarpEngineHttpClient = new WarpEngineHttpClient(hostUrl, token, this.timeoutMs)
    return {
      catalog: new HttpCatalogRepository(client), pipelines: new HttpPipelineRepository(client), images: new HttpImageRepository(client),
      syncPeers: new HttpSyncPeerRepository(client), syncPairings: new HttpSyncPairingRepository(client),
      local: new HttpLocalProviderRepository(client)
    }
  }

  /**
   * Opens the sign-in (device grant) API of a host, without a token.
   *
   * @param hostUrl - The host URL.
   * @returns An {@link infrastructure/http/host/sign-in.http-repository!HttpSignInRepository}.
   */
  public signIn(hostUrl: string): SignInRepository {
    return new HttpSignInRepository(new WarpEngineHttpClient(hostUrl, null, this.timeoutMs))
  }

  /**
   * Gives the publish API of a host.
   *
   * @param hostUrl - The host URL.
   * @param applicationKey - The application key of the software.
   * @returns The repository.
   */
  public publisher(hostUrl: string, applicationKey: string): PublishRepository {
    return new HttpPublishRepository(new WarpEngineHttpClient(hostUrl, null, this.timeoutMs, applicationKey))
  }
}
