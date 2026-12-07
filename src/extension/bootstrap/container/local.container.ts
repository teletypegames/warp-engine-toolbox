/**
 * The services of the local engine's machine that need the host's API: pairing and syncing engines, and the local
 * CI of a project.
 *
 * @module
 */
import { LocalCiService } from '@/domain/service/local/local-ci.service'
import { SyncService } from '@/domain/service/local/sync.service'
import { discovery, gateway } from '@/extension/bootstrap/container/infrastructure.container'
import type { SourceControlFactory } from '@/domain/repository/project/source-control.repository'
import type { HostService } from '@/domain/service/host/host.service'
import type { LocalEngineService } from '@/domain/service/host/local-engine.service'
import type { SignInService } from '@/domain/service/host/sign-in.service'
import type { SettingsService } from '@/domain/service/shared/settings.service'
import type { Services } from '@/extension/bootstrap/services'

/** What the local services are wired to. */
export interface LocalWiring {
  /** The behaviour settings. */
  readonly settings: SettingsService
  /** The configured hosts. */
  readonly hosts: HostService
  /** The local engine. */
  readonly local: LocalEngineService
  /** The sign-in. */
  readonly signIn: SignInService
  /** The git CLI. */
  readonly git: SourceControlFactory
}

/**
 * Creates the sync and local CI services.
 *
 * @param wiring - The services and the git CLI they use.
 * @returns The two services.
 */
export function localServices(wiring: LocalWiring): Pick<Services, 'sync' | 'localCi'> {
  const { settings, hosts, local, signIn, git } = wiring
  return {
    sync: new SyncService({ gateway: gateway(settings), discovery: discovery(settings), hosts, local, signIn }),
    localCi: new LocalCiService({ gateway: gateway(settings), local, sourceControl: git, limitMs: (): number => settings.localCiTimeoutMs() })
  }
}
