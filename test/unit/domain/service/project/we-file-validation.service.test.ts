import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { WeFileValidationService } from '../../../../../src/domain/service/project/we-file-validation.service'
import { JsonPointers } from '../../../../../src/domain/model/schema/json-schema.model'
import { formatMessage } from '../../../../../src/domain/model/shared/message.model'
import { MemoryFiles } from '../../../fakes'
import type { SchemaProblem } from '../../../../../src/domain/model/schema/json-schema.model'
import type { WeFileCheck } from '../../../../../src/domain/service/project/we-file-validation.service'

const METADATA_SCHEMA = { type: 'object', properties: { name: { type: 'string', minLength: 1 }, shelf_name: { type: 'string', deprecated: true } }, required: ['name'] }

function service(files: Record<string, string>, schema: () => Promise<unknown> = async () => Promise.resolve(METADATA_SCHEMA)): WeFileValidationService {
  return new WeFileValidationService(new MemoryFiles(files), { metadataSchema: schema })
}

function lines(checks: readonly WeFileCheck[]): string[] {
  return checks.flatMap((check: WeFileCheck) => [
    ...check.problems.map((problem: SchemaProblem) => `${check.file} ${problem.severity} ${JsonPointers.display(problem.pointer)} ${formatMessage(problem.message)}`),
    ...(check.skipped ? [`${check.file} skipped ${formatMessage(check.skipped)}`] : [])
  ])
}

describe('WeFileValidationService', () => {
  it('validates every WarpEngine file at the root and warns about an unknown one', async () => {
    const checks: WeFileCheck[] = await service({
      '/p/we.metadata.json': '{"name":"","shelf_name":"X"}',
      '/p/we.paint.json': '{"colors":{"c64":{"default":{"background":0,"d022":0,"d023":0,"d025":0,"d026":0}}},"exports":{}}',
      '/p/we.sound.json': '{}',
      '/p/package.json': '{}'
    }).validate({ folder: '/p', platform: 'c64' })
    assert.deepEqual(checks.map((check: WeFileCheck) => check.file), ['we.metadata.json', 'we.paint.json', 'we.sound.json'])
    assert.deepEqual(lines(checks), [
      'we.metadata.json error /name Too short: at least 1 characters.',
      'we.metadata.json warning /shelf_name The member "shelf_name" is deprecated.',
      'we.sound.json warning / Unknown WarpEngine file we.sound.json; the known ones are we.metadata.json, we.paint.json.'
    ])
  })

  it('validates the older metadata.json with the metadata schema and reports a file that is not JSON', async () => {
    const checks: WeFileCheck[] = await service({ '/p/metadata.json': '{}', '/p/we.paint.json': '{"colors": ' }).validate({ folder: '/p', platform: 'c64' })
    assert.equal(lines(checks)[0], 'metadata.json error / The member "name" is missing.')
    assert.match(lines(checks)[1] ?? '', /^we\.paint\.json error \/ Not valid JSON: /)
  })

  it('skips the metadata schema without a platform but still validates we.paint.json', async () => {
    const checks: WeFileCheck[] = await service({ '/p/we.metadata.json': '{}', '/p/we.paint.json': '{"version":1}' }).validate({ folder: '/p', platform: null })
    assert.deepEqual(lines(checks), [
      'we.metadata.json skipped The metadata schema is not checked: the project\'s platform is not known.',
      'we.paint.json error /version The member "version" is not allowed here.'
    ])
  })

  it('reports a host that does not answer and a host schema with an unsupported keyword as errors', async () => {
    const down: WeFileCheck[] = await service({ '/p/we.metadata.json': '{}' }, async () => Promise.reject(new Error('connection refused'))).validate({ folder: '/p', platform: 'c64' })
    assert.deepEqual(lines(down), ['we.metadata.json error / The host\'s metadata schema of the c64 platform could not be fetched: connection refused'])
    const grown: WeFileCheck[] = await service({ '/p/we.metadata.json': '{}' }, async () => Promise.resolve({ type: 'object', properties: { tags: { type: 'array', minItems: 1 } } })).validate({ folder: '/p', platform: 'c64' })
    assert.deepEqual(lines(grown), ['we.metadata.json error / The schema uses the keyword "minItems" (at /properties/tags/minItems), which the WarpEngine validator does not support.'])
  })
})
