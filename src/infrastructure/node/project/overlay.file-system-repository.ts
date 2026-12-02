/**
 * A file system that keeps its writes in memory over another one: a dry run of an export, whose writes are then
 * compared with the files on disk.
 *
 * @module
 */
import type { DryRunFileSystemRepository, FileQuery, FileSystemRepository } from '../../../domain/repository/project/file-system.repository'

/** A file a dry run would change. */
export interface OverlayChange {
  /** The absolute path. */
  readonly path: string
  /** `new` when it does not exist yet, `changed` when its content differs. */
  readonly kind: 'new' | 'changed'
}

/** Reads from the base file system, keeps every write in memory, and tells which writes differ from the base. */
export class OverlayFileSystemRepository implements DryRunFileSystemRepository {
  private readonly written: Map<string, Uint8Array> = new Map<string, Uint8Array>()
  private readonly deleted: Set<string> = new Set<string>()

  /**
   * Creates the overlay.
   *
   * @param base - The file system read through and compared with.
   */
  public constructor(private readonly base: FileSystemRepository) {}

  /**
   * Reads a text file: the written version, or the base's.
   *
   * @param path - The absolute path.
   * @returns The text, or `null` when there is no such file.
   */
  public async readText(path: string): Promise<string | null> {
    if (this.deleted.has(path)) return null
    const kept: Uint8Array | undefined = this.written.get(path)
    return kept === undefined ? this.base.readText(path) : new TextDecoder().decode(kept)
  }

  /**
   * Keeps a text file in memory.
   *
   * @param path - The absolute path.
   * @param text - The text.
   */
  public async writeText(path: string, text: string): Promise<void> {
    this.deleted.delete(path)
    this.written.set(path, new TextEncoder().encode(text))
    return Promise.resolve()
  }

  /**
   * Reads a file: the written version, or the base's.
   *
   * @param path - The absolute path.
   * @returns The bytes.
   * @throws Error When the file was deleted in the overlay.
   */
  public async readBytes(path: string): Promise<Uint8Array> {
    if (this.deleted.has(path)) throw new Error(`${path} was deleted`)
    return this.written.get(path) ?? this.base.readBytes(path)
  }

  /**
   * Keeps a file in memory.
   *
   * @param path - The absolute path.
   * @param bytes - The bytes.
   */
  public async writeBytes(path: string, bytes: Uint8Array): Promise<void> {
    this.deleted.delete(path)
    this.written.set(path, Uint8Array.from(bytes))
    return Promise.resolve()
  }

  /**
   * Deletes a file in memory only: the base keeps it, the overlay no longer has it.
   *
   * @param path - The absolute path.
   */
  public async delete(path: string): Promise<void> {
    this.written.delete(path)
    this.deleted.add(path)
    return Promise.resolve()
  }

  /**
   * Tells whether a file exists, written or in the base, and not deleted in the overlay.
   *
   * @param path - The absolute path.
   * @returns `true` when it exists.
   */
  public async exists(path: string): Promise<boolean> {
    if (this.deleted.has(path)) return false
    return this.written.has(path) || this.base.exists(path)
  }

  /**
   * Finds files in the base (a dry run does not add files a later step searches for).
   *
   * @param query - The folder, the glob, the glob to leave out and the most to return.
   * @returns The absolute paths.
   */
  public async find(query: FileQuery): Promise<string[]> {
    return this.base.find(query)
  }

  /**
   * Tells when a file was last changed in the base.
   *
   * @param path - The absolute path.
   * @returns The time in milliseconds.
   */
  public async modifiedAt(path: string): Promise<number> {
    return this.base.modifiedAt(path)
  }

  /**
   * Compares every write with the base.
   *
   * @returns The files the writes would create or change, by path.
   */
  public async changes(): Promise<OverlayChange[]> {
    const out: OverlayChange[] = []
    for (const [path, bytes] of [...this.written.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (!(await this.base.exists(path))) out.push({ path, kind: 'new' })
      else if (!OverlayFileSystemRepository.same(await this.base.readBytes(path), bytes)) out.push({ path, kind: 'changed' })
    }
    return out
  }

  private static same(a: Uint8Array, b: Uint8Array): boolean {
    return a.length === b.length && a.every((value: number, index: number) => value === b[index])
  }
}
