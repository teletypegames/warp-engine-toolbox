/**
 * The composition root of the services: it and the factories in `bootstrap/container/` are the only files that
 * create infrastructure objects.
 *
 * @packageDocumentation
 */

import type * as vscode from 'vscode'
import { CiSettingsService } from '@/domain/service/ci/ci-settings.service'
import { ConnectionService } from '@/domain/service/host/connection.service'
import { DevContainerService } from '@/domain/service/project/dev-container.service'
import { HealthService } from '@/domain/service/app/health.service'
import { HostInfoService } from '@/domain/service/host/host-info.service'
import { HostService } from '@/domain/service/host/host.service'
import { ImageService } from '@/domain/service/catalog/image.service'
import { LocalEngineService } from '@/domain/service/host/local-engine.service'
import { PlatformService } from '@/domain/service/host/platform.service'
import { ProjectService } from '@/domain/service/project/project.service'
import { RepairService } from '@/domain/service/local/repair.service'
import { ServerService } from '@/domain/service/local/server.service'
import { GitCliFactory } from '@/infrastructure/git/project/git.cli-repository'
import { DockerContainerRuntime } from '@/infrastructure/process/local/container-runtime.docker-repository'
import { CliDevContainerRepository } from '@/infrastructure/process/project/dev-container.cli-repository'
import { ProcessShellRepository } from '@/infrastructure/process/shared/shell.process-repository'
import { VsCodeFileSystemRepository } from '@/infrastructure/vscode/project/file-system.vscode-repository'
import { ConfigHostRepository } from '@/infrastructure/vscode/host/host.config-repository'
import { VsCodeLocalEngineRepository } from '@/infrastructure/vscode/host/local-engine.vscode-repository'
import { MementoPlatformCacheRepository } from '@/infrastructure/vscode/host/platform-cache.memento-repository'
import { AuthenticationTokenRepository } from '@/infrastructure/vscode/host/token.authentication-repository'
import { AUTH_PROVIDER_ID } from '@/extension/auth/host/warp-engine.auth-provider'
import { forkServices } from '@/extension/bootstrap/container/catalog.container'
import { discovery, gateway } from '@/extension/bootstrap/container/infrastructure.container'
import { localServices } from '@/extension/bootstrap/container/local.container'
import { paintServices } from '@/extension/bootstrap/container/paint.container'
import { projectServices } from '@/extension/bootstrap/container/project.container'
import { remoteServices } from '@/extension/bootstrap/container/remote.container'
import { settingsServices } from '@/extension/bootstrap/container/settings.container'
import type { Infrastructure } from '@/extension/bootstrap/container/infrastructure.container'
import type { SettingsService } from '@/domain/service/shared/settings.service'
import type { Services } from '@/extension/bootstrap/services'

const DEV_CONTAINER_CLI = 'dist/devcontainer-cli/devcontainer.js'

/**
 * Creates every service on its infrastructure: the settings, the secret storage, the global state memento,
 * the workspace file system, the git and docker CLIs, the HTTP gateway and the preview server.
 *
 * @param context - The extension context; its global state caches the platforms and its secrets keep the sessions.
 * @returns The services, wired to each other.
 */
export function createServices(context: vscode.ExtensionContext): Services {
  const preferences: Pick<Services, 'settings' | 'appearance' | 'paintPreferences'> = settingsServices()
  const settings: SettingsService = preferences.settings
  const infrastructure: Infrastructure = { files: new VsCodeFileSystemRepository(), git: new GitCliFactory(), settings }
  const hosts: HostService = new HostService(new ConfigHostRepository())
  const localEngine: LocalEngineService = new LocalEngineService(discovery(settings), new VsCodeLocalEngineRepository(), hosts, (): boolean => settings.localEnabled())
  const connection: ConnectionService = new ConnectionService(hosts, new AuthenticationTokenRepository(AUTH_PROVIDER_ID), gateway(settings))
  const platforms: PlatformService = new PlatformService(hosts, connection, new MementoPlatformCacheRepository(context.globalState))
  const projects: ProjectService = new ProjectService(infrastructure.files, platforms, new ProcessShellRepository())
  const remote: Pick<Services, 'remoteState' | 'play' | 'signIn' | 'catalog' | 'pipelines' | 'preview' | 'buildUpload'> = remoteServices(context, infrastructure, connection)
  const [runtime, hostInfo] = [new DockerContainerRuntime((): string => settings.docker()), new HostInfoService(discovery(settings), hosts)]
  const servers: ServerService = new ServerService(runtime)
  const project: Pick<Services, 'scaffold' | 'connect' | 'release' | 'publishCheck' | 'make' | 'fileCheck'> = projectServices(infrastructure, connection, projects)
  const forks: Pick<Services, 'clone' | 'fork' | 'upstream'> = forkServices({ infrastructure, connection, hosts, projects, signIn: remote.signIn })
  const devContainers: DevContainerService = new DevContainerService(new CliDevContainerRepository({ cli: context.asAbsolutePath(DEV_CONTAINER_CLI), node: process.execPath, docker: (): string => settings.docker() }), infrastructure.files)
  return {
    hosts, localEngine, connection, platforms, projects, ...project, ...remote, ...forks, ...preferences,
    images: new ImageService(connection), servers, hostInfo, devContainers,
    ...localServices({ settings, hosts, local: localEngine, signIn: remote.signIn, git: infrastructure.git }),
    ciSettings: new CiSettingsService(infrastructure.files, platforms, connection),
    ...paintServices(infrastructure.files),
    repair: new RepairService({ hosts, discovery: discovery(settings), local: new VsCodeLocalEngineRepository(), runtime, inside: () => devContainers.inside() }),
    health: new HealthService({ localEnabled: (): boolean => settings.localEnabled(), hosts, hostInfo, connection, local: localEngine, servers, publishCheck: project.publishCheck, files: infrastructure.files })
  }
}
