/**
 * The services that start from a catalog entry: cloning a source, making a fork and pulling its upstream.
 *
 * @module
 */
import { CloneService } from '@/domain/service/catalog/clone.service'
import { ForkService } from '@/domain/service/catalog/fork.service'
import { UpstreamService } from '@/domain/service/catalog/upstream.service'
import { gateway } from '@/extension/bootstrap/container/infrastructure.container'
import type { Infrastructure } from '@/extension/bootstrap/container/infrastructure.container'
import type { ConnectionService } from '@/domain/service/host/connection.service'
import type { HostService } from '@/domain/service/host/host.service'
import type { SignInService } from '@/domain/service/host/sign-in.service'
import type { ProjectService } from '@/domain/service/project/project.service'
import type { Services } from '@/extension/bootstrap/services'

/** What the catalog services are wired to. */
export interface ForkWiring {
  /** The shared infrastructure. */
  readonly infrastructure: Infrastructure
  /** The connection to the current host. */
  readonly connection: ConnectionService
  /** The configured hosts. */
  readonly hosts: HostService
  /** The workspace's projects. */
  readonly projects: ProjectService
  /** The sign-in. */
  readonly signIn: SignInService
}

/**
 * Creates the clone, fork and upstream services.
 *
 * @param wiring - The infrastructure and the services they use.
 * @returns The three services.
 */
export function forkServices(wiring: ForkWiring): Pick<Services, 'clone' | 'fork' | 'upstream'> {
  const { files, git } = wiring.infrastructure
  const clone: CloneService = new CloneService(wiring.connection, git, files)
  return {
    clone, upstream: new UpstreamService(git),
    fork: new ForkService({ gateway: gateway(wiring.infrastructure.settings), hosts: wiring.hosts, signIn: wiring.signIn, clone, projects: wiring.projects, sourceControl: git, files })
  }
}
