/**
 * The local WarpEngine containers: the Local Server view and Purge.
 *
 * @module
 */
import { DomainError, msg, type Message } from '@/domain/model/shared/message.model'
import { Servers, type DevContainerPlan, type PurgePlan, type ServerContainer } from '@/domain/model/local/server.model'
import type { ContainerRuntime, DockerAvailability } from '@/domain/repository/local/container-runtime.repository'

/** Receives each step of a purge, for the progress notification. */
export type PurgeReport = (message: Message) => void

/** Lists the local WarpEngine containers and removes everything they left behind. */
export class ServerService {
  /**
   * Creates the service.
   *
   * @param runtime - The local container runtime.
   */
  public constructor(private readonly runtime: ContainerRuntime) {}

  /**
   * Lists the containers labelled as WarpEngine Local components, running or not.
   *
   * @returns The containers in display order.
   * @throws {@link "domain/model/shared/message.model".DomainError} With *Start Docker* when Docker cannot be asked.
   */
  public async containers(): Promise<ServerContainer[]> {
    try {
      return Servers.sorted(await this.runtime.containers(Servers.LABEL))
    } catch (error: unknown) {
      throw new DomainError(msg('Docker does not answer: {0}', error instanceof Error ? error.message : String(error)), 'startDocker')
    }
  }

  /**
   * Tells whether Docker can be used.
   *
   * @returns `ok`, `missing` (no Docker command) or `down` (the daemon does not answer).
   */
  public async docker(): Promise<DockerAvailability> {
    return this.runtime.availability()
  }

  /**
   * Opens the Docker desktop application of this computer, which starts the daemon.
   *
   * @returns `true` when one was opened; `false` when there is none (Linux).
   */
  public async launchDocker(): Promise<boolean> {
    return this.runtime.launchDesktop()
  }

  /**
   * Starts the stopped WarpEngine containers (the engine, its git server and CI), as they were created.
   *
   * @returns The names started; empty when every one runs already.
   */
  public async startLocal(): Promise<string[]> {
    const stopped: string[] = Servers.stopped(await this.containers())
    await this.runtime.start(stopped)
    return stopped
  }

  /**
   * Restarts the engine container.
   */
  public async restartEngine(): Promise<void> {
    await this.runtime.restart([Servers.ENGINE])
  }

  /**
   * Lists the dev containers of the projects on this machine (by the Dev Containers label), running or not.
   *
   * @returns The containers, each with its project folder, running ones first.
   * @throws When Docker fails.
   */
  public async devContainers(): Promise<ServerContainer[]> {
    const containers: ServerContainer[] = await this.runtime.containers(Servers.DEV_CONTAINER_LABEL)
    return containers.sort((a: ServerContainer, b: ServerContainer) => Number(b.state === 'running') - Number(a.state === 'running'))
  }

  /**
   * Starts a stopped dev container as it was created; it keeps running until it is stopped.
   *
   * @param container - The container name or id.
   */
  public async startDevContainer(container: string): Promise<void> {
    await this.runtime.start([container])
  }

  /**
   * Stops a dev container (such as one left running after the editor closed); it is kept for the next start.
   *
   * @param container - The container name or id.
   */
  public async stopDevContainer(container: string): Promise<void> {
    await this.runtime.stop([container])
  }

  /**
   * Collects what removing the projects' dev containers removes: the containers, their images and the named volumes
   * they mount. Removes nothing.
   *
   * @returns The plan.
   * @throws When Docker fails.
   */
  public async devContainerPlan(): Promise<DevContainerPlan> {
    const containers: ServerContainer[] = await this.runtime.containers(Servers.DEV_CONTAINER_LABEL)
    const volumes: string[] = []
    for (const container of containers) volumes.push(...(await this.runtime.namedVolumes(container.id)))
    return { containers, images: [...new Set(containers.map((container: ServerContainer) => container.image))], volumes: [...new Set(volumes)] }
  }

  /**
   * Removes the dev containers of a plan (forcibly, running ones too), then their volumes and images; objects that
   * fail to go are skipped.
   *
   * @param plan - The plan from {@link ServerService.devContainerPlan}.
   * @param report - Receives the steps.
   */
  public async removeDevContainers(plan: DevContainerPlan, report: PurgeReport): Promise<void> {
    report(msg('removing {0} dev containers…', plan.containers.length))
    await this.runtime.remove('container', plan.containers.map((container: ServerContainer) => container.id))
    report(msg('removing their volumes and images…'))
    await this.runtime.remove('volume', plan.volumes)
    await this.runtime.remove('image', plan.images)
  }

  /**
   * Collects what a purge would remove: the containers, their volumes, network and images (the engine image included), and the engine's data folder when it may be wiped. Removes nothing.
   *
   * @param installed - The installation's data folder, purged when no engine container names its own (the containers are gone, the data stayed).
   * @returns The plan to show the user.
   * @throws When the container runtime fails.
   */
  public async purgePlan(installed: string | null = null): Promise<PurgePlan> {
    const containers: ServerContainer[] = await this.containers()
    const engine: ServerContainer | undefined = containers.find((container: ServerContainer) => Servers.role(container) === 'engine')
    const images: string[] = [...containers.map((container: ServerContainer) => container.image), ...(await this.runtime.images(Servers.ENGINE_IMAGE))]
    return {
      containers, volumes: await this.runtime.volumes(Servers.LABEL),
      networks: await this.runtime.networks(Servers.LABEL),
      images: [...new Set(images)],
      dataFolder: Servers.wipeable(engine ? await this.runtime.mountSource(engine.name, Servers.DATA_MOUNT) : installed)
    }
  }

  /**
   * Removes everything in a plan: the containers, the data folder (emptied through the engine
   * image, or deleted directly when there is no engine container), then the volumes, networks and images. Objects that fail to go are skipped.
   *
   * @param plan - The plan from {@link ServerService.purgePlan}.
   * @param report - Receives the steps.
   * @throws When the data folder cannot be wiped.
   */
  public async purge(plan: PurgePlan, report: PurgeReport): Promise<void> {
    report(msg('removing {0} containers…', plan.containers.length))
    await this.runtime.remove('container', plan.containers.map((container: ServerContainer) => container.name))
    const engineImage: string | undefined = plan.containers.find((container: ServerContainer) => Servers.role(container) === 'engine')?.image
    if (plan.dataFolder) {
      report(msg('removing the data folder {0}…', plan.dataFolder))
      await this.runtime.wipeFolder(plan.dataFolder, engineImage ?? null)
    }
    report(msg('removing the volumes, the network and the images…'))
    await this.runtime.remove('volume', plan.volumes)
    await this.runtime.remove('network', plan.networks)
    await this.runtime.remove('image', plan.images)
  }
}
