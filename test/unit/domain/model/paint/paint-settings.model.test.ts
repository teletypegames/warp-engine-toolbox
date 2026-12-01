import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { PaintExportEntries } from '../../../../../src/domain/model/paint/paint-export-entry.model'
import { PaintSettingsFiles } from '../../../../../src/domain/model/paint/paint-settings.model'
import { C64, PLUS4 } from '../../service/paint/profiles.fixture'

const SET = { background: 0, d022: 11, d023: 12, d025: 1, d026: 2 }

describe('PaintSettingsFiles', () => {
  it('reads we.paint.json: colors by profile name and exports', () => {
    const settings = PaintSettingsFiles.parse(JSON.stringify({ colors: { c64: { default: SET }, plus4: {}, vic20: { default: SET } }, exports: { 'assets_src/a.aseprite': { path: 'gfx/a.asm', wrapper: 'acme', columns: 4, count: 146, bad: true }, broken: 3 } }))
    assert.deepEqual(settings, { colors: { c64: { default: SET }, vic20: { default: SET } }, exports: { 'assets_src/a.aseprite': { path: 'gfx/a.asm', wrapper: 'acme', columns: 4, count: 146 } } })
  })

  it('reads the older .warpengine/paint.json, its sets at the root and no exports', () => {
    assert.deepEqual(PaintSettingsFiles.parse(JSON.stringify({ c64: { default: SET } })), { colors: { c64: { default: SET } }, exports: {} })
    assert.deepEqual(PaintSettingsFiles.parse(null), PaintSettingsFiles.EMPTY)
    assert.deepEqual(PaintSettingsFiles.parse('{ not json'), PaintSettingsFiles.EMPTY)
  })

  it('writes the fixed format: c64 always, empty sets left out, exports sorted, two spaces and a newline', () => {
    const text = PaintSettingsFiles.serialize({ colors: { plus4: {}, c64: { default: SET } }, exports: { 'b.aseprite': { path: 'gfx/b.asm' }, 'a.aseprite': { path: 'gfx/a.asm', wrapper: 'acme' } } })
    assert.equal(text, `${JSON.stringify({ colors: { c64: { default: SET } }, exports: { 'a.aseprite': { path: 'gfx/a.asm', wrapper: 'acme' }, 'b.aseprite': { path: 'gfx/b.asm' } } }, null, 2)}\n`)
    assert.deepEqual(PaintSettingsFiles.parse(text).exports['a.aseprite'], { path: 'gfx/a.asm', wrapper: 'acme' })
    assert.equal(PaintSettingsFiles.serialize(PaintSettingsFiles.EMPTY), `${JSON.stringify({ colors: { c64: {} }, exports: {} }, null, 2)}\n`)
  })

  it('replaces and removes an export entry', () => {
    const one = PaintSettingsFiles.withExport(PaintSettingsFiles.EMPTY, 'a.aseprite', { path: 'x' })
    assert.deepEqual(one.exports, { 'a.aseprite': { path: 'x' } })
    assert.deepEqual(PaintSettingsFiles.withExport(one, 'a.aseprite', {}).exports, {})
  })

  it('moves the entries of a renamed source or folder, and keeps the same object when nothing moved', () => {
    const settings = { colors: {}, exports: { 'assets_src/a.aseprite': { path: 'gfx/a.asm' }, 'assets_src/hero/b.aseprite': { path: 'gfx/b.asm' }, 'assets_src/hero/c.ase': { path: 'gfx/c.asm' }, 'assets_src/heroes.aseprite': { path: 'gfx/h.asm' } } }
    assert.deepEqual(Object.keys(PaintSettingsFiles.renamed(settings, 'assets_src/a.aseprite', 'art/a2.aseprite').exports).sort(), ['art/a2.aseprite', 'assets_src/hero/b.aseprite', 'assets_src/hero/c.ase', 'assets_src/heroes.aseprite'])
    const folder = PaintSettingsFiles.renamed(settings, 'assets_src/hero', 'gfx_src/player')
    assert.deepEqual(Object.keys(folder.exports).sort(), ['assets_src/a.aseprite', 'assets_src/heroes.aseprite', 'gfx_src/player/b.aseprite', 'gfx_src/player/c.ase'])
    assert.deepEqual(folder.exports['gfx_src/player/b.aseprite'], { path: 'gfx/b.asm' })
    assert.equal(PaintSettingsFiles.renamed(settings, 'assets_src/x.aseprite', 'y.aseprite'), settings)
  })

  it('removes the entries of a deleted source or folder', () => {
    const settings = { colors: {}, exports: { 'a.aseprite': { path: 'x' }, 'hero/b.aseprite': { path: 'y' }, 'heroes.aseprite': { path: 'z' } } }
    assert.deepEqual(Object.keys(PaintSettingsFiles.removed(settings, 'hero').exports), ['a.aseprite', 'heroes.aseprite'])
    assert.deepEqual(Object.keys(PaintSettingsFiles.removed(settings, 'a.aseprite').exports), ['hero/b.aseprite', 'heroes.aseprite'])
    assert.equal(PaintSettingsFiles.removed(settings, 'nope.aseprite'), settings)
  })

  it('derives the family, the shared colors and the limit from the profile, not its name', () => {
    assert.equal(PaintSettingsFiles.family(C64), 'c64')
    assert.equal(PaintSettingsFiles.family({ ...PLUS4 }), 'plus4')
    assert.ok(PaintSettingsFiles.hasSharedColors(C64))
    assert.ok(PaintSettingsFiles.hasSharedColors(PLUS4))
    const hires = { ...C64, profile: 'c64', presets: C64.presets.filter((preset) => preset.key === 'sprite_hires') }
    assert.ok(!PaintSettingsFiles.hasSharedColors(hires))
    assert.ok(PaintSettingsFiles.hasSharedColors({ ...hires, profile: 'other', presets: C64.presets.filter((preset) => preset.key === 'sprite_multicolor') }))
    assert.equal(PaintSettingsFiles.limit(C64), 15)
    assert.equal(PaintSettingsFiles.limit(PLUS4), 127)
  })

  it('gives a color set only when its colors fit the profile', () => {
    const settings = { colors: { c64: { default: SET, wide: { ...SET, d022: 100 } }, plus4: { default: { ...SET, d022: 100 } } }, exports: {} }
    assert.deepEqual(PaintSettingsFiles.colorsOf(settings, C64, 'default'), SET)
    assert.equal(PaintSettingsFiles.colorsOf(settings, C64, 'wide'), undefined)
    assert.equal(PaintSettingsFiles.colorsOf(settings, C64, 'none'), undefined)
    assert.deepEqual(PaintSettingsFiles.colorsOf(settings, PLUS4, 'default'), { ...SET, d022: 100 })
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
