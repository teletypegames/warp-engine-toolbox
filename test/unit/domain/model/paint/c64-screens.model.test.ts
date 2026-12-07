import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { C64Screens } from '@/domain/model/paint/c64-screens.model'
import { Palettes } from '@/domain/model/paint/palette.model'
import { PixelImages } from '@/domain/model/paint/pixel-image.model'
import { Sprites } from '@/domain/model/paint/sprite.model'
import type { PixelImage } from '@/domain/model/paint/pixel-image.model'
import type { Sprite } from '@/domain/model/paint/sprite.model'

function cellRows(left: number, right: number): string[] {
  return Array.from({ length: 8 }, () => `${left.toString(16).repeat(4)}${right.toString(16).repeat(4)}`)
}

function screens(frames: readonly (readonly string[])[]): Sprite {
  const width: number = frames[0]?.[0]?.length ?? 0
  const made: Sprite = Sprites.create({ width, height: frames[0]?.length ?? 0, palette: Palettes.fromHex(Array.from({ length: 17 }, () => '000000')), pixelRatio: { width: 2, height: 1 } })
  const sprite: Sprite = { ...made, frames: frames.map(() => ({ duration: 100 })), cels: [frames.map((rows: readonly string[]) => {
    const image: PixelImage = PixelImages.create(width, rows.length)
    rows.forEach((row: string, y: number) => {
      for (let x = 0; x < row.length; x++) PixelImages.set(image, x, y, parseInt(row.charAt(x), 16) + 1)
    })
    return { kind: 'image' as const, opacity: 255, image }
  })] }
  return sprite
}

const ROWS = C64Screens.rows('0,1,2 0,1,2')

describe('C64Screens', () => {
  it('reads bands and row colors', () => {
    assert.deepEqual(C64Screens.bands('11:64:190 11:0:251'), [{ rows: 11, first: 64, limit: 190 }, { rows: 11, first: 0, limit: 251 }])
    assert.equal(C64Screens.bands(null), null)
    assert.deepEqual(ROWS, [[0, 1, 2], [0, 1, 2]])
    assert.throws(() => C64Screens.bands('11:200:100'))
    assert.throws(() => C64Screens.rows(null))
    assert.throws(() => C64Screens.rows('0,1,16'))
  })

  it('shares each band\'s characters between the frames and maps every frame', () => {
    const sprite: Sprite = screens([[...cellRows(0, 1), ...cellRows(5, 2)], [...cellRows(0, 0), ...cellRows(5, 5)]])
    const blocks = C64Screens.encode(sprite, { bands: C64Screens.bands('1:64:4 1:0:4'), rows: ROWS }, 'area')
    const byLabel = new Map<string, number[]>(blocks.map((block) => [block.label, [...block.bytes]]))
    assert.deepEqual(blocks.map((block) => block.label), ['area_chars0', 'area_colors0', 'area_chars1', 'area_colors1', 'area_rows', 'area_map0', 'area_map1'])
    assert.deepEqual(byLabel.get('area_chars0'), [...Array<number>(8).fill(0x00), ...Array<number>(8).fill(0x55)])
    assert.deepEqual(byLabel.get('area_colors0'), [8, 8])
    assert.deepEqual(byLabel.get('area_chars1'), [...Array<number>(8).fill(0xaa), ...Array<number>(8).fill(0xff)])
    assert.deepEqual(byLabel.get('area_colors1'), [8, 13])
    assert.deepEqual(byLabel.get('area_rows'), [0, 1, 2, 0, 1, 2])
    assert.deepEqual(byLabel.get('area_map0'), [3, 64, 65, 1, 0])
    assert.deepEqual(byLabel.get('area_map1'), [3, 64, 64, 1, 1])
  })

  it('refuses a cell with two colors of its own and a band over its limit', () => {
    const two: Sprite = screens([[...Array.from({ length: 8 }, () => '55660000'), ...cellRows(0, 0)]])
    assert.throws(() => C64Screens.encode(two, { bands: null, rows: ROWS }, 'area'), /needs a color of its own/)
    const many: Sprite = screens([[...cellRows(0, 1), ...cellRows(0, 0)]])
    assert.throws(() => C64Screens.encode(many, { bands: C64Screens.bands('2:0:1'), rows: ROWS }, 'area'), /distinct characters/)
  })
})
