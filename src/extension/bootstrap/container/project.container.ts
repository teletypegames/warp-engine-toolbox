/**
 * The services of a project in the workspace and of its release: New Game, connect, release, the publish check, the
 * Makefile targets and the Files check.
 *
 * @module
 */
import { ConnectService } from '@/domain/service/release/connect.service'
import { FileCheckService } from '@/domain/service/files/file-check.service'
import { MakeService } from '@/domain/service/project/make.service'
import { PublishCheckService } from '@/domain/service/release/publish-check.service'
import { ReleaseService } from '@/domain/service/release/release.service'
import { ScaffoldService } from '@/domain/service/project/scaffold.service'
import { CommonFileRules } from '@/domain/model/files/common-file-rules.model'
import { CiFileRules } from '@/domain/model/files/ci-file-rules.model'
import { PlatformFileRules } from '@/domain/model/files/platform-file-rules.model'
import { TarTemplateRepository } from '@/infrastructure/template/project/template.tar-repository'
import type { Infrastructure } from '@/extension/bootstrap/container/infrastructure.container'
import type { ConnectionService } from '@/domain/service/host/connection.service'
import type { ProjectService } from '@/domain/service/project/project.service'
import type { Services } from '@/extension/bootstrap/services'

/**
 * Creates the project and release services.
 *
 * @param infrastructure - The shared infrastructure.
 * @param connection - The connection to the current host.
 * @param projects - The workspace's projects.
 * @returns The services.
 */
export function projectServices(infrastructure: Infrastructure, connection: ConnectionService, projects: ProjectService): Pick<Services, 'scaffold' | 'connect' | 'release' | 'publishCheck' | 'make' | 'fileCheck'> {
  const { files, git } = infrastructure
  return {
    scaffold: new ScaffoldService(new TarTemplateRepository((): number => infrastructure.settings.templateTimeoutMs()), files, git), connect: new ConnectService(connection, git, files),
    release: new ReleaseService({ sourceControl: git, files, connection, projects }),
    publishCheck: new PublishCheckService(connection, projects),
    make: new MakeService(files),
    fileCheck: new FileCheckService({ files, host: async () => connection.signedBuild(), sources: [new CommonFileRules(), new CiFileRules(), new PlatformFileRules()] })
  }
}
