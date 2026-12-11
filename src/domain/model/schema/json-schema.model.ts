/**
 * The JSON Schema subset the WarpEngine files use (draft 2020-12): the schema as plain data, the keywords the
 * validator knows, the problems it reports and the JSON pointers they carry.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import type { Message } from '@/domain/model/shared/message.model'

/** A JSON type name of the `type` keyword. */
export type JsonSchemaType = 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array' | 'null'

/** A schema of the supported subset; every member is optional, as in JSON Schema. */
export interface JsonSchema {
  /** The dialect, an annotation. */
  readonly $schema?: string
  /** A title, an annotation. */
  readonly title?: string
  /** A description, an annotation. */
  readonly description?: string
  /** Example values, an annotation. */
  readonly examples?: readonly unknown[]
  /** The type or the types the value may have. */
  readonly type?: JsonSchemaType | readonly JsonSchemaType[]
  /** The schemas of an object's named members. */
  readonly properties?: Readonly<Record<string, JsonSchema>>
  /** The members an object must have. */
  readonly required?: readonly string[]
  /** What the members not named in `properties` may be: `false` none, `true` anything, or a schema. */
  readonly additionalProperties?: boolean | JsonSchema
  /** The schema every element of an array must meet. */
  readonly items?: JsonSchema
  /** The values allowed. */
  readonly enum?: readonly unknown[]
  /** A regular expression a string must match (ECMAScript, Unicode mode). */
  readonly pattern?: string
  /** The fewest characters (code points) of a string. */
  readonly minLength?: number
  /** The most characters (code points) of a string. */
  readonly maxLength?: number
  /** The smallest number allowed. */
  readonly minimum?: number
  /** The largest number allowed. */
  readonly maximum?: number
  /** A string format: `uri` is checked loosely, every other format is ignored. */
  readonly format?: string
  /** `true` warns when the member is present. */
  readonly deprecated?: boolean
}

/** One problem of a validated value. */
export interface SchemaProblem {
  /** Where: a JSON pointer (RFC 6901) into the value, `''` for the whole document. */
  readonly pointer: string
  /** What is wrong. */
  readonly message: Message
  /** An error makes the file invalid; a warning (a deprecated member, an unknown file) does not. */
  readonly severity: 'error' | 'warning'
}

/** The rules of the schemas themselves. */
export class JsonSchemas {
  /** Every keyword the validator knows; a schema with any other keyword is refused, except a vendor annotation (`x-…`). */
  public static readonly KEYWORDS: ReadonlySet<string> = new Set([
    '$schema', 'title', 'description', 'examples', 'type', 'properties', 'required', 'additionalProperties', 'items',
    'enum', 'pattern', 'minLength', 'maxLength', 'minimum', 'maximum', 'format', 'deprecated'
  ])

  /**
   * Every keyword a schema uses, its nested schemas included.
   *
   * @param schema - The schema as JSON data.
   * @returns The keywords, each once.
   */
  public static keywords(schema: unknown): Set<string> {
    const found: Set<string> = new Set<string>()
    JsonSchemas.walk(schema, '', (keyword: string) => { found.add(keyword) })
    return found
  }

  /**
   * Checks that a schema uses only the keywords the validator knows; vendor annotations (`x-labels`, any `x-…`) are allowed and not checked.
   *
   * @param schema - The schema as JSON data.
   * @throws {@link domain/model/shared/message.model!DomainError} Naming the first unknown keyword and where it is.
   */
  public static assertSupported(schema: unknown): void {
    JsonSchemas.walk(schema, '', (keyword: string, pointer: string) => {
      if (!JsonSchemas.KEYWORDS.has(keyword) && !keyword.startsWith('x-')) throw new DomainError(msg('The schema uses the keyword "{0}" (at {1}), which the WarpEngine validator does not support.', keyword, JsonPointers.display(pointer)))
    })
  }

  private static walk(schema: unknown, pointer: string, visit: (keyword: string, pointer: string) => void): void {
    if (typeof schema !== 'object' || schema === null || Array.isArray(schema)) return
    const record: Record<string, unknown> = schema as Record<string, unknown>
    for (const keyword of Object.keys(record)) visit(keyword, JsonPointers.child(pointer, keyword))
    const properties: unknown = record['properties']
    if (typeof properties === 'object' && properties !== null) {
      for (const [name, nested] of Object.entries(properties)) JsonSchemas.walk(nested, JsonPointers.child(JsonPointers.child(pointer, 'properties'), name), visit)
    }
    JsonSchemas.walk(record['additionalProperties'], JsonPointers.child(pointer, 'additionalProperties'), visit)
    JsonSchemas.walk(record['items'], JsonPointers.child(pointer, 'items'), visit)
  }
}

/** JSON pointers (RFC 6901). */
export class JsonPointers {
  /**
   * The pointer of a member.
   *
   * @param pointer - The parent's pointer.
   * @param key - The member's name or the item's index.
   * @returns The member's pointer, `~` written as `~0` and `/` as `~1`.
   */
  public static child(pointer: string, key: string | number): string {
    return `${pointer}/${String(key).replaceAll('~', '~0').replaceAll('/', '~1')}`
  }

  /**
   * A pointer as a report shows it.
   *
   * @param pointer - The pointer.
   * @returns The pointer, or `/` for the whole document.
   */
  public static display(pointer: string): string {
    return pointer === '' ? '/' : pointer
  }
}
