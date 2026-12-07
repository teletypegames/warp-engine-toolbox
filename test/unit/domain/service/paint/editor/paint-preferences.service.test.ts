import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { DEFAULT_PAINT_PREFERENCES, type PaintPreferences } from '@/domain/model/paint/editor/sprite-message.model'
import { PaintPreferencesService } from '@/domain/service/paint/editor/paint-preferences.service'
import { MemorySettings } from '@test/unit/settings.fake'

describe('PaintPreferencesService', () => {
  it('gives the defaults when nothing is set', () => {
    const service: PaintPreferencesService = new PaintPreferencesService(new MemorySettings())
    assert.deepEqual(service.preferences(), DEFAULT_PAINT_PREFERENCES)
    assert.deepEqual(service.switches(), { grid: true, checker: false, guides: true })
    assert.equal(service.exportOnSave(), false)
  })

  it('takes the look the user set and drops what is out of range', () => {
    const prefs: PaintPreferences = new PaintPreferencesService(new MemorySettings({
      'paint.defaultZoom': 'fit', 'paint.layout': 'still', 'paint.sidePanel': 'left', 'paint.swatchSize': 24, 'paint.checkerboard.light': '#FFFFFF',
      'paint.checkerboard.size': 1, 'paint.canvasBackground': '#202020', 'paint.selectionColors.first': '#ff0000', 'paint.onionSkin.before': 9,
      'paint.onionSkin.tintAfter': '#00ff00', 'paint.gridColor': 'grey'
    })).preferences()
    assert.equal(prefs.zoom, 'fit')
    assert.equal(prefs.layout, 'still')
    assert.equal(prefs.sidePanel, 'left')
    assert.equal(prefs.swatchSize, 24)
    assert.deepEqual(prefs.checkerColors, ['#ffffff', '#999999'])
    assert.equal(prefs.checkerSize, 8)
    assert.equal(prefs.canvasBackground, '#202020')
    assert.deepEqual(prefs.selectionColors, ['#ff0000', '#000000'])
    assert.equal(prefs.onionBefore, 0)
    assert.deepEqual(prefs.tintAfter, [0, 255, 0])
    assert.equal(prefs.gridColor, DEFAULT_PAINT_PREFERENCES.gridColor)
  })

  it('writes a flipped view switch', async () => {
    const repository: MemorySettings = new MemorySettings()
    const service: PaintPreferencesService = new PaintPreferencesService(repository)
    await service.saveSwitch('checker', true)
    assert.equal(repository.read('paint.showCheckerboard'), true)
    assert.equal(service.switches().checker, true)
  })
})
