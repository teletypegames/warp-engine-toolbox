import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { C64Cells } from '../../../../../src/domain/model/paint/c64-cells.model'
import { Palettes } from '../../../../../src/domain/model/paint/palette.model'
import { PixelImages } from '../../../../../src/domain/model/paint/pixel-image.model'
import { Sprites } from '../../../../../src/domain/model/paint/sprite.model'
import type { PixelImage } from '../../../../../src/domain/model/paint/pixel-image.model'
import type { Sprite } from '../../../../../src/domain/model/paint/sprite.model'

const BLACK = { background: 0, d022: 0, d023: 0, d025: 0, d026: 0 }

function sprite(rows: readonly string[], multicolor: boolean): Sprite {
  const made: Sprite = Sprites.create({ width: rows[0]?.length ?? 0, height: rows.length, palette: Palettes.fromHex(Array.from({ length: 16 }, () => '000000')), pixelRatio: { width: multicolor ? 2 : 1, height: 1 } })
  const cel = made.cels[0]?.[0]
  const image: PixelImage | undefined = cel?.kind === 'image' ? cel.image : undefined
  rows.forEach((row: string, y: number) => {
    for (let x = 0; x < row.length && image !== undefined; x++) PixelImages.set(image, x, y, parseInt(row.charAt(x), 16))
  })
  return made
}

describe('C64Cells', () => {
  it('packs runs of three or more and keeps the rest literal', () => {
    assert.deepEqual(C64Cells.rle([1, 2, 2, 2, 2, 3]), [0, 1, 0x81, 2, 0, 3])
    assert.deepEqual(C64Cells.rle(Array.from({ length: 131 }, () => 7)), [0xff, 7, 0, 7])
  })

  it('packs a hires picture as distinct cells, indexes and color pairs', () => {
    const rows: string[] = Array.from({ length: 8 }, (_u: unknown, y: number) => (y === 0 ? '2222222200000000' : '1111111100000000'))
    const bytes: number[] = [...C64Cells.packed(sprite(rows, false), BLACK)]
    assert.deepEqual(bytes.slice(0, 17), [2, 0, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff])
    assert.deepEqual(bytes.slice(17), C64Cells.rle([0, 1, 0x01, 0x00]))
  })

  it('packs a multicolor picture with the color RAM table', () => {
    const rows: string[] = Array.from({ length: 8 }, () => '2341')
    const bytes: number[] = [...C64Cells.packed(sprite(rows, true), BLACK)]
    assert.deepEqual(bytes.slice(0, 9), [1, 0x6c, 0x6c, 0x6c, 0x6c, 0x6c, 0x6c, 0x6c, 0x6c])
    assert.deepEqual(bytes.slice(9), C64Cells.rle([0, 0x12, 0x03]))
  })

  it('writes a figure cell by cell, empty cells as 0', () => {
    const multicolor: number[] = [...C64Cells.figure(sprite([...Array.from({ length: 8 }, () => '0230'), ...Array.from({ length: 8 }, () => '0000')], true))]
    assert.deepEqual(multicolor, [1, 2, 1, 0x18, 0x18, 0x18, 0x18, 0x18, 0x18, 0x18, 0x18, 0x12, 0, 0])
    const hires: number[] = [...C64Cells.figure(sprite(Array.from({ length: 8 }, () => '02200000'), false))]
    assert.deepEqual(hires, [1, 1, 2, ...Array.from({ length: 8 }, () => 0x60), ...Array.from({ length: 8 }, () => 0x60), 0x11])
  })

  it('refuses a cell with more colors than the mode has', () => {
    assert.throws(() => C64Cells.packed(sprite(Array.from({ length: 8 }, () => '12300000'), false), BLACK))
  })
})
