import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import type { ScaffoldRequest, ScaffoldResult, Software } from '@/domain/model/host/catalog.model'
import { GitRemotes } from '@/domain/model/project/git-remote.model'
import type { LocalProvider, LocalTask } from '@/domain/model/host/local-ci.model'
import type { WellKnown } from '@/domain/model/host/local-engine.model'
import { Marker } from '@/domain/model/project/marker.model'
import { DomainError, type Message } from '@/domain/model/shared/message.model'
import { Metadata } from '@/domain/model/host/metadata.model'
import { Project } from '@/domain/model/project/project.model'
import { RemoteStates, type RemoteState } from '@/domain/model/release/remote-state.model'
import type { LocalProviderRepository } from '@/domain/repository/host/local-provider.repository'
import type { AdminRepositories, WarpEngineGateway } from '@/domain/repository/host/warp-engine.gateway'
import type { ConnectionService } from '@/domain/service/host/connection.service'
import { HostService } from '@/domain/service/host/host.service'
import { LocalCiService } from '@/domain/service/local/local-ci.service'
import { LocalEngineService } from '@/domain/service/host/local-engine.service'
import type { ProjectService } from '@/domain/service/project/project.service'
import { ReleaseService } from '@/domain/service/release/release.service'
import { FakeGitFactory, MemoryFiles } from '@test/unit/fakes'
import { C64 } from '@test/unit/fixtures'

const LOCAL = 'http://127.0.0.1:7470'
const PUSH = 'http://warp:tok@localhost:7471/games/rabbit.git'

function provider(key: string, state: LocalProvider['state']): LocalProvider {
  return { key, label: key, role: key === 'gitea' ? 'scm' : 'ci', requires: [], description: '', state, message: null }
}

function task(state: LocalTask['state'], steps: string[], result: Record<string, unknown> | null = null, error: string | null = null): LocalTask {
  return { id: 3, kind: 'local_ci', target: '1', state, steps: steps.map((text: string) => ({ at: '', text })), result, error }
}

class Providers implements LocalProviderRepository {
  public polls: LocalTask[] = []
  public setUpFor: number[] = []
  public states: LocalProvider[] = [provider('gitea', 'ready'), provider('woodpecker', 'ready')]
  public async providers(): Promise<LocalProvider[]> { return Promise.resolve(this.states) }
  public async task(): Promise<LocalTask> {
    const next: LocalTask | undefined = this.polls.shift()
    return next ? Promise.resolve(next) : Promise.reject(new Error('no more polls'))
  }
  public async setUpCi(softwareId: number): Promise<LocalTask> { this.setUpFor.push(softwareId); return Promise.resolve(task('queued', ['queued'])) }
}

function project(): Project {
  return new Project({
    folder: '/games/rabbit', folderName: 'rabbit', markerPath: '/games/rabbit/.woodpecker.yaml', marker: Marker.parse('platform: c64\n'),
    platform: C64, metadataPath: '/games/rabbit/we.metadata.json', metadataFormat: 'json', metadata: Metadata.parse('{"name":"rabbit","version":"0.1.0"}', 'json')
  })
}

async function world(known: Software | null, limitMs?: () => number): Promise<{ service: LocalCiService, providers: Providers, git: FakeGitFactory, scaffolded: string[], host: { url: string } }> {
  const wellKnown: WellKnown = { engine: 'warp-engine', version: '5.4.0', api: 2, name: 'Local', profile: 'local', signIn: [], adminApi: '/api/admin/v2',
                                 admin: false, sync: { inbound: false, target: null } }
  const host: { url: string } = { url: LOCAL }
  const hosts: HostService = new HostService({ configuredUrl: () => host.url, configuredHosts: () => [], saveUrl: async () => Promise.resolve(), saveHosts: async () => Promise.resolve() })
  const local: LocalEngineService = new LocalEngineService({ probe: async (url: string) => Promise.resolve(url === LOCAL ? wellKnown : null) },
                                                           { port: async () => Promise.resolve(null), tokenFile: async () => Promise.resolve('tok'), tokenFromContainer: async () => Promise.resolve(null), dataFolder: async () => Promise.resolve(null), configured: async () => Promise.resolve(false) }, hosts)
  await local.discover()
  const providers: Providers = new Providers()
  const scaffolded: string[] = []
  const catalog = {
    softwareByName: async (): Promise<Software | null> => Promise.resolve(known),
    scaffold: async (request: ScaffoldRequest): Promise<ScaffoldResult> => {
      scaffolded.push(request.name)
      return Promise.resolve({ software: { id: 9, name: request.name } as Software, repository: { owner: 'games', name: request.name, htmlUrl: null, cloneUrl: null, sshUrl: null }, ciRepositoryId: null, warnings: [] } as ScaffoldResult)
    }
  }
  const gateway = { admin: (): AdminRepositories => ({ catalog, local: providers } as unknown as AdminRepositories) } as unknown as WarpEngineGateway
  const git: FakeGitFactory = new FakeGitFactory()
  return { service: new LocalCiService({ gateway, local, sourceControl: git, wait: async () => Promise.resolve(), ...(limitMs ? { limitMs } : {}) }), providers, git, scaffolded, host }
}

describe('LocalCiService', () => {
  it('offers the local CI only on the local host, signed in, to a project without a CI repository', async () => {
    const { service, host } = await world(null)
    const state: RemoteState = RemoteStates.empty(project(), { head: null, branch: 'master', defaultBranch: 'master' }, true)

    assert.equal(service.needsSetUp(state), true)
    assert.equal(service.needsSetUp({ ...state, signedIn: false }), false)
    assert.equal(service.needsSetUp({ ...state, error: 'Unauthorized', unauthorized: true }), false)
    assert.equal(service.needsSetUp({ ...state, ciRepository: { id: 1 } as RemoteState['ciRepository'] }), false)
    assert.equal(await service.ready(), true)
    assert.equal(await service.offerable(state, []), true)
    assert.equal(await service.offerable(state, ['rabbit']), false)
    host.url = 'https://games.example.org'
    assert.equal(service.needsSetUp(state), false)
    assert.equal(await service.offerable(state, []), false)
  })

  it('follows the task, reports its steps once, and pushes to the wplocal remote', async () => {
    const { service, providers, git, scaffolded } = await world({ id: 4, name: 'rabbit' } as Software)
    providers.polls = [task('running', ['queued', 'start warp-engine-local-gitea']),
                        task('succeeded', ['queued', 'start warp-engine-local-gitea', 'let warp push'], { pushUrl: PUSH, remoteName: 'wplocal', warnings: [] })]
    const reported: string[] = []

    const setup = await service.setUp(project(), (message: Message) => { reported.push(String(message.args[0] ?? message.text)) })

    assert.deepEqual(providers.setUpFor, [4])
    assert.deepEqual(scaffolded, [])
    assert.equal(setup.pushUrl, PUSH)
    assert.deepEqual(reported.filter((text: string) => ['queued', 'start warp-engine-local-gitea', 'let warp push'].includes(text)), ['queued', 'start warp-engine-local-gitea', 'let warp push'])
    assert.equal(git.git.named.get('wplocal'), PUSH)
    assert.ok(git.git.calls.includes('push -u wplocal master'), git.git.calls.join(', '))
  })

  it('puts a project the local catalog does not know there first', async () => {
    const { service, providers, scaffolded } = await world(null)
    providers.polls = [task('succeeded', [], { pushUrl: PUSH })]

    await service.setUp(project(), () => undefined)

    assert.deepEqual(scaffolded, ['rabbit'])
    assert.deepEqual(providers.setUpFor, [9])
  })

  it('gives up following a task after the configured time limit', async () => {
    const { service, providers } = await world({ id: 4, name: 'rabbit' } as Software, () => -1)
    providers.polls = [task('running', ['queued'])]

    await assert.rejects(service.setUp(project(), () => undefined), (error: unknown) => error instanceof DomainError && error.message.includes('still working'))
  })

  it('fails with the engine\'s reason', async () => {
    const { service, providers } = await world({ id: 4, name: 'rabbit' } as Software)
    providers.polls = [task('failed', ['pull gitea'], null, 'no Docker socket')]

    await assert.rejects(service.setUp(project(), () => undefined), (error: unknown) => error instanceof DomainError && error.message.includes('no Docker socket'))
  })

  it('asks for the installer when the local CI is not running', async () => {
    const { service, providers } = await world({ id: 4, name: 'rabbit' } as Software)
    providers.states = [provider('gitea', 'ready'), provider('woodpecker', 'off')]

    await assert.rejects(service.setUp(project(), () => undefined), (error: unknown) => error instanceof DomainError && error.message.includes('--ci on'))
    assert.deepEqual(providers.setUpFor, [])
  })
})

describe('ReleaseService remotes', () => {
  it('lists the remotes a release can go to, and is unconnected without one', async () => {
    const git: FakeGitFactory = new FakeGitFactory()
    git.git.named.set('wplocal', PUSH)
    const releases: ReleaseService = new ReleaseService({ sourceControl: git, files: new MemoryFiles(), connection: Object.create(null) as ConnectionService,
                                                          projects: Object.create(null) as ProjectService })

    assert.deepEqual((await releases.remotes(project())).map((remote) => remote.name), ['origin', 'wplocal'])
    assert.equal(GitRemotes.display(PUSH), 'http://localhost:7471/games/rabbit.git')
    git.git.origin = null
    git.git.named.clear()
    assert.equal(await releases.readiness(project()), 'unconnected')
  })
})
