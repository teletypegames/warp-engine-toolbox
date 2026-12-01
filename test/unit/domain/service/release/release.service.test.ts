import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { Marker } from '../../../../../src/domain/model/project/marker.model'
import { Metadata } from '../../../../../src/domain/model/host/metadata.model'
import { Project } from '../../../../../src/domain/model/project/project.model'
import type { ConnectionService } from '../../../../../src/domain/service/host/connection.service'
import type { ProjectService } from '../../../../../src/domain/service/project/project.service'
import { ReleaseService } from '../../../../../src/domain/service/release/release.service'
import { FakeGitFactory, MemoryFiles } from '../../../fakes'
import { C64, ELECTRON } from '../../../fixtures'

const METADATA = '/games/rabbit/we.metadata.json'

function project(): Project {
  return new Project({
    folder: '/games/rabbit', folderName: 'rabbit', markerPath: '/games/rabbit/.woodpecker.yaml', marker: Marker.parse('platform: c64\n'),
    platform: C64, metadataPath: METADATA, metadataFormat: 'json', metadata: Metadata.parse('{"name":"rabbit","version":"0.1.0"}', 'json')
  })
}

function service(files: MemoryFiles, git: FakeGitFactory): ReleaseService {
  return new ReleaseService({ sourceControl: git, files, connection: Object.create(null) as ConnectionService, projects: Object.create(null) as ProjectService })
}

describe('ReleaseService', () => {
  it('says what stands in the way of a release', async () => {
    const git: FakeGitFactory = new FakeGitFactory()
    const releases: ReleaseService = service(new MemoryFiles(), git)
    assert.equal(await releases.readiness(project()), 'ready')
    git.git.clean = false
    assert.equal(await releases.readiness(project()), 'dirty')
    git.git.origin = null
    assert.equal(await releases.readiness(project()), 'unconnected')
  })

  it('offers stable and beta versions', () => {
    const releases: ReleaseService = service(new MemoryFiles(), new FakeGitFactory())
    assert.deepEqual(releases.candidates('1.2.3', 'stable'), ['1.2.4', '1.3.0', '2.0.0'])
    assert.deepEqual(releases.candidates('1.2.3', 'beta'), ['1.2.4-beta.1', '1.3.0-beta.1', '2.0.0-beta.1'])
  })

  it('writes the version and the changelog, then commits, tags and pushes', async () => {
    const files: MemoryFiles = new MemoryFiles({ [METADATA]: '{"name":"rabbit","version":"0.1.0"}' })
    const git: FakeGitFactory = new FakeGitFactory()
    await service(files, git).release({ project: project(), version: '0.2.0', remote: 'origin', report: () => undefined })
    assert.match(files.files.get(METADATA) ?? '', /"version": "0.2.0"/)
    assert.match(files.files.get('/games/rabbit/CHANGELOG.md') ?? '', /^# Changelog\n\n## 0\.2\.0 — \d{4}-\d{2}-\d{2}\n\n- Faster rabbit \(abcdef1\)\n/)
    assert.deepEqual(git.git.calls, ['fetch', 'add', 'commit Release 0.2.0', 'tag v0.2.0', 'push origin HEAD v0.2.0'])
  })

  it('keeps a package.json that names a version in step with the metadata, and leaves one without alone', async () => {
    const pkg = '/games/rabbit/package.json'
    const files: MemoryFiles = new MemoryFiles({ [METADATA]: '{"name":"rabbit","version":"0.1.0"}', [pkg]: '{\n  "name": "rabbit",\n  "version": "0.1.0"\n}\n' })
    await service(files, new FakeGitFactory()).release({ project: project(), version: '0.2.0', remote: 'origin', report: () => undefined })
    assert.equal(files.files.get(pkg), '{\n  "name": "rabbit",\n  "version": "0.2.0"\n}\n')

    const bare: MemoryFiles = new MemoryFiles({ [METADATA]: '{"name":"rabbit","version":"0.1.0"}', [pkg]: '{\n  "name": "rabbit"\n}\n' })
    await service(bare, new FakeGitFactory()).release({ project: project(), version: '0.2.0', remote: 'origin', report: () => undefined })
    assert.equal(bare.files.get(pkg), '{\n  "name": "rabbit"\n}\n')
  })

  it('writes the version where the platform reads it, keeping the other fields in place', async () => {
    const pkg = '/apps/store/package.json'
    const files: MemoryFiles = new MemoryFiles({ [pkg]: '{\n  "name": "store",\n  "version": "3.4.0",\n  "main": "main.js"\n}\n' })
    const electron: Project = new Project({
      folder: '/apps/store', folderName: 'store', markerPath: '/apps/store/.woodpecker.yaml', marker: Marker.parse('platform: electron\n'),
      platform: ELECTRON, metadataPath: '/apps/store/we.metadata.json', metadataFormat: 'json', metadata: Metadata.parse('{"name":"store"}', 'json')
    })
    await service(files, new FakeGitFactory()).release({ project: electron, version: '3.5.0', remote: 'origin', report: () => undefined })
    assert.equal(files.files.get(pkg), '{\n  "name": "store",\n  "version": "3.5.0",\n  "main": "main.js"\n}\n')
    assert.equal(files.files.get('/apps/store/we.metadata.json'), undefined)
  })
})
