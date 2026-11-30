import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { Palettes } from '../../../../../src/domain/model/paint/palette.model'
import { PixelImages } from '../../../../../src/domain/model/paint/pixel-image.model'
import { PixelTexts } from '../../../../../src/domain/model/paint/pixel-text.model'
import { Sprites } from '../../../../../src/domain/model/paint/sprite.model'
import type { Sprite } from '../../../../../src/domain/model/paint/sprite.model'

const BLANK: Sprite = Sprites.create({ width: 8, height: 4, palette: Palettes.fromHex(['000000', 'ffffff', 'ff0000']), pixelRatio: { width: 1, height: 1 } })

describe('PixelTexts', () => {
  it('reads frames, comments and colors (see-through 0, color n as n + 1)', () => {
    assert.deepEqual(PixelTexts.parse('# a dot\n.1\n20\n---\n..\n..\n'), [[[0, 2], [3, 1]], [[0, 0], [0, 0]]])
  })

  it('refuses unknown characters and frames of different sizes', () => {
    assert.throws(() => PixelTexts.parse('.#x'))
    assert.throws(() => PixelTexts.parse('..\n---\n...'))
  })

  it('keeps a fixed canvas and draws from its top-left corner, or takes the art size', () => {
    const fixed: Sprite = PixelTexts.fill(BLANK, PixelTexts.parse('1.\n1.\n---\n2.\n..'), true)
    assert.deepEqual([fixed.width, fixed.height, fixed.frames.length], [8, 4, 2])
    const cel = fixed.cels[0]?.[0]
    assert.equal(cel?.kind === 'image' ? PixelImages.get(cel.image, 0, 1) : -1, 2)
    const free: Sprite = PixelTexts.fill(BLANK, PixelTexts.parse('111'), false)
    assert.deepEqual([free.width, free.height], [3, 1])
    assert.throws(() => PixelTexts.fill(BLANK, PixelTexts.parse('111111111'), true))
    assert.throws(() => PixelTexts.fill(BLANK, PixelTexts.parse('5'), true))
  })
})
