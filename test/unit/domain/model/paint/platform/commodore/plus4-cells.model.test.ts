import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { C64Cells } from '@/domain/model/paint/platform/commodore/c64-cells.model'
import { Plus4Cells } from '@/domain/model/paint/platform/commodore/plus4-cells.model'
import { Palettes } from '@/domain/model/paint/sprite/palette.model'
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

const COLORS = { background: 0, d022: 0x71, d023: 0, d025: 0, d026: 0 }

function sprite(row: readonly number[]): Sprite {
  const made: Sprite = Sprites.create({ width: row.length, height: 8, palette: Palettes.fromHex(Array.from({ length: 128 }, () => '000000')), pixelRatio: { width: 2, height: 1 } })
  const cel = made.cels[0]?.[0]
  const image: PixelImage | undefined = cel?.kind === 'image' ? cel.image : undefined
  for (let y = 0; y < 8 && image !== undefined; y++) row.forEach((color: number, x: number) => { PixelImages.set(image, x, y, color + 1) })
  return made
}

describe('Plus4Cells', () => {
  it('packs a multicolor picture with the color codes and the luminances', () => {
    const bytes: number[] = [...Plus4Cells.packed(sprite([0, 0x32, 0x32, 0x71, 0, 0, 0, 0]), COLORS)]
    assert.deepEqual(bytes.slice(0, 17), [2, ...Array.from({ length: 8 }, () => 0), ...Array.from({ length: 8 }, () => 0x17)])
    assert.deepEqual(bytes.slice(17), C64Cells.rle([1, 0, 0x22, 0x00, 0x33, 0x00]))
  })

  it('refuses a cell with three colors of its own', () => {
    assert.throws(() => Plus4Cells.packed(sprite([0x32, 0x45, 0x26, 0x71]), COLORS))
  })
})
