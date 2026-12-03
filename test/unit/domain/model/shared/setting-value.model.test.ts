import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { SettingValues } from '@/domain/model/shared/setting-value.model'

describe('SettingValues', () => {
  it('takes a number within its limits and falls back otherwise', () => {
    assert.equal(SettingValues.number(12, 10, { min: 2, max: 60 }), 12)
    assert.equal(SettingValues.number(1, 10, { min: 2 }), 10)
    assert.equal(SettingValues.number(61, 10, { min: 2, max: 60 }), 10)
    assert.equal(SettingValues.number('12', 10, { min: 2 }), 10)
    assert.equal(SettingValues.number(Number.NaN, 10, { min: 2 }), 10)
  })

  it('takes a choice, a boolean and a trimmed text', () => {
    assert.equal(SettingValues.choice('right', ['left', 'right'] as const, 'left'), 'right')
    assert.equal(SettingValues.choice('up', ['left', 'right'] as const, 'left'), 'left')
    assert.equal(SettingValues.boolean(false, true), false)
    assert.equal(SettingValues.boolean('false', true), true)
    assert.equal(SettingValues.text('  /games ', ''), '/games')
    assert.equal(SettingValues.text(3, 'x'), 'x')
  })

  it('takes #rrggbb and #rrggbbaa colors in lower case and reads their channels', () => {
    assert.equal(SettingValues.color('#FF8000', '#000000'), '#ff8000')
    assert.equal(SettingValues.color('#ff800080', '#000000'), '#ff800080')
    assert.equal(SettingValues.color('red', '#000000'), '#000000')
    assert.equal(SettingValues.color('', ''), '')
    assert.deepEqual(SettingValues.rgb('#ff8000', [1, 2, 3]), [255, 128, 0])
    assert.deepEqual(SettingValues.rgb('#ff800080', [1, 2, 3]), [255, 128, 0])
    assert.deepEqual(SettingValues.rgb('nope', [1, 2, 3]), [1, 2, 3])
  })
})
