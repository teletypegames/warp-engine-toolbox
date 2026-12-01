import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { PaintExportEntries } from '../../../../../src/domain/model/paint/paint-export-entry.model'
import { PaintSettingsFiles } from '../../../../../src/domain/model/paint/paint-settings.model'

const SET = { background: 0, d022: 11, d023: 12, d025: 1, d026: 2 }

describe('PaintSettingsFiles', () => {
  it('reads we.paint.json: colors and exports', () => {
    const settings = PaintSettingsFiles.parse(JSON.stringify({ colors: { c64: { default: SET }, plus4: {} }, exports: { 'assets_src/a.aseprite': { path: 'gfx/a.asm', wrapper: 'acme', columns: 4, bad: true }, broken: 3 } }))
    assert.deepEqual(settings, { c64: { default: SET }, plus4: {}, exports: { 'assets_src/a.aseprite': { path: 'gfx/a.asm', wrapper: 'acme', columns: 4 } } })
  })

  it('reads the older .warpengine/paint.json, its sets at the root and no exports', () => {
    assert.deepEqual(PaintSettingsFiles.parse(JSON.stringify({ c64: { default: SET } })), { c64: { default: SET }, plus4: {}, exports: {} })
    assert.deepEqual(PaintSettingsFiles.parse(null), { c64: {}, plus4: {}, exports: {} })
    assert.deepEqual(PaintSettingsFiles.parse('{ not json'), { c64: {}, plus4: {}, exports: {} })
  })

  it('writes the fixed format: colors always, empty plus4 left out, exports sorted, two spaces and a newline', () => {
    const text = PaintSettingsFiles.serialize({ c64: { default: SET }, plus4: {}, exports: { 'b.aseprite': { path: 'gfx/b.asm' }, 'a.aseprite': { path: 'gfx/a.asm', wrapper: 'acme' } } })
    assert.equal(text, `${JSON.stringify({ colors: { c64: { default: SET } }, exports: { 'a.aseprite': { path: 'gfx/a.asm', wrapper: 'acme' }, 'b.aseprite': { path: 'gfx/b.asm' } } }, null, 2)}\n`)
    assert.deepEqual(PaintSettingsFiles.parse(text).exports['a.aseprite'], { path: 'gfx/a.asm', wrapper: 'acme' })
  })

  it('replaces and removes an export entry', () => {
    const one = PaintSettingsFiles.withExport({ c64: {}, plus4: {}, exports: {} }, 'a.aseprite', { path: 'x' })
    assert.deepEqual(one.exports, { 'a.aseprite': { path: 'x' } })
    assert.deepEqual(PaintSettingsFiles.withExport(one, 'a.aseprite', {}).exports, {})
  })
})

describe('PaintExportEntries', () => {
  it('moves the warpengine.export.* properties in and out of an entry', () => {
    const properties = { 'warpengine.preset': 'sprite_hires', 'warpengine.export.path': 'gfx/a.asm', 'warpengine.export.columns': 4 }
    assert.deepEqual(PaintExportEntries.of(properties), { path: 'gfx/a.asm', columns: 4 })
    assert.deepEqual(PaintExportEntries.without(properties), { 'warpengine.preset': 'sprite_hires' })
    assert.deepEqual(PaintExportEntries.properties({ wrapper: 'acme' }), { 'warpengine.export.wrapper': 'acme' })
    assert.equal(PaintExportEntries.key('/game', '/game/assets_src/a.aseprite'), 'assets_src/a.aseprite')
    assert.equal(PaintExportEntries.key('C:\\game', 'C:\\game\\assets_src\\a.aseprite'), 'assets_src/a.aseprite')
    assert.ok(PaintExportEntries.same({ a: 1, b: 'x' }, { b: 'x', a: 1 }))
    assert.ok(!PaintExportEntries.same({ a: 1 }, { a: 1, b: 2 }))
  })
})
