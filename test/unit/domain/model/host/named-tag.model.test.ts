import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { NamedTags } from '@/domain/model/host/named-tag.model'

const SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    tags: {
      type: 'object',
      properties: {
        origin: { type: ['string', 'null'], enum: ['original', 'adaptation', null], description: 'Origin: Where the idea comes from', 'x-labels': { original: 'Original idea', adaptation: 'Adaptation' } },
        mood: { type: ['string', 'null'], enum: ['calm', null] },
        free: { type: 'string' }
      },
      additionalProperties: { type: ['string', 'null'] }
    }
  }
}

describe('NamedTags.fromSchema', () => {
  it('reads every tag with its values and labels in the schema order', () => {
    assert.deepEqual(NamedTags.fromSchema(SCHEMA), [
      { key: 'origin', label: 'Origin', description: 'Where the idea comes from', values: [{ key: 'original', label: 'Original idea' }, { key: 'adaptation', label: 'Adaptation' }] },
      { key: 'mood', label: 'mood', description: null, values: [{ key: 'calm', label: 'calm' }] }
    ])
  })

  it('gives no tags for a schema without a tags property', () => {
    assert.deepEqual(NamedTags.fromSchema({ type: 'object', properties: { name: { type: 'string' } } }), [])
    assert.deepEqual(NamedTags.fromSchema(null), [])
  })
})

describe('NamedTags.parse and format', () => {
  it('reads a JSON object, blank and non-string values as null', () => {
    assert.deepEqual(NamedTags.parse({ origin: 'adaptation', content: null, other: '' }), { origin: 'adaptation', content: null, other: null })
    assert.deepEqual(NamedTags.parse(['origin']), {})
    assert.deepEqual(NamedTags.parse(undefined), {})
  })

  it('reads the Lua header form', () => {
    assert.deepEqual(NamedTags.parse('origin=adaptation, content=handwritten; mood:calm, gone='), { origin: 'adaptation', content: 'handwritten', mood: 'calm', gone: null })
  })

  it('writes the Lua header form without the removed tags', () => {
    assert.equal(NamedTags.format({ origin: 'adaptation', gone: null, content: 'handwritten' }), 'origin=adaptation, content=handwritten')
    assert.equal(NamedTags.format({ gone: null }), '')
  })
})
