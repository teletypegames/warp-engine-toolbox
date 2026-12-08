import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { C64BitmapSet } from '@/domain/model/paint/platform/commodore/c64-bitmap-set.model'
import { BitmapSetups } from '@/domain/model/paint/platform/commodore/c64-bitmap-set-setup.model'
import { ExportBlocks } from '@/domain/model/paint/export/export-blocks.model'
import { Palettes } from '@/domain/model/paint/sprite/palette.model'
import { PixelImages } from '@/domain/model/paint/sprite/pixel-image.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import type { BitmapSetOptions } from '@/domain/model/paint/format/paint-codec.model'
import type { LabeledBytes } from '@/domain/model/paint/format/export-wrapper.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** A frame is a row of cells, each a text of colors (0 the background) repeated over the cell. */
function sprite(frames: readonly (readonly string[])[]): Sprite {
  const width: number = (frames[0]?.length ?? 0) * 4
  const made: Sprite = Sprites.create({ width, height: 8, palette: Palettes.fromHex(Array.from({ length: 17 }, () => '000000')), pixelRatio: { width: 2, height: 1 } })
  return { ...made, frames: frames.map(() => ({ duration: 100 })), cels: [frames.map((cells: readonly string[]) => {
    const image: PixelImage = PixelImages.create(width, 8)
    cells.forEach((colors: string, cell: number) => {
      for (let at = 0; at < 32; at++) PixelImages.set(image, cell * 4 + at % 4, Math.floor(at / 4), parseInt(colors.charAt(at % colors.length), 16) + 1)
    })
    return { kind: 'image' as const, opacity: 255, image }
  })] }
}

function encode(frames: readonly (readonly string[])[], options: Partial<BitmapSetOptions> = {}): LabeledBytes[] {
  return C64BitmapSet.encode(sprite(frames), { options: { ...BitmapSetups.NONE, ...options }, background: 0 }, 'pic')
}

function bytes(list: readonly LabeledBytes[], label: string): number[] {
  return [...(list.find((block: LabeledBytes) => block.label === label)?.bytes ?? [])]
}

describe('C64BitmapSet', () => {
  it('writes the base and each frame as a mask and its changed cells', () => {
    const blocks: LabeledBytes[] = encode([['1', '2', '0'], ['1', '3', '0'], ['4', '2', '5']])
    assert.deepEqual(bytes(blocks, 'pic_base_col'), [1, 2, 5])
    assert.deepEqual(bytes(blocks, 'pic_base_scr'), [0, 0, 0])
    assert.deepEqual(bytes(blocks, 'pic_scene_runs'), [0, 0, 3, 255])
    assert.deepEqual(bytes(blocks, 'pic_scene0'), [0])
    assert.deepEqual(bytes(blocks, 'pic_scene1'), [2, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x55, 0x30])
    assert.equal(bytes(blocks, 'pic_scene2').length, 1 + 2 * 9)
  })

  it('keeps the color every three-color frame has in color RAM', () => {
    const blocks: LabeledBytes[] = encode([['0112'], ['0123'], ['0345']])
    assert.deepEqual(bytes(blocks, 'pic_base_col'), [3])
    assert.throws(() => encode([['0123'], ['0456']]), /color RAM through frames 0, 1\./)
    assert.throws(() => encode([['1234']]), /of frame 0 has more colors/)
  })

  it('gives every frame of a part a mask for every union of the part', () => {
    const blocks: LabeledBytes[] = encode([['1', '1', '1'], ['2', '1', '1'], ['1', '2', '1']], { parts: 'head:0-2', unions: 'near:0-1', files: 'io:head2' })
    assert.deepEqual(bytes(blocks, 'pic_near_runs'), [0, 0, 1, 255])
    assert.deepEqual(bytes(blocks, 'pic_head2').slice(0, 2), [2, 0])
    assert.deepEqual(bytes(blocks, 'pic_head1').slice(0, 2), [1, 1])
    assert.deepEqual(ExportBlocks.byFile(blocks).map(([suffix, list]) => [suffix, list.length]), [['', 7], ['io', 1]])
    const text = String(ExportBlocks.render(blocks, 'c'))
    assert.match(text, /#define PIC_NEAR_CELLS 1\n#define PIC_NEAR_MASK 1\n/)
    assert.match(text, /#define PIC_HEAD_FRAMES 3\n/)
  })

  it('refuses parts that share a cell and settings it cannot read', () => {
    assert.throws(() => encode([['1'], ['2'], ['3']], { parts: 'a:0-1 b:2' }), /overlap/)
    assert.throws(() => encode([['1']], { region: '0,0,2,1' }), /region/)
    assert.throws(() => encode([['1']], { parts: 'a:0-3' }), /parts/)
    assert.throws(() => encode([['1'], ['1']], { parts: 'a:0', unions: 'b:1' }), /not inside/)
    assert.throws(() => encode([['1'], ['2']], { files: 'x:nothing' }), /files/)
    assert.throws(() => encode([['1'], ['2']], { files: 'x:scene1 y:scene1' }), /files/)
  })

  it('refuses what would lose a frame, write an empty array or name two blocks alike', () => {
    assert.throws(() => encode([['1'], ['2'], ['3']], { parts: 'a:0-1' }), /exactly one/)
    assert.throws(() => encode([['1'], ['2']], { parts: 'a:0-1,1' }), /exactly one/)
    assert.throws(() => encode([['1']]), /changes no cell/)
    const frames: string[][] = Array.from({ length: 14 }, (_unused, at) => (at < 12 ? [at === 1 ? '2' : '1', '1'] : ['1', at === 13 ? '2' : '1']))
    assert.throws(() => encode(frames, { parts: 'a:0-11 a1:12-13' }), /a10 is used twice/)
  })

  it('writes the constants of the assembler form', () => {
    assert.match(String(ExportBlocks.render(encode([['1'], ['2']]), 'acme')), /PIC_SCENE_CELLS = 1\nPIC_SCENE_MASK = 1\npic_scene_runs:/)
  })
})
