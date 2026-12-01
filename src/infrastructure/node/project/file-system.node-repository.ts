/**
 * The project's files through `node:fs`, for the command line (the editor uses the VS Code workspace file system).
 *
 * @module
 */
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, relative, sep } from 'node:path'
import type { FileQuery, FileSystemRepository } from '../../../domain/repository/project/file-system.repository'

const SKIPPED: ReadonlySet<string> = new Set(['.git', 'node_modules', 'dist'])

/** Reads and writes files with `node:fs`; {@link NodeFileSystemRepository.find} walks the folder itself. */
export class NodeFileSystemRepository implements FileSystemRepository {
  /**
   * Reads a text file.
   *
   * @param path - The absolute path.
   * @returns The text, or `null` when there is no such file.
   */
  public async readText(path: string): Promise<string | null> {
    return (await this.exists(path)) ? readFile(path, 'utf8') : null
  }

  /**
   * Writes a text file, making its folder.
   *
   * @param path - The absolute path.
   * @param text - The text.
   */
  public async writeText(path: string, text: string): Promise<void> {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, text, 'utf8')
  }

  /**
   * Reads a file.
   *
   * @param path - The absolute path.
   * @returns The bytes.
   */
  public async readBytes(path: string): Promise<Uint8Array> {
    return new Uint8Array(await readFile(path))
  }

  /**
   * Writes a file, making its folder.
   *
   * @param path - The absolute path.
   * @param bytes - The bytes.
   */
  public async writeBytes(path: string, bytes: Uint8Array): Promise<void> {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, bytes)
  }

  /**
   * Deletes a file with `rm`; a missing file is no error.
   *
   * @param path - The absolute path.
   */
  public async delete(path: string): Promise<void> {
    await rm(path, { force: true })
  }

  /**
   * Tells whether a file or folder exists.
   *
   * @param path - The absolute path.
   * @returns `true` when it exists.
   */
  public async exists(path: string): Promise<boolean> {
    return stat(path).then(() => true, () => false)
  }

  /**
   * Finds files under a folder by a glob (`**`, `*`, `{a,b}`), skipping `.git`, `node_modules` and `dist`.
   *
   * @param query - The folder, the glob, the glob to leave out and the most to return.
   * @returns The absolute paths, sorted.
   */
  public async find(query: FileQuery): Promise<string[]> {
    const include: RegExp = NodeFileSystemRepository.glob(query.include)
    const exclude: RegExp | null = query.exclude === null ? null : NodeFileSystemRepository.glob(query.exclude)
    const found: string[] = (await this.walk(query.folder)).filter((path: string) => {
      const name: string = relative(query.folder, path).split(sep).join('/')
      return include.test(name) && !(exclude?.test(name) ?? false)
    })
    return found.sort().slice(0, query.limit)
  }

  /**
   * Tells when a file was last changed.
   *
   * @param path - The absolute path.
   * @returns The time in milliseconds.
   */
  public async modifiedAt(path: string): Promise<number> {
    return (await stat(path)).mtimeMs
  }

  private async walk(folder: string): Promise<string[]> {
    const entries = await readdir(folder, { withFileTypes: true })
    const nested: string[][] = await Promise.all(entries.filter((entry) => !SKIPPED.has(entry.name)).map(async (entry) => {
      const path: string = join(folder, entry.name)
      return entry.isDirectory() ? this.walk(path) : [path]
    }))
    return nested.flat()
  }

  private static glob(pattern: string): RegExp {
    const source: string = pattern.split(/(\*\*\/|\*\*|\*|\{[^}]*\}|[.+^$()|[\]\\?])/).map((part: string) => {
      if (part === '**/') return '(?:.*/)?'
      if (part === '**') return '.*'
      if (part === '*') return '[^/]*'
      if (part.startsWith('{')) return `(?:${part.slice(1, -1).split(',').join('|')})`
      return part.length === 1 && '.+^$()|[]\\?'.includes(part) ? `\\${part}` : part
    }).join('')
    return new RegExp(`^${source}$`)
  }
}
