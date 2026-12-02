import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { CiFileRules } from '../../../../../src/domain/model/files/ci-file-rules.model'
import { CommonFileRules } from '../../../../../src/domain/model/files/common-file-rules.model'
import { FileChecks } from '../../../../../src/domain/model/files/file-check.model'
import { PlatformFileRules } from '../../../../../src/domain/model/files/platform-file-rules.model'
import { Platform } from '../../../../../src/domain/model/host/platform.model'
import { Metadata } from '../../../../../src/domain/model/host/metadata.model'
import { Marker } from '../../../../../src/domain/model/project/marker.model'
import { Project } from '../../../../../src/domain/model/project/project.model'
import { FileCheckService, type FileCheckHost } from '../../../../../src/domain/service/files/file-check.service'
import { MemoryFiles } from '../../../fakes'
import { C64_DESCRIPTION } from '../../../fixtures'
import type { FileCheckRow, FileReport } from '../../../../../src/domain/model/files/file-check.model'
import type { MarkerCheckRequest } from '../../../../../src/domain/repository/host/build.repository'

const FOLDER = '/w/rabbit'
const C64: Platform = new Platform({
  ...C64_DESCRIPTION,
  files: [
    { path: 'main.asm', folder: false, need: 'required', why: 'the program ACME assembles', when: { build: [null, 'acme'] } },
    { path: 'src/', folder: true, need: 'required', why: 'the C sources', when: { build: ['oscar64'] } },
    { path: '*.cfg', folder: false, need: 'optional', why: 'settings', when: {} }
  ]
})

function project(marker: string, platform: Platform | null = C64): Project {
  return new Project({
    folder: FOLDER, folderName: 'rabbit', markerPath: `${FOLDER}/.woodpecker.yaml`, marker: Marker.parse(marker), platform,
    metadataPath: `${FOLDER}/we.metadata.json`, metadataFormat: 'json', metadata: Metadata.empty()
  })
}

function service(files: MemoryFiles, host: FileCheckHost | null, requests: MarkerCheckRequest[] = []): FileCheckService {
  const wrapped: FileCheckHost | null = host && { metadataSchema: host.metadataSchema, markerProblems: async (request: MarkerCheckRequest): Promise<string[]> => { requests.push(request); return host.markerProblems(request) } }
  return new FileCheckService({ files, host: async () => (wrapped ? Promise.resolve(wrapped) : Promise.reject(new Error('No host is set'))), sources: [new CommonFileRules(), new CiFileRules(), new PlatformFileRules()] })
}

const HOST: FileCheckHost = { metadataSchema: async () => Promise.resolve({ type: 'object', required: ['name'] }), markerProblems: async () => Promise.resolve([]) }

function row(report: FileReport, path: string): FileCheckRow {
  const found: FileCheckRow | undefined = report.rows.find((item: FileCheckRow) => item.rule.path === path)
  assert.ok(found, `no row for ${path}`)
  return found
}

function files(extra: Record<string, string> = {}): MemoryFiles {
  return new MemoryFiles({ [`${FOLDER}/.woodpecker.yaml`]: 'platform: c64\n', [`${FOLDER}/we.metadata.json`]: '{"name":"rabbit"}', [`${FOLDER}/main.asm`]: '', ...extra })
}

describe('FileCheckService', () => {
  it('finds the required, recommended and optional files, and greys out what is not needed', async () => {
    const report: FileReport = await service(files(), HOST).check(project('platform: c64\n'))
    assert.equal(row(report, 'we.metadata.json').status, 'ok')
    assert.equal(row(report, '.woodpecker.yaml').status, 'ok')
    assert.equal(row(report, 'main.asm').status, 'ok')
    assert.equal(row(report, 'src/').status, 'absent')
    assert.equal(row(report, 'src/').applies, false)
    assert.equal(row(report, 'README.md').status, 'warning')
    assert.equal(row(report, '.gitignore').status, 'absent')
    assert.equal(row(report, 'we.paint.json').status, 'absent')
    assert.equal(row(report, 'assets_src/').status, 'absent')
    assert.equal(FileChecks.worst(report), 'warning')
  })

  it('follows the marker: another toolchain asks for other files', async () => {
    const report: FileReport = await service(files(), HOST).check(project('platform: c64\nbuild: oscar64\n'))
    assert.equal(row(report, 'main.asm').status, 'absent')
    assert.equal(row(report, 'src/').status, 'error')
  })

  it('wants we.paint.json and assets_src/ together', async () => {
    const report: FileReport = await service(files({ [`${FOLDER}/assets_src`]: '' }), HOST).check(project('platform: c64\n'))
    assert.equal(row(report, 'assets_src/').status, 'ok')
    assert.equal(row(report, 'we.paint.json').status, 'error')
  })

  it('checks the we.*.json files against their schemas and lists unknown ones and the older files', async () => {
    const extra = { [`${FOLDER}/we.metadata.json`]: '{}', [`${FOLDER}/we.strange.json`]: '{}', [`${FOLDER}/.warpengine/paint.json`]: '{}' }
    const report: FileReport = await service(files(extra), HOST).check(project('platform: c64\n'))
    assert.equal(row(report, 'we.metadata.json').status, 'error')
    assert.equal(row(report, 'we.strange.json').status, 'warning')
    assert.equal(row(report, '.warpengine/paint.json').status, 'warning')
    assert.equal(FileChecks.shown(report, 'common').some((item: FileCheckRow) => item.rule.path === 'metadata.json'), false)
  })

  it('matches a pattern against the files at its level', async () => {
    const report: FileReport = await service(files({ [`${FOLDER}/game.cfg`]: '', [`${FOLDER}/sub/deep.cfg`]: '' }), HOST).check(project('platform: c64\n'))
    assert.deepEqual(row(report, '*.cfg').found, ['game.cfg'])
  })

  it('asks the host about the marker, and checks the files without a host', async () => {
    const requests: MarkerCheckRequest[] = []
    const refusing: FileCheckHost = { ...HOST, markerProblems: async () => Promise.resolve(['build: nasm is not one of acme']) }
    const report: FileReport = await service(files(), refusing, requests).check(project('platform: c64\nname: rabbit\nbuild: nasm\n'))
    assert.deepEqual(report.marker.problems, ['build: nasm is not one of acme'])
    assert.deepEqual(requests, [{ platform: 'c64', name: 'rabbit', options: { build: 'nasm' } }])
    assert.equal(FileChecks.worst(report), 'error')
    const offline: FileReport = await service(files(), null).check(project('platform: c64\n'))
    assert.equal(offline.marker.skipped?.text, 'No host is set: the CI marker is not checked.')
    assert.equal(row(offline, 'we.metadata.json').status, 'ok')
  })

  it('falls back to the version file of an older host that names no files', async () => {
    const older: Platform = new Platform({ ...C64_DESCRIPTION, version: { source: 'command', command: 'cat package.json', file: 'package.json' } })
    const report: FileReport = await service(files(), HOST).check(project('platform: c64\n', older))
    assert.equal(row(report, 'package.json').status, 'error')
    assert.deepEqual(FileChecks.shown(report, 'platform').map((item: FileCheckRow) => item.rule.path), ['package.json'])
  })

  it('finds a file at one of its alternatives', async () => {
    const styled: Platform = new Platform({ ...C64_DESCRIPTION, files: [{ path: 'SOURCE/.clang-format', alternatives: ['SOURCE/lib/.clang-format'], folder: false, need: 'required', why: 'style', when: {} }] })
    const report: FileReport = await service(files({ [`${FOLDER}/SOURCE/lib/.clang-format`]: '' }), HOST).check(project('platform: c64\n', styled))
    assert.equal(row(report, 'SOURCE/.clang-format').status, 'ok')
    assert.deepEqual(row(report, 'SOURCE/.clang-format').found, ['SOURCE/lib/.clang-format'])
  })

  it('wants the Lua header of a platform whose metadata is there, we.metadata.json only beside it', async () => {
    const lua: Platform = new Platform({ ...C64_DESCRIPTION, metadata: { format: 'lua', file: null, keys: [] }, version: { source: 'command', command: "sed -n 's/^-- version: //p' inc/meta/meta.header.lua", file: null } })
    const header: Project = new Project({
      folder: FOLDER, folderName: 'rabbit', markerPath: `${FOLDER}/.woodpecker.yaml`, marker: Marker.parse('platform: tic80\n'), platform: lua,
      metadataPath: `${FOLDER}/inc/meta/meta.header.lua`, metadataFormat: 'lua', metadata: Metadata.empty()
    })
    const report: FileReport = await service(files({ [`${FOLDER}/inc/meta/meta.header.lua`]: '-- title: Rabbit' }), HOST).check(header)
    assert.equal(row(report, 'inc/meta/meta.header.lua').status, 'ok')
    assert.equal(row(report, 'we.metadata.json').rule.need, 'optional')
  })

  it('takes the marker the project was found by, whatever its name', async () => {
    const warp: Project = new Project({
      folder: FOLDER, folderName: 'rabbit', markerPath: `${FOLDER}/.woodpecker/warp.yaml`, marker: Marker.parse('platform: c64\n'), platform: C64,
      metadataPath: `${FOLDER}/we.metadata.json`, metadataFormat: 'json', metadata: Metadata.empty()
    })
    const report: FileReport = await service(files({ [`${FOLDER}/.woodpecker/warp.yaml`]: 'platform: c64\n' }), HOST).check(warp)
    assert.deepEqual(FileChecks.shown(report, 'ci').map((item: FileCheckRow) => [item.rule.path, item.status]), [['.woodpecker/warp.yaml', 'ok']])
  })
})
