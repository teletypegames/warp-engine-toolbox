import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { JsonSchemaValidator } from '../../../../../src/domain/model/schema/json-schema-validator.model'
import { JsonPointers, JsonSchemas } from '../../../../../src/domain/model/schema/json-schema.model'
import { WeFiles } from '../../../../../src/domain/model/schema/we-file.model'
import { formatMessage } from '../../../../../src/domain/model/shared/message.model'
import { PaintSettingsFiles } from '../../../../../src/domain/model/paint/paint-settings.model'
import rabbit from './rabbitc64.we.paint.json'
import type { SchemaProblem } from '../../../../../src/domain/model/schema/json-schema.model'

const PAINT: unknown = WeFiles.of('we.paint.json')?.schema

function errors(value: unknown): string[] {
  return JsonSchemaValidator.validate(PAINT, value).map((problem: SchemaProblem) => `${JsonPointers.display(problem.pointer)} ${formatMessage(problem.message)}`)
}

describe('WeFiles', () => {
  it('recognises the we.<name>.json family, the registered files and their older names', () => {
    assert.equal(WeFiles.isWeFile('we.paint.json'), true)
    assert.equal(WeFiles.isWeFile('we.json'), false)
    assert.equal(WeFiles.isWeFile('metadata.json'), false)
    assert.equal(WeFiles.of('metadata.json')?.name, 'we.metadata.json')
    assert.equal(WeFiles.of('we.paint.json')?.source, 'bundled')
    assert.equal(WeFiles.isUnknown('we.sound.json'), true)
    assert.equal(WeFiles.isUnknown('we.paint.json'), false)
    assert.equal(WeFiles.isUnknown('package.json'), false)
    assert.equal(formatMessage(WeFiles.unknownMessage('we.sound.json')), 'Unknown WarpEngine file we.sound.json; the known ones are we.metadata.json, we.paint.json.')
  })

  it('names a schema URI for every file and finds the file from it', () => {
    assert.deepEqual(WeFiles.ALL.map((file) => WeFiles.schemaUri(file)), ['warpengine-schema://current/we.metadata.schema.json', 'warpengine-schema://current/we.paint.schema.json'])
    for (const file of WeFiles.ALL) assert.equal(WeFiles.bySchemaPath(new URL(WeFiles.schemaUri(file)).pathname), file)
    assert.equal(WeFiles.bySchemaPath(''), null)
    assert.equal(WeFiles.bySchemaPath('/metadata.schema.json'), null)
  })

  it('matches the contributes.jsonValidation of package.json', () => {
    const manifest = JSON.parse(readFileSync('package.json', 'utf8')) as { contributes: { jsonValidation: unknown } }
    assert.deepEqual(manifest.contributes.jsonValidation, WeFiles.jsonValidation(), 'package.json contributes.jsonValidation is out of step with WeFiles.ALL: copy WeFiles.jsonValidation() into it')
  })

  it('keeps every bundled schema to the keywords the validator supports and to a host-metadata or bundled source', () => {
    for (const file of WeFiles.ALL) {
      assert.equal(file.source === 'bundled', file.schema !== null, file.name)
      if (file.schema) assert.deepEqual([...JsonSchemas.keywords(file.schema)].filter((keyword: string) => !JsonSchemas.KEYWORDS.has(keyword)), [], file.name)
    }
  })
})

describe('the we.paint.json schema', () => {
  it('takes a real project file and what Paint writes', () => {
    assert.deepEqual(errors(rabbit), [])
    assert.deepEqual(errors(JSON.parse(PaintSettingsFiles.serialize({ colors: { c64: { default: { background: 0, d022: 11, d023: 12, d025: 1, d026: 2 } } }, exports: { 'a/b.aseprite': { path: 'gfx/b.png', columns: 4, padding: 0, extrude: 1, label: 'x' } } }))), [])
    assert.deepEqual(errors({}), [])
  })

  it('refuses wrong colors, wrong export settings and unknown top-level members', () => {
    assert.deepEqual(errors({ colors: { c64: { default: { background: 300, d022: 1, d023: 1, d025: 1, d026: 1.5, d027: 0 } } } }), [
      '/colors/c64/default/background 300 is above the maximum 255.',
      '/colors/c64/default/d026 Expected integer, found number.',
      '/colors/c64/default/d027 The member "d027" is not allowed here.'
    ])
    assert.deepEqual(errors({ colors: { c64: { dark: { background: 0 } } } }), [
      '/colors/c64/dark The member "d022" is missing.', '/colors/c64/dark The member "d023" is missing.',
      '/colors/c64/dark The member "d025" is missing.', '/colors/c64/dark The member "d026" is missing.'
    ])
    assert.deepEqual(errors({ exports: { 'assets_src/x.aseprite': { path: '', wrapper: 1, count: -1, flag: true } }, version: 1 }), [
      '/exports/assets_src~1x.aseprite/path Too short: at least 1 characters.',
      '/exports/assets_src~1x.aseprite/wrapper Expected string, found integer.',
      '/exports/assets_src~1x.aseprite/count -1 is below the minimum 0.',
      '/exports/assets_src~1x.aseprite/flag Expected string or number, found boolean.',
      '/version The member "version" is not allowed here.'
    ])
  })
})
