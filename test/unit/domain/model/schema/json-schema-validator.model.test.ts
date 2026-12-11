import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { JsonSchemaValidator } from '@/domain/model/schema/json-schema-validator.model'
import { JsonPointers, JsonSchemas } from '@/domain/model/schema/json-schema.model'
import { DomainError, formatMessage } from '@/domain/model/shared/message.model'
import type { SchemaProblem } from '@/domain/model/schema/json-schema.model'

function lines(schema: unknown, value: unknown): string[] {
  return JsonSchemaValidator.validate(schema, value).map((problem: SchemaProblem) => `${problem.severity} ${JsonPointers.display(problem.pointer)} ${formatMessage(problem.message)}`)
}

describe('JsonSchemaValidator', () => {
  it('checks type, with integer, number and arrays of types', () => {
    assert.deepEqual(lines({ type: 'string' }, 'a'), [])
    assert.deepEqual(lines({ type: 'string' }, 3), ['error / Expected string, found integer.'])
    assert.deepEqual(lines({ type: 'integer' }, 3), [])
    assert.deepEqual(lines({ type: 'integer' }, 3.5), ['error / Expected integer, found number.'])
    assert.deepEqual(lines({ type: 'number' }, 3), [])
    assert.deepEqual(lines({ type: ['string', 'number'] }, 2.5), [])
    assert.deepEqual(lines({ type: ['string', 'number'] }, true), ['error / Expected string or number, found boolean.'])
    assert.deepEqual(lines({ type: 'object' }, []), ['error / Expected object, found array.'])
    assert.deepEqual(lines({ type: 'null' }, null), [])
  })

  it('checks properties, required and additionalProperties as a boolean or a schema', () => {
    const schema = { type: 'object', properties: { name: { type: 'string' } }, required: ['name', 'title'], additionalProperties: false }
    assert.deepEqual(lines(schema, { name: 1, extra: true }), [
      'error / The member "title" is missing.',
      'error /name Expected string, found integer.',
      'error /extra The member "extra" is not allowed here.'
    ])
    assert.deepEqual(lines({ type: 'object', additionalProperties: { type: 'integer' } }, { a: 1, b: 'x' }), ['error /b Expected integer, found string.'])
    assert.deepEqual(lines({ type: 'object', additionalProperties: true }, { a: 1 }), [])
    assert.deepEqual(lines({ type: 'object', properties: { toString: { type: 'string' } } }, { constructor: 1 }), [])
  })

  it('checks enum, pattern, minLength and maxLength (in code points), minimum and maximum', () => {
    assert.deepEqual(lines({ enum: ['a', 1] }, 'b'), ['error / "b" is not one of "a", 1.'])
    assert.deepEqual(lines({ enum: ['a', 1] }, 1), [])
    assert.deepEqual(lines({ pattern: '^[a-z]+$' }, 'Ab'), ['error / Does not match the pattern ^[a-z]+$.'])
    assert.deepEqual(lines({ minLength: 2 }, '\u{1F600}'), ['error / Too short: at least 2 characters.'])
    assert.deepEqual(lines({ maxLength: 1 }, '\u{1F600}'), [])
    assert.deepEqual(lines({ maxLength: 1 }, 'ab'), ['error / Too long: at most 1 characters.'])
    assert.deepEqual(lines({ minimum: 0, maximum: 255 }, -1), ['error / -1 is below the minimum 0.'])
    assert.deepEqual(lines({ minimum: 0, maximum: 255 }, 256), ['error / 256 is above the maximum 255.'])
  })

  it('checks the uri format loosely and ignores every other format and the annotations', () => {
    assert.deepEqual(lines({ format: 'uri' }, 'https://teletypegames.org/x'), [])
    assert.deepEqual(lines({ format: 'uri' }, 'not a uri'), ['error / Not a URI: not a uri.'])
    assert.deepEqual(lines({ format: 'email', $schema: 'x', title: 't', description: 'd', examples: [1] }, 'anything'), [])
  })

  it('warns about a deprecated member and still validates it', () => {
    assert.deepEqual(lines({ properties: { old: { type: 'string', deprecated: true } } }, { old: 1 }), [
      'warning /old The member "old" is deprecated.',
      'error /old Expected string, found integer.'
    ])
  })

  it('escapes ~ and / in the pointers', () => {
    const schema = { additionalProperties: { additionalProperties: { properties: { count: { minimum: 0 } } } } }
    assert.deepEqual(lines(schema, { exports: { 'assets_src/x~1.aseprite': { count: -1 } } }), ['error /exports/assets_src~1x~01.aseprite/count -1 is below the minimum 0.'])
    assert.equal(JsonPointers.child('', 'a/b~c'), '/a~1b~0c')
  })

  it('refuses a schema with an unsupported keyword, naming it, even where the value does not reach', () => {
    assert.throws(() => JsonSchemaValidator.validate({ properties: { list: { type: 'array', minItems: 1 } } }, {}), (error: unknown) => {
      assert.ok(error instanceof DomainError)
      assert.match(error.message, /keyword "minItems" \(at \/properties\/list\/minItems\)/)
      return true
    })
    assert.throws(() => JsonSchemaValidator.validate({ additionalProperties: { oneOf: [] } }, {}), /keyword "oneOf"/)
    assert.deepEqual([...JsonSchemas.keywords({ type: 'object', properties: { a: { minimum: 1 } } })].sort(), ['minimum', 'properties', 'type'])
  })
  it('accepts vendor annotations such as the named tags\' x-labels', () => {
    const schema = { properties: { tags: { type: 'object', properties: { origin: { type: ['string', 'null'], enum: ['original', null], 'x-labels': { original: 'Original idea' } } } } } }
    assert.deepEqual(lines(schema, { tags: { origin: null } }), [])
    assert.deepEqual(lines(schema, { tags: { origin: 'remake' } }), ['error /tags/origin "remake" is not one of "original", null.'])
  })

  it('checks every element of an array against items', () => {
    assert.deepEqual(lines({ type: 'array', items: { type: 'integer', minimum: 1 } }, [1, 0, 'a']), ['error /1 0 is below the minimum 1.', 'error /2 Expected integer, found string.'])
    assert.deepEqual([...JsonSchemas.keywords({ items: { type: 'string' } })].sort(), ['items', 'type'])
  })
})
