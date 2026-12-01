import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { CliArgsParser } from '../../../../src/cli/paint/cli-args'

describe('CliArgsParser.colors', () => {
  it('keeps only the keys given, checks the names and the profile\'s limit', () => {
    assert.deepEqual(CliArgsParser.colors(CliArgsParser.parse(['import', 'a.bin', '--colors', 'background=6,d022=11']), 15), { background: 6, d022: 11 })
    assert.equal(CliArgsParser.colors(CliArgsParser.parse(['import', 'a.bin']), 15), null)
    assert.throws(() => CliArgsParser.colors(CliArgsParser.parse(['import', '--colors', 'd021=1']), 15), /--colors takes/)
    assert.throws(() => CliArgsParser.colors(CliArgsParser.parse(['import', '--colors', 'background=16']), 15), /out of range, the colors are 0-15/)
    assert.deepEqual(CliArgsParser.colors(CliArgsParser.parse(['import', '--colors', 'background=113']), 127), { background: 113 })
  })
})
