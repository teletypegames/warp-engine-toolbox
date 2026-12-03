/**
 * The registry of the WarpEngine project files, the `we.<name>.json` family at a project's root: each file's name,
 * the older names still validated with it and where its schema comes from. A new file is one row here.
 *
 * @module
 */
import { msg } from '@/domain/model/shared/message.model'
import paintSchema from '@/domain/model/schema/we.paint.schema.json'
import type { Message } from '@/domain/model/shared/message.model'
import type { JsonSchema } from '@/domain/model/schema/json-schema.model'

/** Where a file's schema comes from: the host's metadata schema of the project's platform, or a schema shipped with the toolbox. */
export type WeFileSchemaSource = 'host-metadata' | 'bundled'

/** One registered WarpEngine file. */
export interface WeFile {
  /** The file name at the project's root, `we.<name>.json`. */
  readonly name: string
  /** Older names validated with the same schema. */
  readonly aliases: readonly string[]
  /** Where the schema comes from. */
  readonly source: WeFileSchemaSource
  /** The schema of a `bundled` file; `null` for one the host serves. */
  readonly schema: JsonSchema | null
}

/** A `package.json` `contributes.jsonValidation` entry. */
export interface JsonValidationEntry {
  /** The file names the schema applies to. */
  readonly fileMatch: readonly string[]
  /** The schema's URI. */
  readonly url: string
}

/** The registry of the WarpEngine files and the rules of their names. */
export class WeFiles {
  /** The URI scheme the editor serves the schemas under. */
  public static readonly SCHEME: string = 'warpengine-schema'

  /** Every registered file. */
  public static readonly ALL: readonly WeFile[] = [
    { name: 'we.metadata.json', aliases: ['metadata.json'], source: 'host-metadata', schema: null },
    { name: 'we.paint.json', aliases: [], source: 'bundled', schema: paintSchema as JsonSchema }
  ]

  /**
   * Tells whether a file name is of the WarpEngine family.
   *
   * @param name - The file name, without its folder.
   * @returns `true` for `we.<name>.json`.
   */
  public static isWeFile(name: string): boolean {
    return /^we\.[^/\\]+\.json$/.test(name)
  }

  /**
   * The registered file of a name.
   *
   * @param name - The file name, without its folder.
   * @returns The file whose name or older name it is, or `null`.
   */
  public static of(name: string): WeFile | null {
    return WeFiles.ALL.find((file: WeFile) => file.name === name || file.aliases.includes(name)) ?? null
  }

  /**
   * Tells whether a name is a WarpEngine file the toolbox does not know.
   *
   * @param name - The file name, without its folder.
   * @returns `true` for a `we.<name>.json` not in the registry.
   */
  public static isUnknown(name: string): boolean {
    return WeFiles.isWeFile(name) && WeFiles.of(name) === null
  }

  /**
   * The URI the editor serves a file's schema under.
   *
   * @param file - The registered file.
   * @returns `warpengine-schema://current/<name without .json>.schema.json`.
   */
  public static schemaUri(file: WeFile): string {
    return `${WeFiles.SCHEME}://current/${file.name.replace(/\.json$/, '')}.schema.json`
  }

  /**
   * The registered file whose schema a URI path names.
   *
   * @param path - The URI's path, such as `/we.paint.schema.json`.
   * @returns The file, or `null`.
   */
  public static bySchemaPath(path: string): WeFile | null {
    return WeFiles.ALL.find((file: WeFile) => WeFiles.schemaUri(file) === `${WeFiles.SCHEME}://current${path}`) ?? null
  }

  /**
   * The `contributes.jsonValidation` entries `package.json` must hold.
   *
   * @returns One entry a file: its name and older names, its schema URI.
   */
  public static jsonValidation(): JsonValidationEntry[] {
    return WeFiles.ALL.map((file: WeFile) => ({ fileMatch: [file.name, ...file.aliases], url: WeFiles.schemaUri(file) }))
  }

  /**
   * What an unknown WarpEngine file is told.
   *
   * @param name - The file name.
   * @returns The message naming the known files.
   */
  public static unknownMessage(name: string): Message {
    return msg('Unknown WarpEngine file {0}; the known ones are {1}.', name, WeFiles.ALL.map((file: WeFile) => file.name).join(', '))
  }
}
