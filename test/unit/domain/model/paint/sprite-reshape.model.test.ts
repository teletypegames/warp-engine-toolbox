import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { SpriteEdits } from '../../../../../src/domain/model/paint/sprite-edits.model'
import { SpriteReshape } from '../../../../../src/domain/model/paint/sprite-reshape.model'
import { Sprites } from '../../../../../src/domain/model/paint/sprite.model'
import { Transforms } from '../../../../../src/domain/model/paint/transform.model'
import type { PixelImage } from '../../../../../src/domain/model/paint/pixel-image.model'
import type { Sprite } from '../../../../../src/domain/model/paint/sprite.model'

const PALETTE = { colors: [{ red: 0, green: 0, blue: 0, alpha: 0 }, { red: 255, green: 255, blue: 255, alpha: 255 }, { red: 250, green: 250, blue: 250, alpha: 255 }, { red: 0, green: 0, blue: 0, alpha: 255 }] }

function sprite(rows: readonly string[]): Sprite {
  const made: Sprite = Sprites.create({ width: rows[0]?.length ?? 0, height: rows.length, palette: PALETTE, pixelRatio: { width: 1, height: 1 } })
  const cel = made.cels[0]?.[0]
  if (cel?.kind !== 'image') throw new Error('no cel')
  cel.image.pixels.set(rows.join('').split('').map(Number))
  return made
}

function rows(made: Sprite): string[] {
  const cel = made.cels[0]?.[0]
  if (cel?.kind !== 'image') throw new Error('no cel')
  const image: PixelImage = cel.image
  return Array.from({ length: image.height }, (_unused: unknown, y: number) => Array.from(image.pixels.slice(y * image.width, (y + 1) * image.width)).join(''))
}

describe('SpriteReshape', () => {
  it('resizes by the nearest pixel, up and down, without new colors', () => {
    const image: PixelImage = { width: 2, height: 1, pixels: Uint32Array.from([1, 3]) }
    assert.deepEqual(Array.from(Transforms.resize(image, 4, 2).pixels), [1, 1, 3, 3, 1, 1, 3, 3])
    assert.deepEqual(Array.from(Transforms.resize({ width: 4, height: 1, pixels: Uint32Array.from([1, 1, 3, 3]) }, 2, 1).pixels), [1, 3])
  })

  it('scales every cel and the canvas, and undoes', () => {
    const made: Sprite = sprite(['13', '31'])
    const edit = SpriteReshape.scale(made, { width: 4, height: 4 })
    SpriteEdits.apply(made, edit)
    assert.deepEqual([made.width, made.height], [4, 4])
    assert.deepEqual(rows(made), ['1133', '1133', '3311', '3311'])
    SpriteEdits.revert(made, edit)
    assert.deepEqual(rows(made), ['13', '31'])
  })

  it('floods the background away from the edges and keeps the same color inside the figure', () => {
    const made: Sprite = sprite(['12222', '23332', '23132', '23332', '22221'])
    const edit = SpriteReshape.removeBackground(made, 8)
    assert.notEqual(edit, null)
    if (edit !== null) SpriteEdits.apply(made, edit)
    assert.deepEqual(rows(made), ['00000', '03330', '03130', '03330', '00000'])
  })

  it('keeps near colors outside the tolerance', () => {
    const made: Sprite = sprite(['12', '21'])
    const edit = SpriteReshape.removeBackground(made, 2)
    if (edit !== null) SpriteEdits.apply(made, edit)
    assert.deepEqual(rows(made), ['02', '20'])
  })

  it('trims the canvas to the content', () => {
    const made: Sprite = sprite(['0000', '0310', '0000'])
    const edit = SpriteReshape.trim(made)
    assert.notEqual(edit, null)
    if (edit !== null) SpriteEdits.apply(made, edit)
    assert.deepEqual([made.width, made.height, ...rows(made)], [2, 1, '31'])
    assert.equal(SpriteReshape.trim(made), null)
    assert.equal(SpriteReshape.removeBackground(sprite(['03', '30'])), null)
  })
})
