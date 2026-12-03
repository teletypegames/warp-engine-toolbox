import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { Sprites } from '../../../../src/domain/model/paint/sprite.model'
import { SpriteEdits } from '../../../../src/domain/model/paint/sprite-edits.model'
import { SpriteStructure } from '../../../../src/domain/model/paint/sprite-structure.model'
import { AnimationSettingsRules } from '../../../../src/webview/paint/animation-settings'
import type { Sprite } from '../../../../src/domain/model/paint/sprite.model'

function still(): Sprite {
  return Sprites.create({ width: 8, height: 8, palette: { colors: [{ red: 0, green: 0, blue: 0, alpha: 0 }] }, pixelRatio: { width: 1, height: 1 } })
}

describe('AnimationSettingsRules.animated', () => {
  it('opens a one-frame sprite without tags in the still layout', () => {
    assert.equal(AnimationSettingsRules.animated(still()), false)
    assert.equal(AnimationSettingsRules.animated(null), false)
    assert.equal(AnimationSettingsRules.defaults().timeline, false)
  })

  it('opens a sprite with more frames, or with a tag, in the animation layout', () => {
    const frames: Sprite = still()
    SpriteEdits.apply(frames, SpriteStructure.addFrame(frames, 1, 0))
    assert.equal(AnimationSettingsRules.animated(frames), true)
    const tagged: Sprite = { ...still(), tags: [{ name: 'idle', from: 0, to: 0, direction: 'forward', repeat: 0, color: '6a9eff' }] }
    assert.equal(AnimationSettingsRules.animated(tagged), true)
  })
})
