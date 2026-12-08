import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { Palettes } from '@/domain/model/paint/sprite/palette.model'
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import { BlockExportService } from '@/domain/service/paint/export/block-export.service'
import { MemoryFiles } from '@test/unit/fakes'
import type { ExportSpec } from '@/domain/model/paint/format/export-spec.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** Two frames of one cell, in two colors. */
function sprite(): Sprite {
  const made: Sprite = Sprites.create({ width: 4, height: 8, palette: Palettes.fromHex(Array.from({ length: 17 }, () => '000000')), pixelRatio: { width: 2, height: 1 } })
  const cels = [2, 3].map((index: number) => {
    const image: PixelImage = PixelImages.create(4, 8)
    for (let at = 0; at < 32; at++) PixelImages.set(image, at % 4, Math.floor(at / 4), index)
    return { kind: 'image' as const, opacity: 255, image }
  })
  return { ...made, frames: [{ duration: 100 }, { duration: 100 }], cels: [cels] }
}

describe('BlockExportService', () => {
  it('writes the blocks given a file of their own beside the export', async () => {
    for (const [path, split] of [['/g/gfx/x.c', '/g/gfx/x_io.c'], ['/g.d/x', '/g.d/x_io']] as const) {
      const files = new MemoryFiles()
      const written: string[] = await new BlockExportService(files).write(sprite(), {
        spec: { encoder: 'bitmap_set', layout: { kind: 'rows' } } as unknown as ExportSpec,
        colors: { background: 0 } as never, wrapper: 'c', path, count: null,
        bitmapSet: { region: null, base: null, parts: null, unions: null, files: 'io:scene1' }
      })
      assert.deepEqual(written, [path, split])
      assert.match(files.files.get(split) ?? '', /x_scene1\[\]/)
      assert.doesNotMatch(files.files.get(path) ?? '', /x_scene1\[\]/)
    }
  })
})
