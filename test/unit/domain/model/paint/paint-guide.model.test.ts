import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { PaintGuides } from '../../../../../src/domain/model/paint/paint-guide.model'
import { PaintSettingsFiles } from '../../../../../src/domain/model/paint/paint-settings.model'

const GUIDES = [
  { every: 320, axis: 'x', when: { width: 960, height: 150 } },
  { at: 15, axis: 'y', when: { height: 150 } },
  { area: [0, 15, 320, 121] },
  { line: [2, 18, 318, 150], color: '#0000ff' },
  { every: 0, axis: 'x' }, { line: [1, 2, 3] }, { at: 1, axis: 'y', color: 'blue' }, { at: 3 }, { area: [0, 0, 0, 5] }, 'line'
]

describe('PaintGuides', () => {
  it('reads the three kinds with their conditions and leaves out what is none of them', () => {
    assert.deepEqual(PaintGuides.parse(GUIDES), [
      { kind: 'every', axis: 'x', step: 320, when: { width: 960, height: 150 }, color: null },
      { kind: 'at', axis: 'y', at: 15, when: { height: 150 }, color: null },
      { kind: 'area', x: 0, y: 15, width: 320, height: 121, when: null, color: null },
      { kind: 'line', x1: 2, y1: 18, x2: 318, y2: 150, when: null, color: '#0000ff' },
      { kind: 'at', axis: 'y', at: 1, when: null, color: null }
    ])
    assert.deepEqual(PaintGuides.parse({ every: 1 }), [])
  })

  it('picks the guides of a canvas size', () => {
    const guides = PaintGuides.parse(GUIDES)
    assert.deepEqual(PaintGuides.on(guides, 960, 150).map((guide) => guide.kind), ['every', 'at', 'area', 'line', 'at'])
    assert.deepEqual(PaintGuides.on(guides, 320, 150).map((guide) => guide.kind), ['at', 'area', 'line', 'at'])
    assert.deepEqual(PaintGuides.on(guides, 64, 64).map((guide) => guide.kind), ['area', 'line', 'at'])
  })

  it('keeps the guides through we.paint.json, and writes none when there are none', () => {
    const text: string = JSON.stringify({ colors: { c64: {} }, exports: {}, guides: GUIDES.slice(0, 4) })
    const settings = PaintSettingsFiles.parse(text)
    assert.deepEqual((JSON.parse(PaintSettingsFiles.serialize(settings)) as { guides: unknown }).guides, GUIDES.slice(0, 4))
    assert.equal('guides' in (JSON.parse(PaintSettingsFiles.serialize(PaintSettingsFiles.parse('{}'))) as object), false)
  })
})
