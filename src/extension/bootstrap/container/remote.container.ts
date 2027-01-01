/**
 * The services that read and drive the current host: the project's remote state, Play and its preview server, the
 * sign-in, the catalog and the pipelines.
 *
 * @module
 */
import type * as vscode from 'vscode'
import { BuildUploadService } from '@/domain/service/release/build-upload.service'
import { CatalogService } from '@/domain/service/catalog/catalog.service'
import { PipelineService } from '@/domain/service/release/pipeline.service'
import { PlayService } from '@/domain/service/play/play.service'
import { RemoteStateService } from '@/domain/service/release/remote-state.service'
import { SignInService } from '@/domain/service/host/sign-in.service'
import { PreviewServer } from '@/infrastructure/preview/play/preview.server'
import { SecretApplicationKeyRepository } from '@/infrastructure/vscode/host/application-key.secret-repository'
import { SecretSessionRepository } from '@/infrastructure/vscode/host/session.secret-repository'
import type { Infrastructure } from '@/extension/bootstrap/container/infrastructure.container'
import type { ConnectionService } from '@/domain/service/host/connection.service'
import type { Services } from '@/extension/bootstrap/services'

/**
 * Creates the services of the current host.
 *
 * @param context - The extension context; its secrets keep the sessions and the application keys.
 * @param infrastructure - The shared infrastructure.
 * @param connection - The connection to the current host.
 * @returns The services.
 */
export function remoteServices(context: vscode.ExtensionContext, infrastructure: Infrastructure, connection: ConnectionService): Pick<Services, 'remoteState' | 'play' | 'signIn' | 'catalog' | 'pipelines' | 'preview' | 'buildUpload'> {
  return {
    remoteState: new RemoteStateService(connection, infrastructure.git), play: new PlayService(infrastructure.files, connection),
    signIn: new SignInService(connection, new SecretSessionRepository(context.secrets)), catalog: new CatalogService(connection),
    buildUpload: new BuildUploadService(infrastructure.files, connection, new SecretApplicationKeyRepository(context.secrets)),
    pipelines: new PipelineService(connection, infrastructure.git), preview: new PreviewServer((): number => infrastructure.settings.playUpstreamTimeoutMs())
  }
}
