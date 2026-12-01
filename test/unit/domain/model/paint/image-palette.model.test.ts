import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { ImagePalettes } from '../../../../../src/domain/model/paint/image-palette.model'
import { DomainError } from '../../../../../src/domain/model/shared/message.model'
import type { RgbaImage } from '../../../../../src/domain/model/paint/pixel-image.model'

function image(colors: readonly (readonly [number, number, number, number])[]): RgbaImage {
  return { width: colors.length, height: 1, pixels: Uint8Array.from(colors.flat()) }
}

describe('ImagePalettes', () => {
  it('takes the opaque colors, the most used first, and leaves the see-through pixels out', () => {
    const palette = ImagePalettes.of(image([[255, 0, 0, 255], [0, 0, 255, 255], [0, 0, 255, 255], [9, 9, 9, 10]]), 'bg.png')
    assert.deepEqual(palette, { key: 'image', label: 'bg.png', fixed: false, colors: ['0000ff', 'ff0000'] })
  })

  it('takes 255 colors and refuses the 256th', () => {
    const many = (count: number): RgbaImage => image(Array.from({ length: count }, (_, at: number) => [at, 0, 0, 255] as const))
    assert.equal(ImagePalettes.of(many(255), 'ok.png').colors.length, 255)
    assert.throws(() => ImagePalettes.of(many(256), 'big.png'), (error: unknown) => error instanceof DomainError)
  })
})
