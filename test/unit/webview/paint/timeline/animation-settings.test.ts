import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { Sprites } from '@/domain/model/paint/sprite/sprite.model'
import { SpriteEdits } from '@/domain/model/paint/sprite/sprite-edits.model'
import { SpriteStructure } from '@/domain/model/paint/editor/sprite-structure.model'
import { AnimationSettingsRules } from '@/webview/paint/timeline/animation-settings'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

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
