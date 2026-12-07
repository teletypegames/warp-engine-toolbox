import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { PalettePresets } from '@/domain/model/paint/editor/palette-preset.model'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import type { GraphicsDescription } from '@/domain/model/host/graphics-description.model'
import type { ProfilePalette } from '@/domain/model/paint/editor/sprite-message.model'
import type { Sprite, SpriteProperty } from '@/domain/model/paint/sprite/sprite.model'
import { C64 } from '@test/unit/domain/service/paint/profiles.fixture'

const TIC80: GraphicsDescription = {
  profile: 'tic80', meta: null, freeSize: null, exports: {},
  palettes: [{ key: 'sweetie16', label: 'Sweetie 16', fixed: false, colors: ['1a1c2c', '5d275d', 'b13e53', 'ef7d57', 'ffcd75', 'a7f070', '38b764', '257179', '29366f', '3b5dc9', '41a6f6', '73eff7', 'f4f4f4', '94b0c2', '566c86', '333c57'] }],
  presets: [{ key: 'tile', label: 'Tile 8×8', width: 8, height: 8, pixelRatio: [1, 1], colors: { max: 16, transparent: true, slots: [] }, cell: null, export: 'cart' }]
}

function sprite(properties: Record<string, SpriteProperty>): Sprite {
  const made: Sprite = Sprites.create({ width: 8, height: 8, palette: { colors: [{ red: 0, green: 0, blue: 0, alpha: 0 }] }, pixelRatio: { width: 1, height: 1 } })
  return { ...made, properties: { ...made.properties, ...properties } }
}

function keys(palettes: readonly ProfilePalette[]): string[] {
  return palettes.map((palette: ProfilePalette) => palette.key)
}

describe('PalettePresets', () => {
  it('holds the 38 built-in palettes of LibreSprite, the transparent entry at 0', () => {
    const all: readonly ProfilePalette[] = PalettePresets.all()
    assert.equal(all.length, 38)
    const pico8: ProfilePalette | undefined = all.find((palette: ProfilePalette) => palette.key === 'libresprite.pico-8')
    assert.ok(pico8 !== undefined)
    assert.equal(pico8.label, 'PICO-8')
    assert.equal(pico8.colors.length, 17)
    assert.deepEqual(pico8.colors[0], { red: 0, green: 0, blue: 0, alpha: 0 })
    assert.ok(all.every((palette: ProfilePalette) => palette.colors.length <= 256))
  })

  it('offers nothing on a fixed palette', () => {
    assert.deepEqual(PalettePresets.choices(C64, sprite({ 'warpengine.palette': 'pepto' }), true), [])
  })

  it('offers the profile palette first, then the presets that fit the sprite preset', () => {
    const choices: string[] = keys(PalettePresets.choices(TIC80, sprite({ 'warpengine.preset': 'tile' }), false))
    assert.equal(choices[0], 'sweetie16')
    assert.ok(choices.includes('libresprite.pico-8'))
    assert.ok(!choices.includes('libresprite.nes'))
  })

  it('offers every preset when the sprite preset sets no color limit', () => {
    assert.equal(PalettePresets.choices(TIC80, sprite({}), false).length, 39)
  })

  it('names the choice only while the sprite still has its colors', () => {
    const choices: ProfilePalette[] = PalettePresets.choices(TIC80, sprite({}), false)
    const pico8: ProfilePalette | undefined = choices.find((palette: ProfilePalette) => palette.key === 'libresprite.pico-8')
    assert.ok(pico8 !== undefined)
    assert.equal(PalettePresets.current(choices, 'libresprite.pico-8', pico8.colors), 'libresprite.pico-8')
    assert.equal(PalettePresets.current(choices, 'libresprite.pico-8', pico8.colors.slice(0, -1)), null)
    assert.equal(PalettePresets.current(choices, undefined, pico8.colors), null)
  })
})
