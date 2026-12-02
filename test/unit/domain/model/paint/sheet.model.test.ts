import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { Sheets } from '../../../../../src/domain/model/paint/sheet.model'
import { Sprites } from '../../../../../src/domain/model/paint/sprite.model'
import { SpriteExportService } from '../../../../../src/domain/service/paint/sprite-export.service'
import { ZlibCompressionRepository } from '../../../../../src/infrastructure/zlib/paint/compression.zlib-repository'
import { MemoryBytes } from '../../../fakes'
import type { Sprite, SpriteLayer } from '../../../../../src/domain/model/paint/sprite.model'

const PALETTE = { colors: [{ red: 0, green: 0, blue: 0, alpha: 0 }, { red: 255, green: 0, blue: 0, alpha: 255 }, { red: 0, green: 0, blue: 255, alpha: 255 }] }

function layered(): Sprite {
  const sprite: Sprite = Sprites.create({ width: 2, height: 1, palette: PALETTE, pixelRatio: { width: 1, height: 1 } })
  const layers: SpriteLayer[] = [{ ...Sprites.layer('Body'), visible: true }, { ...Sprites.layer('Coat & Hat'), visible: true }, { ...Sprites.layer('Hidden'), visible: false }]
  const cels = [[1, 0], [0, 2], [2, 2]].map((pixels: number[]) => [{ kind: 'image' as const, opacity: 255, image: { width: 2, height: 1, pixels: Uint32Array.from(pixels) } }])
  return { ...sprite, layers, cels }
}

describe('Sheets.split', () => {
  it('gives one sheet per visible layer, the lowest at the path and the others beside it by name', () => {
    const parts = Sheets.split(layered(), '/game/assets/paul.png')
    assert.deepEqual(parts.map((part) => part.png), ['/game/assets/paul.png', '/game/assets/paul_coat_hat.png'])
    assert.deepEqual(Array.from(Sheets.of(parts[0]?.sprite ?? layered(), { columns: 0, padding: 0, extrude: 0 }).image.pixels), [1, 0])
    assert.deepEqual(Array.from(Sheets.of(parts[1]?.sprite ?? layered(), { columns: 0, padding: 0, extrude: 0 }).image.pixels), [0, 2])
  })

  it('writes every sheet and the animation data once, beside the first', async () => {
    const files = new MemoryBytes()
    const written = await new SpriteExportService(files, new ZlibCompressionRepository()).writeSheet(layered(), { folder: '/game', png: '/game/assets/paul.png', columns: 0, padding: 0, extrude: 0, meta: 'aseprite_json', layers: 'split' })
    assert.deepEqual(written, ['/game/assets/paul.png', '/game/assets/paul_coat_hat.png', '/game/assets/paul.json'])
    const merged = await new SpriteExportService(new MemoryBytes(), new ZlibCompressionRepository()).writeSheet(layered(), { folder: '/game', png: '/game/assets/paul.png', columns: 0, padding: 0, extrude: 0, meta: null, layers: 'merged' })
    assert.deepEqual(merged, ['/game/assets/paul.png'])
  })
})
