/**
 * What `activate` returns: the objects the integration tests reach.
 *
 * @packageDocumentation
 */

import type { Platform } from '@/domain/model/host/platform.model'
import type { Host } from '@/domain/model/host/host.model'
import type { ServerService } from '@/domain/service/local/server.service'
import type { LocalCiService } from '@/domain/service/local/local-ci.service'
import type { ScaffoldService } from '@/domain/service/project/scaffold.service'
import type { SignInService } from '@/domain/service/host/sign-in.service'
import type { SyncService } from '@/domain/service/local/sync.service'
import type { WarpEngineAuthProvider } from '@/extension/auth/host/warp-engine.auth-provider'
import type { WeFileSchemaProvider } from '@/extension/language/project/we-file-schema.provider'
import type { CiSettingsPanel } from '@/extension/view/ci/ci-settings.panel'
import type { PublishDiagnostics } from '@/extension/view/release/publish.diagnostics'
import type { PlayPanel } from '@/extension/view/play/play.panel'
import type { ProjectRegistry } from '@/extension/workspace/project/project.registry'

/** The objects of a running toolbox that `activate` returns for the integration tests. */
export interface ToolboxApi {
  /** The projects of the workspace folders and the current one. */
  readonly projects: ProjectRegistry
  /** Looks up the host's description of a platform by name. */
  readonly platforms: {
    /**
     * Finds the host's description of a platform.
     *
     * @param name - The platform name; `null` finds nothing.
     * @returns The platform, or `null` when the host does not know it.
     */
    find(name: string | null): Promise<Platform | null>
  }
  /** The JSON schemas of the WarpEngine files: the bundled ones and the host's metadata schemas. */
  readonly schemas: WeFileSchemaProvider
  /** The publish check problems shown on the metadata file. */
  readonly diagnostics: PublishDiagnostics
  /** The Play panel. */
  readonly player: PlayPanel
  /** The CI settings form's tab, which takes the form's messages. */
  readonly ciSettings: CiSettingsPanel
  /** The configured hosts: the current one, the one required for a flow, and remembering a new address. */
  readonly hosts: {
    /**
     * Returns the current host.
     *
     * @throws {@link "domain/model/shared/message.model".DomainError} When no host is set.
     */
    require(): Host
    /** Returns the current host, or `null` when none is set. */
    current(): Host | null
    /**
     * Adds an address to the known hosts in the settings, without making it current.
     *
     * @param url - The address of the host.
     * @returns The remembered host.
     */
    remember(url: string): Promise<Host>
  }
  /** The VS Code authentication provider of the WarpEngine hosts. */
  readonly auth: WarpEngineAuthProvider
  /** New games and WarpEngine added to a project. */
  readonly scaffold: ScaffoldService
  /** Pairing the local engine with another WarpEngine instance. */
  readonly sync: SyncService
  /** Signing in to a host. */
  readonly signIn: SignInService
  /** Setting a project up on the local engine's CI. */
  readonly localCi: LocalCiService
  /** The WarpEngine containers on this machine. */
  readonly servers: ServerService
}
