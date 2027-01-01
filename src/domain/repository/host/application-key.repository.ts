/**
 * Port to the stored application keys.
 *
 * @module
 */

/** What an application key is for: one software on one host. */
export interface ApplicationKeyScope {
  /** The host URL. */
  readonly host: string
  /** The software name. */
  readonly name: string
}

/** Port to the application keys kept in secret storage. */
export interface ApplicationKeyRepository {
  /**
   * Reads a key.
   *
   * @param scope - The host and the software.
   * @returns The key, or `null` when none is stored.
   */
  find(scope: ApplicationKeyScope): Promise<string | null>
  /**
   * Stores a key, replacing the earlier one.
   *
   * @param scope - The host and the software.
   * @param key - The key.
   */
  save(scope: ApplicationKeyScope, key: string): Promise<void>
  /**
   * Forgets a key; one that is not stored is no error.
   *
   * @param scope - The host and the software.
   */
  remove(scope: ApplicationKeyScope): Promise<void>
}
