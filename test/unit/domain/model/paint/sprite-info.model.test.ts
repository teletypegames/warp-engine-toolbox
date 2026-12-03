import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { SpriteInfos } from '../../../../../src/domain/model/paint/sprite-info.model'
import { Sprites } from '../../../../../src/domain/model/paint/sprite.model'
import type { InfoMessage } from '../../../../../src/domain/model/paint/sprite-message.model'
import type { Sprite, SpriteProperty } from '../../../../../src/domain/model/paint/sprite.model'

const PALETTE = { colors: [{ red: 0, green: 0, blue: 0, alpha: 0 }, { red: 255, green: 255, blue: 255, alpha: 255 }] }

function sprite(properties: Record<string, SpriteProperty>): Sprite {
  const made: Sprite = Sprites.create({ width: 16, height: 16, palette: PALETTE, pixelRatio: { width: 1, height: 1 } })
  return { ...made, properties: { ...made.properties, ...properties } }
}

describe('SpriteInfos', () => {
  it('gives a TIC-80 sprite its cart, place and spr() id from its own properties', () => {
    const info: InfoMessage = SpriteInfos.of(sprite({ 'warpengine.tic80.cart': 'inc/meta/meta.assets.lua', 'warpengine.tic80.place': 'SPRITES:0:46', 'warpengine.tic80.hash': 'abc' }), null, null)
    assert.deepEqual(info.tic80, { cart: 'inc/meta/meta.assets.lua', place: 'SPRITES:0:46', spr: 302, exported: true })
    assert.equal(info.export, null)
  })

  it('tells a placed TIC-80 sprite that was never written into the cart', () => {
    const info: InfoMessage = SpriteInfos.of(sprite({ 'warpengine.tic80.place': 'TILES:0:3' }), null, null)
    assert.deepEqual(info.tic80, { cart: null, place: 'TILES:0:3', spr: 3, exported: false })
  })

  it('has no cart place for a sprite without one', () => {
    assert.equal(SpriteInfos.of(sprite({}), null, null).tic80, null)
  })
})
