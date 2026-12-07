import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { NewSprites } from '@/domain/model/paint/sprite/new-sprite.model'
import { PaintSettingsFiles } from '@/domain/model/paint/format/paint-settings.model'
import { PixelTexts } from '@/domain/model/paint/sprite/pixel-text.model'
import { PaintBatchService } from '@/domain/service/paint/export/paint-batch.service'
import { PaintExportService } from '@/domain/service/paint/export/paint-export.service'
import { PaintMigrationService } from '@/domain/service/paint/import/paint-migration.service'
import { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'
import { OverlayFileSystemRepository } from '@/infrastructure/node/project/overlay.file-system-repository'
import { ZlibCompressionRepository } from '@/infrastructure/zlib/paint/compression.zlib-repository'
import { MemoryBytes } from '@test/unit/fakes'
import type { GraphicsDescription } from '@/domain/model/host/graphics-description.model'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

const PROFILE: GraphicsDescription = {
  profile: 'c64', meta: null, freeSize: null,
  palettes: [{ key: 'pepto', label: 'Pepto', fixed: true, colors: ['000000', 'ffffff', '68372b', '70a4b2', '6f3d86', '588d43', '352879', 'b8c76f', '6f4f25', '433900', '9a6759', '444444', '6c6c6c', '9ad284', '6c5eb5', '959595'] }],
  presets: [{ key: 'sprite_hires', label: 'Sprite (hires)', width: 24, height: 21, pixelRatio: [1, 1], colors: null, cell: null, export: 'sprite_hires' }],
  exports: { sprite_hires: { bpp: 1, order: 'msb', layout: { kind: 'rows' }, padTo: 64, wrappers: ['bin', 'acme', 'c'], dir: 'gfx' } }
} as unknown as GraphicsDescription

const ZLIB: ZlibCompressionRepository = new ZlibCompressionRepository()
const SET = { background: 0, d022: 11, d023: 12, d025: 1, d026: 2 }

function sprite(art: string, properties: Record<string, string | number>): Sprite {
  const [preset, palette] = [PROFILE.presets[0], PROFILE.palettes[0]]
  if (preset === undefined || palette === undefined) throw new Error('profile')
  const made: Sprite = PixelTexts.fill(NewSprites.fromPreset({ profile: 'c64', preset, palette }), PixelTexts.parse(art), true)
  return { ...made, properties: { ...made.properties, ...properties } }
}

async function project(): Promise<MemoryBytes> {
  const files = new MemoryBytes()
  const sprites = new SpriteFileService(files, ZLIB)
  await sprites.save('/game/assets_src/a.aseprite', sprite('1', { 'warpengine.export.path': 'gfx/a.asm', 'warpengine.export.wrapper': 'acme' }))
  await sprites.save('/game/assets_src/b.aseprite', sprite('.1', { 'warpengine.export.wrapper': 'bin', 'warpengine.c64.colors': 'night' }))
  await sprites.save('/game/assets_src/c.aseprite', sprite('11', {}))
  await files.writeText('/game/.warpengine/paint.json', JSON.stringify({ c64: { default: SET } }))
  files.writes.length = 0
  return files
}

function services(files: FileSystemRepository): { migration: PaintMigrationService, batch: PaintBatchService, sprites: SpriteFileService } {
  const [sprites, paintProject] = [new SpriteFileService(files, ZLIB), new PaintProjectService(files)]
  return { sprites, migration: new PaintMigrationService({ files: sprites, paintProject }), batch: new PaintBatchService({ files: sprites, paintProject, paint: new PaintExportService(files, ZLIB) }) }
}

describe('PaintMigrationService', () => {
  it('moves the colors and the in-file export settings into we.paint.json and out of the sprites', async () => {
    const files = await project()
    const { migration, sprites } = services(files)
    const done = await migration.migrate('/game')
    assert.deepEqual(done, { written: true, moved: ['assets_src/a.aseprite', 'assets_src/b.aseprite'], skipped: [], legacy: true })
    assert.equal(files.text('/game/we.paint.json'), `${JSON.stringify({ colors: { c64: { default: SET } }, exports: { 'assets_src/a.aseprite': { path: 'gfx/a.asm', wrapper: 'acme' }, 'assets_src/b.aseprite': { wrapper: 'bin' } } }, null, 2)}\n`)
    const b = await sprites.open('/game/assets_src/b.aseprite')
    assert.deepEqual(b.sprite.properties, { 'warpengine.profile': 'c64', 'warpengine.preset': 'sprite_hires', 'warpengine.palette': 'pepto', 'warpengine.c64.colors': 'night' })
    assert.ok(files.files.has('/game/.warpengine/paint.json'))
    assert.ok(!files.writes.includes('/game/assets_src/c.aseprite'))
  })

  it('changes nothing the second time', async () => {
    const files = await project()
    const { migration } = services(files)
    await migration.migrate('/game')
    files.writes.length = 0
    const again = await migration.migrate('/game')
    assert.deepEqual(again, { written: false, moved: [], skipped: [], legacy: true })
    assert.deepEqual(files.writes, [])
  })

  it('keeps an entry already in we.paint.json over the sprite\'s own', async () => {
    const files = await project()
    await files.writeText('/game/we.paint.json', JSON.stringify({ colors: { c64: {} }, exports: { 'assets_src/a.aseprite': { path: 'gfx/other.asm' } } }))
    await services(files).migration.migrate('/game')
    assert.deepEqual(PaintSettingsFiles.parse(files.text('/game/we.paint.json')).exports['assets_src/a.aseprite'], { path: 'gfx/other.asm', wrapper: 'acme' })
  })

  it('checks clean before and after: in-file settings without we.paint.json, then we.paint.json', async () => {
    const files = await project()
    const { batch, migration } = services(files)
    await batch.exportAll('/game', PROFILE, ['/game/assets_src/a.aseprite'], true)
    const before = new OverlayFileSystemRepository(files)
    const legacy = await services(before).batch.exportAll('/game', PROFILE, ['/game/assets_src/a.aseprite'], true)
    assert.equal(legacy[0]?.outcome.kind, 'done')
    assert.deepEqual(await before.changes(), [])
    await migration.migrate('/game')
    const after = new OverlayFileSystemRepository(files)
    await services(after).batch.exportAll('/game', PROFILE, ['/game/assets_src/a.aseprite'], true)
    assert.deepEqual(await after.changes(), [])
  })

  it('migrates on a plain export: we.paint.json written, the sprite saved without its export settings', async () => {
    const files = await project()
    const { batch, sprites } = services(files)
    await batch.exportAll('/game', PROFILE, ['/game/assets_src/a.aseprite'])
    assert.deepEqual(JSON.parse(files.text('/game/we.paint.json') ?? '{}'), { colors: { c64: { default: SET } }, exports: { 'assets_src/a.aseprite': { path: 'gfx/a.asm', wrapper: 'acme' } } })
    assert.equal((await sprites.open('/game/assets_src/a.aseprite')).sprite.properties['warpengine.export.path'], undefined)
  })
})
