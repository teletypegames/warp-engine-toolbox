import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { ExportWrappers } from '../../../../../src/domain/model/paint/export-wrapper.model'

describe('ExportWrappers targets', () => {
  it('gives a source its form\'s extension and keeps a known binary one', () => {
    assert.equal(ExportWrappers.target('gfx/a.bin', 'acme'), 'gfx/a.asm')
    assert.equal(ExportWrappers.target('gfx/a.asm', 'c'), 'gfx/a.c')
    assert.equal(ExportWrappers.target('gfx/a.kla', 'bin'), 'gfx/a.kla')
    assert.equal(ExportWrappers.target('gfx/a.64c', 'bin'), 'gfx/a.64c')
    assert.equal(ExportWrappers.target('gfx/a.asm', 'bin'), 'gfx/a.bin')
    assert.equal(ExportWrappers.target('gfx/a', 'bin'), 'gfx/a.bin')
  })

  it('accepts only a path the export writes as it is', () => {
    assert.ok(ExportWrappers.accepts('gfx/a.prg', 'bin'))
    assert.ok(!ExportWrappers.accepts('gfx/a.txt', 'bin'))
    assert.ok(ExportWrappers.accepts('gfx/a.asm', 'acme'))
    assert.ok(!ExportWrappers.accepts('gfx/a.s', 'acme'))
    assert.ok(!ExportWrappers.accepts('gfx/a', 'acme'))
    assert.ok(ExportWrappers.accepts('gfx/a.png', null))
    assert.ok(!ExportWrappers.accepts('gfx/a.bmp', null))
    assert.deepEqual(ExportWrappers.extensions('c'), ['.c'])
    assert.deepEqual(ExportWrappers.extensions(null), ['.png'])
    assert.ok(ExportWrappers.extensions('bin').includes('.kla'))
  })
})
