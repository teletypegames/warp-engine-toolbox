/**
 * The infrastructure the service factories share: the workspace file system, the git CLI and the settings, and the
 * HTTP discovery and gateway, which read their time limits from the settings.
 *
 * @module
 */
import { HttpDiscoveryRepository } from '@/infrastructure/http/host/discovery.http-repository'
import { WarpEngineHttpGateway } from '@/infrastructure/http/host/warp-engine.http-gateway'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'
import type { SourceControlFactory } from '@/domain/repository/project/source-control.repository'
import type { SettingsService } from '@/domain/service/shared/settings.service'

/** What most service factories build on. */
export interface Infrastructure {
  /** The workspace file system. */
  readonly files: FileSystemRepository
  /** The git CLI. */
  readonly git: SourceControlFactory
  /** The behaviour settings. */
  readonly settings: SettingsService
}

/**
 * The discovery of a WarpEngine host, with the probe's time limit from the settings.
 *
 * @param settings - The behaviour settings.
 * @returns A new discovery repository.
 */
export function discovery(settings: SettingsService): HttpDiscoveryRepository {
  return new HttpDiscoveryRepository((): number => settings.probeTimeoutMs())
}

/**
 * The HTTP gateway of the host's API, with the request time limit from the settings.
 *
 * @param settings - The behaviour settings.
 * @returns A new gateway.
 */
export function gateway(settings: SettingsService): WarpEngineHttpGateway {
  return new WarpEngineHttpGateway((): number => settings.httpTimeoutMs())
}
