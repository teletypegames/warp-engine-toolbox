import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { PaintIntegrities } from '../../../../../src/domain/model/paint/paint-integrity.model'
import { PaintBatchService } from '../../../../../src/domain/service/paint/paint-batch.service'
import { PaintExportService } from '../../../../../src/domain/service/paint/paint-export.service'
import { PaintIntegrityService } from '../../../../../src/domain/service/paint/paint-integrity.service'
import { SpriteExportService } from '../../../../../src/domain/service/paint/sprite-export.service'
import { SpriteFileService } from '../../../../../src/domain/service/paint/sprite-file.service'
import { OverlayFileSystemRepository } from '../../../../../src/infrastructure/node/project/overlay.file-system-repository'
import { MemoryBytes } from '../../../fakes'
import type { GraphicsDescription } from '../../../../../src/domain/model/host/graphics-description.model'
import type { PaintIntegrity, PaintSource } from '../../../../../src/domain/model/paint/paint-integrity.model'
import type { CompressionRepository } from '../../../../../src/domain/repository/paint/compression.repository'

const ZLIB: CompressionRepository = { deflate: (bytes: Uint8Array) => bytes, inflate: (bytes: Uint8Array) => bytes }
const PROFILE = {
  profile: 'modern', meta: null, freeSize: null, exports: { sheet: { format: 'png_sheet', dir: 'assets' } },
  palettes: [{ key: 'db32', label: 'DB32', fixed: false, colors: ['000000', 'ffffff'] }],
  presets: [{ key: 's16', label: 'S16', width: 16, height: 16, pixelRatio: [1, 1], colors: null, cell: null, export: 'sheet' }]
} as unknown as GraphicsDescription

async function project(): Promise<{ files: MemoryBytes, service: PaintIntegrityService }> {
  const files = new MemoryBytes()
  const exports = new SpriteExportService(files, ZLIB)
  const batch = new PaintBatchService({ files: new SpriteFileService(files, ZLIB), exports, paint: new PaintExportService(exports) })
  for (const name of ['hero', 'tree']) await batch.create({ path: `/game/assets_src/${name}.aseprite`, folder: '/game', profile: PROFILE, preset: 's16', palette: null, source: { kind: 'blank' }, properties: {} })
  await batch.exportAll('/game', PROFILE, null)
  return { files, service: new PaintIntegrityService({ files, compression: ZLIB, dryRun: () => new OverlayFileSystemRepository(files) }) }
}

const source = (integrity: PaintIntegrity, path: string): PaintSource | undefined => integrity.sources.find((item: PaintSource) => item.path === path)

describe('PaintIntegrityService', () => {
  it('finds every export as Paint writes it, and writes nothing', async () => {
    const { files, service } = await project()
    const writes: number = files.writes.length
    const integrity: PaintIntegrity = await service.integrity('/game', PROFILE)
    assert.deepEqual(integrity.sources.map((item: PaintSource) => [item.path, item.state, item.settings, item.preset]), [['assets_src/hero.aseprite', 'ok', 'project', 's16'], ['assets_src/tree.aseprite', 'ok', 'project', 's16']])
    assert.ok((source(integrity, 'assets_src/hero.aseprite')?.outputs ?? []).every((output) => output.state === 'ok'))
    assert.ok(PaintIntegrities.clean(integrity))
    assert.equal(files.writes.length, writes)
  })

  it('tells a changed export, a missing one and an entry whose source is gone', async () => {
    const { files, service } = await project()
    const hero: string | undefined = source(await service.integrity('/game', PROFILE), 'assets_src/hero.aseprite')?.outputs[0]?.path
    assert.ok(hero)
    files.files.set(`/game/${hero}`, new Uint8Array([1, 2, 3]))
    const tree: string | undefined = source(await service.integrity('/game', PROFILE), 'assets_src/tree.aseprite')?.outputs[0]?.path
    assert.ok(tree)
    files.files.delete(`/game/${tree}`)
    files.files.delete('/game/assets_src/gone.aseprite')
    const settings: string = new TextDecoder().decode(files.files.get('/game/we.paint.json'))
    files.files.set('/game/we.paint.json', new TextEncoder().encode(settings.replace('"exports": {', '"exports": {\n    "assets_src/gone.aseprite": { "path": "assets/gone.png" },')))
    const integrity: PaintIntegrity = await service.integrity('/game', PROFILE)
    assert.equal(source(integrity, 'assets_src/hero.aseprite')?.state, 'stale')
    assert.equal(source(integrity, 'assets_src/tree.aseprite')?.state, 'missing')
    assert.deepEqual(integrity.orphans, ['assets_src/gone.aseprite'])
    assert.deepEqual(PaintIntegrities.counts(integrity), { sources: 2, ok: 0, outdated: 2, unset: 0, failed: 0, outputs: 2 })
  })

  it('names a source that cannot be read instead of failing', async () => {
    const { files, service } = await project()
    files.files.set('/game/assets_src/broken.aseprite', new Uint8Array([0, 1]))
    const broken: PaintSource | undefined = source(await service.integrity('/game', PROFILE), 'assets_src/broken.aseprite')
    assert.equal(broken?.state, 'error')
    assert.notEqual(broken.detail, null)
  })
})
