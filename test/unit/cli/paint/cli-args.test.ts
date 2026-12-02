import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { CliArgsParser } from '../../../../src/cli/paint/cli-args'
import { EditCli } from '../../../../src/cli/paint/edit.cli'

describe('CliArgsParser.colors', () => {
  it('keeps only the keys given, checks the names and the profile\'s limit', () => {
    assert.deepEqual(CliArgsParser.colors(CliArgsParser.parse(['import', 'a.bin', '--colors', 'background=6,d022=11']), 15), { background: 6, d022: 11 })
    assert.equal(CliArgsParser.colors(CliArgsParser.parse(['import', 'a.bin']), 15), null)
    assert.throws(() => CliArgsParser.colors(CliArgsParser.parse(['import', '--colors', 'd021=1']), 15), /--colors takes/)
    assert.throws(() => CliArgsParser.colors(CliArgsParser.parse(['import', '--colors', 'background=16']), 15), /out of range, the colors are 0-15/)
    assert.deepEqual(CliArgsParser.colors(CliArgsParser.parse(['import', '--colors', 'background=113']), 127), { background: 113 })
  })
})

describe('EditCli.plan', () => {
  it('reads the edit options, with the tolerance and the anchor', () => {
    const plan = EditCli.plan(CliArgsParser.parse(['edit', 'paul.aseprite', '--remove-background', '--tolerance', '40', '--trim', '--resize', '50%', '--canvas', '64x32:bottom']), 32)
    assert.deepEqual(plan, { removeBackground: 40, trim: true, resize: { kind: 'percent', percent: 50 }, canvas: { size: { width: 64, height: 32 }, anchor: { x: 0.5, y: 1 } } })
    assert.equal(EditCli.plan(CliArgsParser.parse(['edit', 'a', '--remove-background']), 32).removeBackground, 32)
  })

  it('refuses no step, an unreadable size, a bad anchor or tolerance', () => {
    assert.throws(() => EditCli.plan(CliArgsParser.parse(['edit', 'a']), 32))
    assert.throws(() => EditCli.plan(CliArgsParser.parse(['edit', 'a', '--resize', 'big']), 32))
    assert.throws(() => EditCli.plan(CliArgsParser.parse(['edit', 'a', '--canvas', '10x10:middle']), 32))
    assert.throws(() => EditCli.plan(CliArgsParser.parse(['edit', 'a', '--remove-background', '--tolerance', '300']), 32))
  })
})
