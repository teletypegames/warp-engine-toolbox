import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { NewSprites } from '../../../../../src/domain/model/paint/new-sprite.model'
import { PixelTexts } from '../../../../../src/domain/model/paint/pixel-text.model'
import { PaintExportService } from '../../../../../src/domain/service/paint/paint-export.service'
import { SpriteExportService } from '../../../../../src/domain/service/paint/sprite-export.service'
import { MemoryFiles } from '../../../fakes'
import type { GraphicsDescription } from '../../../../../src/domain/model/host/graphics-description.model'
import type { CompressionRepository } from '../../../../../src/domain/repository/paint/compression.repository'
import type { Sprite } from '../../../../../src/domain/model/paint/sprite.model'

const PROFILE: GraphicsDescription = {
  profile: 'c64', meta: null, freeSize: null,
  palettes: [{ key: 'pepto', label: 'Pepto', fixed: true, colors: ['000000', 'ffffff', '68372b', '70a4b2', '6f3d86', '588d43', '352879', 'b8c76f', '6f4f25', '433900', '9a6759', '444444', '6c6c6c', '9ad284', '6c5eb5', '959595'] }],
  presets: [
    { key: 'sprite_hires', label: 'Sprite (hires)', width: 24, height: 21, pixelRatio: [1, 1], colors: null, cell: null, export: 'sprite_hires' },
    { key: 'charset_hires', label: 'Charset (hires)', width: 128, height: 128, pixelRatio: [1, 1], colors: null, cell: { width: 8, height: 8, max: 2, global: null }, export: 'charset' }
  ],
  exports: {
    sprite_hires: { bpp: 1, order: 'msb', layout: { kind: 'rows' }, padTo: 64, wrappers: ['bin', 'acme', 'c'], dir: 'gfx' },
    charset: { bpp: 1, order: 'msb', layout: { kind: 'tiles', width: 8, height: 8 }, wrappers: ['bin', 'acme', 'c'], dir: 'gfx' }
  }
} as unknown as GraphicsDescription

const ZLIB: CompressionRepository = { deflate: (bytes: Uint8Array) => bytes, inflate: (bytes: Uint8Array) => bytes }

function sprite(preset: string, art: string): Sprite {
  const description = PROFILE.presets.find((entry) => entry.key === preset)
  const palette = PROFILE.palettes[0]
  if (description === undefined || palette === undefined) throw new Error(preset)
  return PixelTexts.fill(NewSprites.fromPreset({ profile: 'c64', preset: description, palette }), PixelTexts.parse(art), true)
}

describe('PaintExportService', () => {
  it('asks for the file form once, then writes the include file and keeps the default path', async () => {
    const files = new MemoryFiles()
    const service = new PaintExportService(new SpriteExportService(files, ZLIB))
    const star: Sprite = sprite('sprite_hires', '.1.\n111\n.1.')
    const asked = await service.export({ sprite: star, path: '/game/assets_src/star.aseprite', folder: '/game', profile: PROFILE, force: false })
    assert.deepEqual(asked, { kind: 'question', question: { kind: 'wrapper', wrappers: ['bin', 'acme', 'c'] } })
    const done = await service.export({ sprite: { ...star, properties: { ...star.properties, 'warpengine.export.wrapper': 'acme' } }, path: '/game/assets_src/star.aseprite', folder: '/game', profile: PROFILE, force: false })
    if (done.kind !== 'done') throw new Error(done.kind)
    assert.equal(done.properties['warpengine.export.path'], 'gfx/star.asm')
    assert.match(files.files.get('/game/gfx/star.asm') ?? '', /^star0:\n {4}!byte \$40, \$00, \$00, \$e0/m)
  })

  it('asks for the shared background before a charset, and uses it from .warpengine/paint.json', async () => {
    const files = new MemoryFiles()
    const service = new PaintExportService(new SpriteExportService(files, ZLIB))
    const tile: Sprite = sprite('charset_hires', '11111111')
    const request = { sprite: { ...tile, properties: { ...tile.properties, 'warpengine.export.wrapper': 'acme' } }, path: '/game/assets_src/tile.aseprite', folder: '/game', profile: PROFILE, force: false }
    assert.deepEqual(await service.export(request), { kind: 'question', question: { kind: 'colors', keys: ['background'], set: 'default', family: 'c64' } })
    files.files.set('/game/.warpengine/paint.json', JSON.stringify({ c64: { default: { background: 0, d022: 0, d023: 0, d025: 0, d026: 0 } } }))
    assert.equal((await service.export(request)).kind, 'done')
  })
})
