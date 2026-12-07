import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { ScreenSets } from '@/domain/model/paint/platform/commodore/c64-screen-set.model'
import { C64Screens } from '@/domain/model/paint/platform/commodore/c64-screens.model'
import { C64ScreensDecoder } from '@/domain/model/paint/platform/commodore/c64-screens-decoder.model'
import { ExportSpecs } from '@/domain/model/paint/format/export-spec.model'
import { Palettes } from '@/domain/model/paint/sprite/palette.model'
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import type { ScreenSetup } from '@/domain/model/paint/platform/commodore/c64-screen-set.model'
import type { ScreenOptions } from '@/domain/model/paint/format/paint-codec.model'
import type { LabeledBytes } from '@/domain/model/paint/format/export-wrapper.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

function cellRows(left: number, right: number): string[] {
  return Array.from({ length: 8 }, () => `${left.toString(16).repeat(4)}${right.toString(16).repeat(4)}`)
}

function screens(frames: readonly (readonly string[])[]): Sprite {
  const width: number = frames[0]?.[0]?.length ?? 0
  const made: Sprite = Sprites.create({ width, height: frames[0]?.length ?? 0, palette: Palettes.fromHex(Array.from({ length: 17 }, () => '000000')), pixelRatio: { width: 2, height: 1 } })
  return { ...made, frames: frames.map(() => ({ duration: 100 })), cels: [frames.map((rows: readonly string[]) => {
    const image: PixelImage = PixelImages.create(width, rows.length)
    rows.forEach((row: string, y: number) => {
      for (let x = 0; x < row.length; x++) PixelImages.set(image, x, y, parseInt(row.charAt(x), 16) + 1)
    })
    return { kind: 'image' as const, opacity: 255, image }
  })] }
}

function setup(options: Partial<ScreenOptions>): ScreenSetup {
  return ScreenSets.setup({ ...ScreenSets.NONE, rows: '0,1,2 0,1,2', ...options })
}

function blocks(list: readonly LabeledBytes[]): Map<string, number[]> {
  return new Map<string, number[]>(list.map((block: LabeledBytes) => [block.label, [...block.bytes]]))
}

function joined(list: readonly LabeledBytes[]): Uint8Array {
  return Uint8Array.from(list.flatMap((block: LabeledBytes) => [...block.bytes]))
}

const TWO = screens([[...cellRows(0, 1), ...cellRows(5, 2)], [...cellRows(0, 0), ...cellRows(5, 5)]])

describe('C64 screen sets', () => {
  it('reads the settings of an export entry', () => {
    assert.deepEqual(ScreenSets.bands('11:64:190 11:0:251'), [{ rows: 11, first: 64, limit: 190 }, { rows: 11, first: 0, limit: 251 }])
    assert.equal(ScreenSets.bands(null), null)
    assert.deepEqual(ScreenSets.fixed('32@0:1,2'), [{ code: 32, frame: 0, column: 1, row: 2 }])
    assert.throws(() => ScreenSets.bands('11:200:100'))
    assert.throws(() => ScreenSets.rows(null))
    assert.throws(() => ScreenSets.rows('0,1,16'))
    assert.throws(() => ScreenSets.fixed('32@0:1'))
    assert.throws(() => setup({ codes: 'random' }))
  })

  it('shares each band\'s characters between the frames, behind the info block', () => {
    const out = blocks(C64Screens.encode(TWO, setup({ bands: '1:64:4 1:0:4' }), 'area'))
    assert.deepEqual([...out.keys()], ['area_info', 'area_chars0', 'area_colors0', 'area_chars1', 'area_colors1', 'area_rows', 'area_map0', 'area_map1'])
    assert.deepEqual(out.get('area_info'), [2, 2, 0, 1, 64, 2, 1, 0, 2])
    assert.deepEqual(out.get('area_chars0'), [...Array<number>(8).fill(0x00), ...Array<number>(8).fill(0x55)])
    assert.deepEqual(out.get('area_colors1'), [8, 13])
    assert.deepEqual(out.get('area_rows'), [0, 1, 2, 0, 1, 2])
    assert.deepEqual(out.get('area_map0'), [3, 64, 65, 1, 0])
    assert.deepEqual(out.get('area_map1'), [3, 64, 64, 1, 1])
  })

  it('writes a color map a frame and unpacked codes when asked', () => {
    const out = blocks(C64Screens.encode(TWO, setup({ colors: 'cell', map: 'raw' }), 'area'))
    assert.deepEqual([...out.keys()], ['area_info', 'area_chars0', 'area_rows', 'area_map0', 'area_colormap0', 'area_map1', 'area_colormap1'])
    assert.deepEqual(out.get('area_info')?.slice(0, 3), [1, 2, 3])
    assert.deepEqual(out.get('area_map0'), [0, 1, 3, 2])
    assert.deepEqual(out.get('area_colormap0'), [8, 8, 13, 8])
  })

  it('keeps the codes of the current export and pins characters', () => {
    const first: LabeledBytes[] = C64Screens.encode(TWO, setup({}), 'area')
    const fewer: Sprite = screens([[...cellRows(0, 2), ...cellRows(5, 2)]])
    const kept = blocks(C64Screens.encode(fewer, setup({ codes: 'stable', previous: joined(first) }), 'area'))
    assert.deepEqual(kept.get('area_map0'), [3, 0, 2, 3, 2])
    assert.deepEqual(kept.get('area_chars0')?.slice(8, 16), Array<number>(8).fill(0))
    const pinned = blocks(C64Screens.encode(TWO, setup({ fixed: '9@0:1,0' }), 'area'))
    assert.deepEqual(pinned.get('area_map0'), [3, 0, 9, 2, 1])
  })

  it('refuses a cell with two colors of its own and a band over its limit', () => {
    const two: Sprite = screens([[...Array.from({ length: 8 }, () => '55660000'), ...cellRows(0, 0)]])
    assert.throws(() => C64Screens.encode(two, setup({}), 'area'), /needs a color of its own/)
    assert.throws(() => C64Screens.encode(TWO, setup({ bands: '2:0:1' }), 'area'), /distinct characters/)
  })

  it('reads an export back into the same frames', () => {
    for (const options of [{ bands: '1:64:4 1:0:4' }, { colors: 'cell', map: 'raw' }]) {
      const bytes: Uint8Array = joined(C64Screens.encode(TWO, setup(options), 'area'))
      const job = { bytes, spec: ExportSpecs.parse({ encoder: 'screen_set' }), colors: { background: 0, d022: 0, d023: 0, d025: 0, d026: 0 }, size: { width: 8, height: 16 }, multicolor: true }
      const frames: PixelImage[] = C64ScreensDecoder.decode(job)
      assert.deepEqual(frames.map((frame: PixelImage) => [...frame.pixels]), [0, 1].map((at: number) => [...(TWO.cels[0]?.[at]?.kind === 'image' ? TWO.cels[0][at].image.pixels : [])]))
      const again: Uint8Array = joined(C64Screens.encode(TWO, ScreenSets.setup(C64ScreensDecoder.options(bytes, 2)), 'area'))
      assert.deepEqual([...again], [...bytes])
    }
  })
})
