import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { DomainError } from '../../../../../src/domain/model/shared/message.model'
import { Sprites } from '../../../../../src/domain/model/paint/sprite.model'
import { PaintEditService } from '../../../../../src/domain/service/paint/paint-edit.service'
import { SpriteFileService } from '../../../../../src/domain/service/paint/sprite-file.service'
import { MemoryBytes } from '../../../fakes'
import type { CompressionRepository } from '../../../../../src/domain/repository/paint/compression.repository'
import { ZlibCompressionRepository } from '../../../../../src/infrastructure/zlib/paint/compression.zlib-repository'
import type { EditPlan } from '../../../../../src/domain/service/paint/paint-edit.service'
import type { Sprite } from '../../../../../src/domain/model/paint/sprite.model'

const ZLIB: CompressionRepository = new ZlibCompressionRepository()
const PALETTE = { colors: [{ red: 0, green: 0, blue: 0, alpha: 0 }, { red: 255, green: 255, blue: 255, alpha: 255 }, { red: 0, green: 0, blue: 0, alpha: 255 }] }
const LIMIT = { maxWidth: 64, maxHeight: 64 }
const NONE: EditPlan = { removeBackground: null, trim: false, resize: null, canvas: null }

async function onDisk(files: SpriteFileService, rows: readonly string[]): Promise<string> {
  const sprite: Sprite = Sprites.create({ width: rows[0]?.length ?? 0, height: rows.length, palette: PALETTE, pixelRatio: { width: 1, height: 1 } })
  const cel = sprite.cels[0]?.[0]
  if (cel?.kind === 'image') cel.image.pixels.set(rows.join('').split('').map(Number))
  await files.save('/game/paul.aseprite', sprite)
  return '/game/paul.aseprite'
}

describe('PaintEditService', () => {
  it('removes the background, trims, resizes and widens the canvas, then writes the file back', async () => {
    const files = new SpriteFileService(new MemoryBytes(), ZLIB)
    const path: string = await onDisk(files, ['11111', '11211', '12121', '11111'])
    const done = await new PaintEditService(files).edit(path, { removeBackground: 0, trim: true, resize: { kind: 'percent', percent: 200 }, canvas: { size: { width: 8, height: 6 }, anchor: { x: 0, y: 0 } } }, LIMIT)
    assert.deepEqual(done.steps, ['remove-background', 'trim', 'resize', 'canvas'])
    assert.deepEqual(done.size, { width: 8, height: 6 })
    const saved: Sprite = (await files.open(path)).sprite
    const cel = saved.cels[0]?.[0]
    assert.equal(cel?.kind === 'image' ? Array.from(cel.image.pixels.slice(0, 8)).join('') : '', '00220000')
  })

  it('reports nothing to change and keeps the file', async () => {
    const files = new SpriteFileService(new MemoryBytes(), ZLIB)
    const path: string = await onDisk(files, ['02', '20'])
    const done = await new PaintEditService(files).edit(path, { ...NONE, removeBackground: 32 }, null)
    assert.deepEqual(done.steps, [])
  })

  it('refuses a size change where the platform keeps preset sizes, and a size out of range', async () => {
    const files = new SpriteFileService(new MemoryBytes(), ZLIB)
    const path: string = await onDisk(files, ['12', '21'])
    await assert.rejects(new PaintEditService(files).edit(path, { ...NONE, resize: { kind: 'pixels', width: 4, height: 4 } }, null), DomainError)
    await assert.rejects(new PaintEditService(files).edit(path, { ...NONE, resize: { kind: 'pixels', width: 65, height: 4 } }, LIMIT), DomainError)
  })
})
