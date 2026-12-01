/**
 * The JSON schemas of the WarpEngine files (`we.*.json`), served as virtual documents: the registry's bundled schemas
 * as they are, `we.metadata.json`'s from the host.
 *
 * @module
 */
import * as vscode from 'vscode'
import { WeFiles } from '../../../domain/model/schema/we-file.model'
import type { Host } from '../../../domain/model/host/host.model'
import type { WeFile } from '../../../domain/model/schema/we-file.model'
import type { ConnectionService } from '../../../domain/service/host/connection.service'
import type { HostService } from '../../../domain/service/host/host.service'
import type { ProjectRegistry } from '../../workspace/project/project.registry'

const EMPTY: string = JSON.stringify({ $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object' })

/**
 * Serves the schema of every registered WarpEngine file as a `warpengine-schema:` document
 * ({@link domain/model/schema/we-file.model!WeFiles.schemaUri}), so the JSON language service validates and completes
 * them; `package.json` maps the file names to these URIs.
 *
 * A bundled schema is served as it is. The metadata schema of the current project's platform is fetched from the
 * host's build API and cached per host and platform; an open-ended object schema stands in when there is no host or
 * the request fails.
 */
export class WeFileSchemaProvider implements vscode.TextDocumentContentProvider, vscode.Disposable {
  private readonly changed: vscode.EventEmitter<vscode.Uri> = new vscode.EventEmitter<vscode.Uri>()
  /** Fires with the schema URI when its content may have changed, so VS Code reloads it. */
  public readonly onDidChange: vscode.Event<vscode.Uri> = this.changed.event
  private readonly cache: Map<string, string> = new Map<string, string>()
  private readonly registration: vscode.Disposable = vscode.workspace.registerTextDocumentContentProvider(WeFiles.SCHEME, this)

  /**
   * Creates the provider; the `warpengine-schema` scheme is registered as the object is created.
   *
   * @param hosts - Tells the current host.
   * @param connection - Opens the host's build API.
   * @param projects - Tells the current project and its platform.
   */
  public constructor(private readonly hosts: HostService, private readonly connection: ConnectionService, private readonly projects: ProjectRegistry) {}

  /**
   * Provides the schema a URI names: a bundled one, or the metadata schema of the current project's platform.
   *
   * @param uri - The schema's URI.
   * @returns The schema as JSON text; the open-ended schema for an unknown URI, or when there is no current project or platform.
   */
  public async provideTextDocumentContent(uri: vscode.Uri): Promise<string> {
    const file: WeFile | null = WeFiles.bySchemaPath(uri.path)
    if (file === null) return EMPTY
    if (file.schema !== null) return JSON.stringify(file.schema)
    const platform: string | undefined = this.projects.current()?.platformName
    return platform ? this.schema(platform) : EMPTY
  }

  /**
   * Fetches a platform's metadata schema from the current host, or from the cache.
   *
   * @param platform - The platform name.
   * @returns The schema as JSON text; the open-ended schema when no host is set or the request fails (not cached then).
   */
  public async schema(platform: string): Promise<string> {
    const host: Host | null = this.hosts.current()
    if (!host) return EMPTY
    const key = `${host.url}#${platform}`
    const cached: string | undefined = this.cache.get(key)
    if (cached) return cached
    try {
      const text: string = JSON.stringify(await this.connection.build().metadataSchema(platform))
      this.cache.set(key, text)
      return text
    } catch {
      return EMPTY
    }
  }

  /** Tells VS Code the host's schemas changed, such as after the current project changed. */
  public announce(): void {
    for (const file of WeFiles.ALL.filter((each: WeFile) => each.source === 'host-metadata')) this.changed.fire(vscode.Uri.parse(WeFiles.schemaUri(file)))
  }

  /** Empties the cache and announces the change, after the current host changed. */
  public forgetHost(): void {
    this.cache.clear()
    this.announce()
  }

  /** Unregisters the scheme and releases the event emitter. */
  public dispose(): void {
    this.registration.dispose()
    this.changed.dispose()
  }
}
