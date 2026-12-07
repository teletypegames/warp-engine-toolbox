import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { PaintSettingsFiles } from '@/domain/model/paint/format/paint-settings.model'
import { PaintBatchService } from '@/domain/service/paint/export/paint-batch.service'
import { PaintExportService } from '@/domain/service/paint/export/paint-export.service'
import { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'
import { MemoryBytes, MemoryFiles } from '@test/unit/fakes'
import { PngWriter } from '@/domain/model/paint/file/png-writer.model'
import { PixelValues } from '@/domain/model/paint/sprite/pixel-value.model'
import type { GraphicsDescription } from '@/domain/model/host/graphics-description.model'
import type { CompressionRepository } from '@/domain/repository/paint/compression.repository'

const ZLIB: CompressionRepository = { deflate: (bytes: Uint8Array) => bytes, inflate: (bytes: Uint8Array) => bytes }
const SETTINGS: string = JSON.stringify({ colors: {}, exports: { 'assets_src/a.aseprite': { path: 'gfx/a.asm' }, 'assets_src/gone.aseprite': { path: 'gfx/gone.asm' }, 'assets_src/hero/b.aseprite': { path: 'gfx/b.asm' } } })

describe('PaintBatchService.orphans', () => {
  it('names the entries whose source is not there', async () => {
    const files = new MemoryFiles({ '/game/we.paint.json': SETTINGS, '/game/assets_src/a.aseprite': 'x', '/game/assets_src/hero/b.aseprite': 'x' })
    const paintProject = new PaintProjectService(files)
    const batch = new PaintBatchService({ files: new SpriteFileService(files, ZLIB), paintProject, paint: new PaintExportService(files, ZLIB) })
    assert.deepEqual(await batch.orphans('/game'), ['assets_src/gone.aseprite'])
  })
})

describe('PaintProjectService sources', () => {
  it('moves the entries of a renamed folder and drops those of a deleted source, writing only on a change', async () => {
    const files = new MemoryFiles({ '/game/we.paint.json': SETTINGS })
    const paintProject = new PaintProjectService(files)
    assert.equal(await paintProject.moveSource('/game', 'assets_src/hero', 'art/player'), true)
    assert.deepEqual(Object.keys(PaintSettingsFiles.parse(files.files.get('/game/we.paint.json') ?? null).exports), ['art/player/b.aseprite', 'assets_src/a.aseprite', 'assets_src/gone.aseprite'])
    assert.equal(await paintProject.removeSource('/game', 'assets_src/gone.aseprite'), true)
    assert.equal(await paintProject.removeSource('/game', 'assets_src/none.aseprite'), false)
    assert.equal(await paintProject.moveSource('/game', 'gfx', 'graphics'), false)
    assert.deepEqual(Object.keys(PaintSettingsFiles.parse(files.files.get('/game/we.paint.json') ?? null).exports), ['art/player/b.aseprite', 'assets_src/a.aseprite'])
  })

  it('writes no we.paint.json for a project without entries', async () => {
    const files = new MemoryFiles()
    assert.equal(await new PaintProjectService(files).removeSource('/game', 'a.aseprite'), false)
    assert.ok(!files.files.has('/game/we.paint.json'))
  })
})

describe('PaintBatchService.create with the image palette', () => {
  const profile = {
    profile: 'modern', meta: null, freeSize: { maxWidth: 2048, maxHeight: 2048 }, exports: { sheet: { format: 'png_sheet', dir: 'assets' } },
    palettes: [{ key: 'db32', label: 'DB32', fixed: false, colors: ['000000', 'ffffff'] }],
    presets: [{ key: 's16', label: 'S16', width: 16, height: 16, pixelRatio: [1, 1], colors: null, cell: null, export: 'sheet' }]
  } as unknown as GraphicsDescription
  const png = (): Uint8Array => PngWriter.rgba({ width: 3, height: 1, pixels: Uint32Array.from([PixelValues.pack({ red: 200, green: 10, blue: 10, alpha: 255 }), PixelValues.pack({ red: 10, green: 200, blue: 10, alpha: 255 }), PixelValues.pack({ red: 200, green: 10, blue: 10, alpha: 255 })]) }, (bytes: Uint8Array) => ZLIB.deflate(bytes))

  it('gives the sprite the PNG\'s own colors, not the profile palette\'s nearest', async () => {
    const files = new MemoryBytes()
    files.files.set('/game/bg.png', png())
    const sprites = new SpriteFileService(files, ZLIB)
    const paintProject = new PaintProjectService(files)
    await new PaintBatchService({ files: sprites, paintProject, paint: new PaintExportService(files, ZLIB) }).create({ path: '/game/assets_src/bg.aseprite', folder: '/game', profile, preset: 'free', palette: 'image', source: { kind: 'png', path: '/game/bg.png' }, properties: {} })
    const made = (await sprites.open('/game/assets_src/bg.aseprite')).sprite
    assert.deepEqual(made.palette.colors.slice(1).map((color) => [color.red, color.green, color.blue]), [[200, 10, 10], [10, 200, 10]])
    assert.equal(made.properties['warpengine.palette'], 'image')
    assert.equal(made.width, 3)
  })

  it('refuses the image palette without a PNG', async () => {
    const files = new MemoryBytes()
    const paintProject = new PaintProjectService(files)
    const batch = new PaintBatchService({ files: new SpriteFileService(files, ZLIB), paintProject, paint: new PaintExportService(files, ZLIB) })
    await assert.rejects(batch.create({ path: '/game/a.aseprite', folder: '/game', profile, preset: 'free', palette: 'image', source: { kind: 'blank' }, properties: {} }))
  })
})
