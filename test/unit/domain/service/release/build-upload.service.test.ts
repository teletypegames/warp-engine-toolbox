import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { Metadata } from '@/domain/model/host/metadata.model'
import { Platform } from '@/domain/model/host/platform.model'
import { Marker } from '@/domain/model/project/marker.model'
import { Project } from '@/domain/model/project/project.model'
import { HostError } from '@/domain/model/shared/host-error.model'
import { DomainError } from '@/domain/model/shared/message.model'
import type { ApplicationKeyRepository, ApplicationKeyScope } from '@/domain/repository/host/application-key.repository'
import type { BuildFile, BuildTarget, PublishRepository } from '@/domain/repository/host/publish.repository'
import type { ConnectionService } from '@/domain/service/host/connection.service'
import { BuildUploadService } from '@/domain/service/release/build-upload.service'
import { MemoryFiles } from '@test/unit/fakes'
import { C64_DESCRIPTION } from '@test/unit/fixtures'

const PLATFORM: Platform = new Platform({ ...C64_DESCRIPTION, kinds: [{ name: 'package', upload: 'NAME-VERSION.prg', uploads: ['NAME-VERSION.prg', 'NAME-VERSION.d64', 'NAME-VERSION.crt'], required: true, optional: false, built: true, always: true }] })

class MemoryKeys implements ApplicationKeyRepository {
  public readonly keys: Map<string, string> = new Map<string, string>()
  public async find(scope: ApplicationKeyScope): Promise<string | null> { return Promise.resolve(this.keys.get(`${scope.host} ${scope.name}`) ?? null) }
  public async save(scope: ApplicationKeyScope, key: string): Promise<void> { this.keys.set(`${scope.host} ${scope.name}`, key); return Promise.resolve() }
  public async remove(scope: ApplicationKeyScope): Promise<void> { this.keys.delete(`${scope.host} ${scope.name}`); return Promise.resolve() }
}

class FakePublisher implements PublishRepository {
  public readonly calls: string[] = []
  public readonly texts: string[] = []
  public constructor(private readonly status: number | null = null) {}
  public async upload(target: BuildTarget, file: BuildFile): Promise<void> {
    if (this.status !== null) return Promise.reject(new HostError('refused', this.status))
    this.calls.push(`upload ${target.name} ${target.version} ${file.name}`)
    this.texts.push(new TextDecoder().decode(file.bytes))
    return Promise.resolve()
  }
  public async publish(target: BuildTarget, platform: string): Promise<void> { this.calls.push(`publish ${target.name} ${target.version} ${platform}`); return Promise.resolve() }
}

function project(platform: Platform | null = PLATFORM): Project {
  return new Project({
    folder: '/games/duel', folderName: 'duel', markerPath: '/games/duel/.woodpecker.yaml', marker: Marker.parse('platform: c64\n'),
    platform, metadataPath: '/games/duel/we.metadata.json', metadataFormat: 'json', metadata: Metadata.parse('{"name":"duel","title":"Duel","version":"0.1.0"}', 'json')
  })
}

function service(publisher: FakePublisher, keys: MemoryKeys = new MemoryKeys()): BuildUploadService {
  const files: MemoryFiles = new MemoryFiles({ '/games/duel/duel.prg': 'program', '/games/duel/dist/duel.d64': 'disk', '/games/duel/main.asm': '' })
  const connection = { hostUrl: (): string => 'https://compo.example', publisher: (): PublishRepository => publisher } as unknown as ConnectionService
  return new BuildUploadService(files, connection, keys)
}

describe('BuildUploadService', () => {
  it('finds the files of every extension the package has', async () => {
    assert.deepEqual((await service(new FakePublisher()).builds(project())).sort(), ['/games/duel/dist/duel.d64', '/games/duel/duel.prg'])
    await assert.rejects(service(new FakePublisher()).builds(project(null)), DomainError)
  })

  it('uploads the build and the metadata under the release name, then publishes', async () => {
    const publisher: FakePublisher = new FakePublisher()
    const uploads: BuildUploadService = service(publisher)
    await uploads.saveKey(project(), ' secret\n')
    await uploads.upload({ project: project(), version: '1.0', path: '/games/duel/dist/duel.d64' })
    assert.deepEqual(publisher.calls, ['upload duel 1.0 duel-1.0.d64', 'upload duel 1.0 duel-1.0.metadata.json', 'publish duel 1.0 c64'])
    assert.equal(publisher.texts[0], 'disk')
    assert.deepEqual(JSON.parse(publisher.texts[1] ?? ''), { name: 'duel', title: 'Duel', version: '1.0' })
  })

  it('needs a key, and forgets only one the host does not know', async () => {
    await assert.rejects(service(new FakePublisher()).upload({ project: project(), version: '1.0', path: '/games/duel/duel.prg' }), DomainError)
    for (const [status, kept] of [[401, false], [403, true], [422, true]] as const) {
      const uploads: BuildUploadService = service(new FakePublisher(status))
      await uploads.saveKey(project(), 'secret')
      await assert.rejects(uploads.upload({ project: project(), version: '1.0', path: '/games/duel/duel.prg' }), HostError)
      assert.equal(await uploads.hasKey(project()), kept)
    }
  })
})
