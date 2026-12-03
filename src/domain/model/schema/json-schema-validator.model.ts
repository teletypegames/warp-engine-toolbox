/**
 * A small JSON Schema validator for exactly the subset in {@link domain/model/schema/json-schema.model!JsonSchemas.KEYWORDS}:
 * what the WarpEngine files' schemas use, without a dependency.
 *
 * @module
 */
import { msg } from '@/domain/model/shared/message.model'
import { JsonPointers, JsonSchemas } from '@/domain/model/schema/json-schema.model'
import type { JsonSchema, JsonSchemaType, SchemaProblem } from '@/domain/model/schema/json-schema.model'
import type { Message } from '@/domain/model/shared/message.model'

const URI = /^[A-Za-z][A-Za-z0-9+.-]*:\S*$/

/** Where the validator is and where it writes its problems. */
interface Visit {
  readonly pointer: string
  readonly problems: SchemaProblem[]
}

/** Validates JSON values against a schema of the supported subset. */
export class JsonSchemaValidator {
  /**
   * Validates a value.
   *
   * The annotations (`$schema`, `title`, `description`, `examples`) are not checked; of the formats only `uri` is,
   * loosely (a scheme, a colon, no white space); a present `deprecated` member is a warning.
   *
   * @param schema - The schema as JSON data.
   * @param value - The parsed JSON value.
   * @returns The problems in document order; none when the value is valid.
   * @throws {@link domain/model/shared/message.model!DomainError} When the schema uses a keyword outside the subset.
   */
  public static validate(schema: unknown, value: unknown): SchemaProblem[] {
    JsonSchemas.assertSupported(schema)
    const problems: SchemaProblem[] = []
    JsonSchemaValidator.node(schema as JsonSchema, value, { pointer: '', problems })
    return problems
  }

  /**
   * The JSON type of a value as the `type` keyword names it.
   *
   * @param value - The parsed JSON value.
   * @returns `integer` for a whole number, else the most specific type.
   */
  public static typeOf(value: unknown): JsonSchemaType {
    if (value === null) return 'null'
    if (Array.isArray(value)) return 'array'
    if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number'
    return typeof value as JsonSchemaType
  }

  private static node(schema: JsonSchema, value: unknown, at: Visit): void {
    if (!JsonSchemaValidator.typeMatches(schema, value, at)) return
    JsonSchemaValidator.enumMatches(schema, value, at)
    if (typeof value === 'string') JsonSchemaValidator.text(schema, value, at)
    if (typeof value === 'number') JsonSchemaValidator.number(schema, value, at)
    if (JsonSchemaValidator.typeOf(value) === 'object') JsonSchemaValidator.object(schema, value as Record<string, unknown>, at)
    if (Array.isArray(value) && schema.items !== undefined) {
      const items: JsonSchema = schema.items
      value.forEach((item: unknown, index: number) => { JsonSchemaValidator.node(items, item, { pointer: JsonPointers.child(at.pointer, String(index)), problems: at.problems }) })
    }
  }

  private static typeMatches(schema: JsonSchema, value: unknown, at: Visit): boolean {
    if (schema.type === undefined) return true
    const types: readonly JsonSchemaType[] = typeof schema.type === 'string' ? [schema.type] : schema.type
    const actual: JsonSchemaType = JsonSchemaValidator.typeOf(value)
    if (types.includes(actual) || (actual === 'integer' && types.includes('number'))) return true
    JsonSchemaValidator.error(at, msg('Expected {0}, found {1}.', types.join(' or '), actual))
    return false
  }

  private static enumMatches(schema: JsonSchema, value: unknown, at: Visit): void {
    if (schema.enum === undefined) return
    const text: string = JSON.stringify(value)
    if (!schema.enum.some((allowed: unknown) => JSON.stringify(allowed) === text)) JsonSchemaValidator.error(at, msg('{0} is not one of {1}.', text, schema.enum.map((allowed: unknown) => JSON.stringify(allowed)).join(', ')))
  }

  private static text(schema: JsonSchema, value: string, at: Visit): void {
    const length: number = Array.from(value).length
    if (schema.minLength !== undefined && length < schema.minLength) JsonSchemaValidator.error(at, msg('Too short: at least {0} characters.', schema.minLength))
    if (schema.maxLength !== undefined && length > schema.maxLength) JsonSchemaValidator.error(at, msg('Too long: at most {0} characters.', schema.maxLength))
    JsonSchemaValidator.shape(schema, value, at)
  }

  private static shape(schema: JsonSchema, value: string, at: Visit): void {
    if (schema.pattern !== undefined && !new RegExp(schema.pattern, 'u').test(value)) JsonSchemaValidator.error(at, msg('Does not match the pattern {0}.', schema.pattern))
    if (schema.format === 'uri' && !URI.test(value)) JsonSchemaValidator.error(at, msg('Not a URI: {0}.', value))
  }

  private static number(schema: JsonSchema, value: number, at: Visit): void {
    if (schema.minimum !== undefined && value < schema.minimum) JsonSchemaValidator.error(at, msg('{0} is below the minimum {1}.', value, schema.minimum))
    if (schema.maximum !== undefined && value > schema.maximum) JsonSchemaValidator.error(at, msg('{0} is above the maximum {1}.', value, schema.maximum))
  }

  private static object(schema: JsonSchema, value: Record<string, unknown>, at: Visit): void {
    for (const name of schema.required ?? []) {
      if (!Object.hasOwn(value, name)) JsonSchemaValidator.error(at, msg('The member "{0}" is missing.', name))
    }
    for (const [name, member] of Object.entries(value)) JsonSchemaValidator.member(schema, name, member, { pointer: JsonPointers.child(at.pointer, name), problems: at.problems })
  }

  private static member(schema: JsonSchema, name: string, value: unknown, at: Visit): void {
    const named: JsonSchema | undefined = schema.properties && Object.hasOwn(schema.properties, name) ? schema.properties[name] : undefined
    const nested: JsonSchema | boolean = named ?? schema.additionalProperties ?? true
    if (nested === false) JsonSchemaValidator.error(at, msg('The member "{0}" is not allowed here.', name))
    if (typeof nested !== 'object') return
    if (nested.deprecated === true) at.problems.push({ pointer: at.pointer, message: msg('The member "{0}" is deprecated.', name), severity: 'warning' })
    JsonSchemaValidator.node(nested, value, at)
  }

  private static error(at: Visit, message: Message): void {
    at.problems.push({ pointer: at.pointer, message, severity: 'error' })
  }
}
