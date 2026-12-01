import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { ImportSources } from '../../../../../src/domain/model/paint/import-source.model'

describe('ImportSources colors', () => {
  it('checks the given colors: the needed keys, the range, the others 0', () => {
    assert.deepEqual(ImportSources.colors({ background: 6 }, ['background'], 15), { background: 6, d022: 0, d023: 0, d025: 0, d026: 0 })
    assert.throws(() => ImportSources.colors({ d025: 1 }, ['d025', 'd026'], 15), /missing: d026/)
    assert.throws(() => ImportSources.colors({ background: 200 }, ['background'], 127), /out of range: the colors are 0–127/)
  })

  it('compares only the given keys with the stored colors', () => {
    const stored = { background: 6, d022: 11, d023: 12, d025: 1, d026: 2 }
    assert.ok(!ImportSources.differ({ background: 6 }, stored))
    assert.ok(ImportSources.differ({ background: 6, d022: 1 }, stored))
    assert.equal(ImportSources.colorText({ background: 6, d022: 11 }), 'background=6, d022=11')
  })
})
