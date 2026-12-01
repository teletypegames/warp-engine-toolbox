import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { PaintSettingsFiles } from '../../../../../src/domain/model/paint/paint-settings.model'
import { PaintBatchService } from '../../../../../src/domain/service/paint/paint-batch.service'
import { PaintExportService } from '../../../../../src/domain/service/paint/paint-export.service'
import { SpriteExportService } from '../../../../../src/domain/service/paint/sprite-export.service'
import { SpriteFileService } from '../../../../../src/domain/service/paint/sprite-file.service'
import { MemoryFiles } from '../../../fakes'
import type { CompressionRepository } from '../../../../../src/domain/repository/paint/compression.repository'

const ZLIB: CompressionRepository = { deflate: (bytes: Uint8Array) => bytes, inflate: (bytes: Uint8Array) => bytes }
const SETTINGS: string = JSON.stringify({ colors: {}, exports: { 'assets_src/a.aseprite': { path: 'gfx/a.asm' }, 'assets_src/gone.aseprite': { path: 'gfx/gone.asm' }, 'assets_src/hero/b.aseprite': { path: 'gfx/b.asm' } } })

describe('PaintBatchService.orphans', () => {
  it('names the entries whose source is not there', async () => {
    const files = new MemoryFiles({ '/game/we.paint.json': SETTINGS, '/game/assets_src/a.aseprite': 'x', '/game/assets_src/hero/b.aseprite': 'x' })
    const exports = new SpriteExportService(files, ZLIB)
    const batch = new PaintBatchService({ files: new SpriteFileService(files, ZLIB), exports, paint: new PaintExportService(exports) })
    assert.deepEqual(await batch.orphans('/game'), ['assets_src/gone.aseprite'])
  })
})

describe('SpriteExportService sources', () => {
  it('moves the entries of a renamed folder and drops those of a deleted source, writing only on a change', async () => {
    const files = new MemoryFiles({ '/game/we.paint.json': SETTINGS })
    const exports = new SpriteExportService(files, ZLIB)
    assert.equal(await exports.moveSource('/game', 'assets_src/hero', 'art/player'), true)
    assert.deepEqual(Object.keys(PaintSettingsFiles.parse(files.files.get('/game/we.paint.json') ?? null).exports), ['art/player/b.aseprite', 'assets_src/a.aseprite', 'assets_src/gone.aseprite'])
    assert.equal(await exports.removeSource('/game', 'assets_src/gone.aseprite'), true)
    assert.equal(await exports.removeSource('/game', 'assets_src/none.aseprite'), false)
    assert.equal(await exports.moveSource('/game', 'gfx', 'graphics'), false)
    assert.deepEqual(Object.keys(PaintSettingsFiles.parse(files.files.get('/game/we.paint.json') ?? null).exports), ['art/player/b.aseprite', 'assets_src/a.aseprite'])
  })

  it('writes no we.paint.json for a project without entries', async () => {
    const files = new MemoryFiles()
    assert.equal(await new SpriteExportService(files, ZLIB).removeSource('/game', 'a.aseprite'), false)
    assert.ok(!files.files.has('/game/we.paint.json'))
  })
})
