/**
 * The {@link domain/repository/host/application-key.repository!ApplicationKeyRepository} port implemented with the VS Code secret storage.
 *
 * @module
 */
import type * as vscode from 'vscode'
import type { ApplicationKeyRepository, ApplicationKeyScope } from '@/domain/repository/host/application-key.repository'

const STORE_KEY = 'warpengine.applicationKeys'

/** Keeps the application keys as one JSON object under the `warpengine.applicationKeys` secret. */
export class SecretApplicationKeyRepository implements ApplicationKeyRepository {
  /**
   * Creates the repository.
   *
   * @param secrets - The extension's secret storage.
   */
  public constructor(private readonly secrets: vscode.SecretStorage) {}

  /**
   * Reads a key.
   *
   * @param scope - The host and the software.
   * @returns The key, or `null` when none is stored or the secret is not valid JSON.
   */
  public async find(scope: ApplicationKeyScope): Promise<string | null> {
    return (await this.all()).get(SecretApplicationKeyRepository.id(scope)) ?? null
  }

  /**
   * Stores a key, replacing the earlier one.
   *
   * @param scope - The host and the software.
   * @param key - The key.
   */
  public async save(scope: ApplicationKeyScope, key: string): Promise<void> {
    await this.store((await this.all()).set(SecretApplicationKeyRepository.id(scope), key))
  }

  /**
   * Forgets a key.
   *
   * @param scope - The host and the software.
   */
  public async remove(scope: ApplicationKeyScope): Promise<void> {
    const keys: Map<string, string> = await this.all()
    if (keys.delete(SecretApplicationKeyRepository.id(scope))) await this.store(keys)
  }

  private static id(scope: ApplicationKeyScope): string {
    return `${scope.host} ${scope.name}`
  }

  private static parse(text: string): Map<string, string> {
    try {
      const stored: unknown = JSON.parse(text)
      const entries: [string, unknown][] = typeof stored === 'object' && stored !== null ? Object.entries(stored) : []
      return new Map<string, string>(entries.filter((entry: [string, unknown]): entry is [string, string] => typeof entry[1] === 'string'))
    } catch (error: unknown) {
      if (error instanceof SyntaxError) return new Map<string, string>()
      throw error
    }
  }

  private async all(): Promise<Map<string, string>> {
    return SecretApplicationKeyRepository.parse(await this.secrets.get(STORE_KEY) ?? '{}')
  }

  private async store(keys: ReadonlyMap<string, string>): Promise<void> {
    await this.secrets.store(STORE_KEY, JSON.stringify(Object.fromEntries(keys)))
  }
}
