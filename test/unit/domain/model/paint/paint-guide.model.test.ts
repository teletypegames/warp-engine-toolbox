import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { PaintGuides } from '../../../../../src/domain/model/paint/paint-guide.model'
import { PaintSettingsFiles } from '../../../../../src/domain/model/paint/paint-settings.model'

const GUIDES = [
  { every: 320, axis: 'x', when: { width: 960, height: 150 } },
  { at: 15, axis: 'y', when: { height: 150 } },
  { area: [0, 15, 320, 121] },
  { every: 0, axis: 'x' }, { at: 3 }, { area: [0, 0, 0, 5] }, 'line'
]

describe('PaintGuides', () => {
  it('reads the three kinds with their conditions and leaves out what is none of them', () => {
    assert.deepEqual(PaintGuides.parse(GUIDES), [
      { kind: 'every', axis: 'x', step: 320, when: { width: 960, height: 150 } },
      { kind: 'at', axis: 'y', at: 15, when: { height: 150 } },
      { kind: 'area', x: 0, y: 15, width: 320, height: 121, when: null }
    ])
    assert.deepEqual(PaintGuides.parse({ every: 1 }), [])
  })

  it('picks the guides of a canvas size', () => {
    const guides = PaintGuides.parse(GUIDES)
    assert.deepEqual(PaintGuides.on(guides, 960, 150).map((guide) => guide.kind), ['every', 'at', 'area'])
    assert.deepEqual(PaintGuides.on(guides, 320, 150).map((guide) => guide.kind), ['at', 'area'])
    assert.deepEqual(PaintGuides.on(guides, 64, 64).map((guide) => guide.kind), ['area'])
  })

  it('keeps the guides through we.paint.json, and writes none when there are none', () => {
    const text: string = JSON.stringify({ colors: { c64: {} }, exports: {}, guides: GUIDES.slice(0, 3) })
    const settings = PaintSettingsFiles.parse(text)
    assert.deepEqual((JSON.parse(PaintSettingsFiles.serialize(settings)) as { guides: unknown }).guides, GUIDES.slice(0, 3))
    assert.equal('guides' in (JSON.parse(PaintSettingsFiles.serialize(PaintSettingsFiles.parse('{}'))) as object), false)
  })
})
