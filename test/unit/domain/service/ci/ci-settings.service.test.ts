import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import type { CiProblem } from '../../../../../src/domain/model/ci/ci-field.model'
import { Platform } from '../../../../../src/domain/model/host/platform.model'
import { Marker } from '../../../../../src/domain/model/project/marker.model'
import { Project } from '../../../../../src/domain/model/project/project.model'
import { Metadata } from '../../../../../src/domain/model/host/metadata.model'
import type { MarkerCheckRequest } from '../../../../../src/domain/repository/host/build.repository'
import { CiSettingsService, type CiCheck, type CiSettings } from '../../../../../src/domain/service/ci/ci-settings.service'
import type { ConnectionService } from '../../../../../src/domain/service/host/connection.service'
import type { PlatformService } from '../../../../../src/domain/service/host/platform.service'
import { MemoryFiles } from '../../../fakes'
import { C64_DESCRIPTION, C64_OPTIONS } from '../../../fixtures'

const PATH = '/w/rabbit/.woodpecker.yaml'
const C64: Platform = new Platform({ ...C64_DESCRIPTION, options: C64_OPTIONS })
const PROJECT: Project = new Project({
  folder: '/w/rabbit', folderName: 'rabbit', markerPath: PATH, marker: Marker.parse('platform: c64\n'), platform: C64,
  metadataPath: null, metadataFormat: 'json', metadata: Metadata.empty()
})

function service(files: MemoryFiles, platform: Platform = C64, answer: string[] = []): { service: CiSettingsService, requests: MarkerCheckRequest[] } {
  const requests: MarkerCheckRequest[] = []
  const platforms = { find: async (name: string | null) => Promise.resolve(name === platform.name ? platform : null) } as unknown as PlatformService
  const build = { markerProblems: async (request: MarkerCheckRequest): Promise<string[]> => { requests.push(request); return Promise.resolve(answer) } }
  const connection = { signedBuild: async () => Promise.resolve(build) } as unknown as ConnectionService
  return { service: new CiSettingsService(files, platforms, connection), requests }
}

describe('CiSettingsService', () => {
  it('reads the marker into the form and names what is wrong in it', async () => {
    const files: MemoryFiles = new MemoryFiles({ [PATH]: 'platform: c64\nname: rabbit\noutline: true\nbuild: nasm\nfoo: x\n' })
    const settings: CiSettings = await service(files).service.load(PROJECT)
    assert.equal(settings.form.values['outline'], 'on')
    assert.deepEqual(settings.problems.map((problem: CiProblem) => problem.key), ['build', 'foo'])
  })

  it('refuses a host that does not describe the marker keys', async () => {
    const files: MemoryFiles = new MemoryFiles({ [PATH]: 'platform: c64\n' })
    await assert.rejects(service(files, new Platform(C64_DESCRIPTION)).service.load(PROJECT), /newer WarpEngine/)
  })

  it('writes the values, keeping the comments, the order and the unknown keys', async () => {
    const files: MemoryFiles = new MemoryFiles({ [PATH]: '# marker\nplatform: c64\nbuild: acme # asm\nfoo: x\n' })
    const problems: CiProblem[] = await service(files).service.save(PROJECT, { build: 'oscar64', outline: 'on', release: '' })
    assert.deepEqual(problems, [])
    assert.equal(files.files.get(PATH), '# marker\nplatform: c64\nbuild: oscar64 # asm\nfoo: x\noutline: on\n')
  })

  it('writes nothing while a field is wrong', async () => {
    const files: MemoryFiles = new MemoryFiles({ [PATH]: 'platform: c64\n' })
    const problems: CiProblem[] = await service(files).service.save(PROJECT, { build: 'nasm' })
    assert.deepEqual(problems.map((problem: CiProblem) => problem.key), ['build'])
    assert.equal(files.files.get(PATH), 'platform: c64\n')
  })

  it('asks the host about the marker the values make, and puts its problems on their keys', async () => {
    const files: MemoryFiles = new MemoryFiles({ [PATH]: 'platform: c64\nname: rabbit\nfoo: x\n' })
    const { service: ci, requests } = service(files, C64, ['foo: c64 has no such option'])
    const result: CiCheck = await ci.check(PROJECT, { media: 'x', outline: 'on' })
    assert.equal(result.byHost, true)
    assert.deepEqual(requests, [{ platform: 'c64', name: 'rabbit', options: { foo: 'x', outline: 'on' } }])
    assert.deepEqual(result.problems.map((problem: CiProblem) => problem.key), ['foo'])
    assert.equal(files.files.get(PATH), 'platform: c64\nname: rabbit\nfoo: x\n')
  })

  it('does not ask the host while a field is wrong', async () => {
    const files: MemoryFiles = new MemoryFiles({ [PATH]: 'platform: c64\n' })
    const { service: ci, requests } = service(files)
    const result: CiCheck = await ci.check(PROJECT, { test: 'unit' })
    assert.equal(result.byHost, false)
    assert.equal(requests.length, 0)
  })
})
