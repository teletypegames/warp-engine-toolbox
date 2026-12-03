import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { AppearanceSettingsService } from '@/domain/service/shared/appearance-settings.service'
import { SettingsService } from '@/domain/service/shared/settings.service'
import { MemorySettings } from '@test/unit/settings.fake'

describe('SettingsService', () => {
  it('gives the old behaviour when nothing is set', () => {
    const settings: SettingsService = new SettingsService(new MemorySettings())
    assert.equal(settings.localEnabled(), true)
    assert.equal(settings.httpTimeoutMs(), 30_000)
    assert.equal(settings.probeTimeoutMs(), 1500)
    assert.equal(settings.pipelinePollMs(), 10_000)
    assert.equal(settings.pipelinePollLimitMs(), 20 * 60_000)
    assert.equal(settings.localCiTimeoutMs(), 30 * 60_000)
    assert.equal(settings.docker(), 'docker')
    assert.equal(settings.defaultLocation(), '')
    assert.equal(settings.checkOnSave(), true)
    assert.equal(settings.dashboardStartup(), 'firstStart')
  })

  it('converts the units and ignores values out of range', () => {
    const settings: SettingsService = new SettingsService(new MemorySettings({ 'http.timeoutSeconds': 5, 'pipeline.pollSeconds': 1, docker: '  ', 'dashboard.openOnStartup': 'sometimes' }))
    assert.equal(settings.httpTimeoutMs(), 5000)
    assert.equal(settings.pipelinePollMs(), 10_000)
    assert.equal(settings.docker(), 'docker')
    assert.equal(settings.dashboardStartup(), 'firstStart')
  })

  it('offers nothing of the local engine while it is off', () => {
    const settings: SettingsService = new SettingsService(new MemorySettings({ 'local.enabled': false, 'local.offerSetup': true, 'localCi.offer': true }))
    assert.equal(settings.localEnabled(), false)
    assert.equal(settings.offerLocalSetup(), false)
    assert.equal(settings.offerLocalCi(), false)
  })

  it('tells a watcher about the keys it watches only', async () => {
    const repository: MemorySettings = new MemorySettings()
    const settings: SettingsService = new SettingsService(repository)
    let calls = 0
    const subscription = settings.watch(['local.enabled'], () => { calls++ })
    await repository.write('local.enabled', false)
    await repository.write('docker', 'podman')
    subscription.dispose()
    await repository.write('local.enabled', true)
    assert.equal(calls, 1)
  })

  it('counts and clears the settings for Reset', async () => {
    const repository: MemorySettings = new MemorySettings({ docker: 'podman', 'local.enabled': false })
    const settings: SettingsService = new SettingsService(repository)
    assert.equal(settings.countSet(['docker', 'url', 'local.enabled']), 2)
    await settings.clear(['docker'])
    assert.equal(settings.docker(), 'docker')
  })
})

describe('AppearanceSettingsService', () => {
  it('gives the old look when nothing is set, and the chosen one otherwise', () => {
    const defaults: AppearanceSettingsService = new AppearanceSettingsService(new MemorySettings())
    assert.deepEqual([defaults.showStatusBar(), defaults.statusBarSide(), defaults.statusBarText()], [true, 'left', 'full'])
    assert.deepEqual([defaults.projectRuns(), defaults.projectReleases(), defaults.versionDisplay()], [10, 15, 'description'])
    assert.deepEqual([defaults.catalogGrouping(), defaults.dashboardTab(), defaults.timeFormat(), defaults.playPlacement()], ['platform', 'last', 'relative', 'beside'])
    const chosen: AppearanceSettingsService = new AppearanceSettingsService(new MemorySettings({
      'pipeline.statusBarAlignment': 'right', 'pipeline.statusBarText': 'icon', 'projectView.runs': 500, 'projectView.showVersion': 'label',
      'catalogView.groupBy': 'status', 'dashboard.defaultTab': 'catalog', 'dashboard.timeFormat': 'absolute', 'play.openIn': 'window'
    }))
    assert.deepEqual([chosen.statusBarSide(), chosen.statusBarText(), chosen.projectRuns(), chosen.versionDisplay()], ['right', 'icon', 10, 'label'])
    assert.deepEqual([chosen.catalogGrouping(), chosen.dashboardTab(), chosen.timeFormat(), chosen.playPlacement()], ['status', 'catalog', 'absolute', 'window'])
  })
})
