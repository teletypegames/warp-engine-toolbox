import { strict as assert } from 'node:assert'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, describe, it } from 'node:test'
import { LocalEngine, type WellKnown } from '@/domain/model/host/local-engine.model'
import { HttpDiscoveryRepository } from '@/infrastructure/http/host/discovery.http-repository'

const API_8: Record<string, unknown> = {
  engine: 'warp-engine', version: '9.11.2', api: 8, name: 'Teletype Games', profile: 'server', signIn: ['device'],
  adminApi: '/api/admin/v2', admin: true, sync: { inbound: false, target: null }
}

const API_9: Record<string, unknown> = {
  ...API_8, version: '10.0.0', api: 9,
  feeds: [{ key: 'wecp', type: 'wecp', audience: 'public', capabilities: ['dynamic'], version: 9, platforms: [] }]
}

describe('well-known discovery across WECP api 8 and 9', () => {
  const bodies: Record<string, unknown> = { '/v8': API_8, '/v9': API_9, '/other': { engine: 'something', version: '1', profile: 'server' } }
  let server: Server
  let base: string

  before(async () => {
    server = createServer((request, response) => {
      const prefix: string = (request.url ?? '').replace('/.well-known/warp-engine', '')
      const body: unknown = bodies[prefix]
      response.writeHead(body === undefined ? 404 : 200, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify(body ?? {}))
    })
    await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve) })
    base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`
  })

  after(() => { server.close() })

  it('accepts an api 8 engine', async () => {
    const found: WellKnown | null = await new HttpDiscoveryRepository().probe(`${base}/v8`)
    assert.equal(found?.api, 8)
    assert.equal(new LocalEngine(`${base}/v8`, found).host.name, 'Local (9.11.2)')
  })

  it('accepts an api 9 engine and ignores the fields it does not read', async () => {
    const found: WellKnown | null = await new HttpDiscoveryRepository().probe(`${base}/v9/`)
    assert.equal(found?.api, 9)
    assert.equal(found.version, '10.0.0')
  })

  it('refuses what is no WarpEngine and a missing document', async () => {
    assert.equal(await new HttpDiscoveryRepository().probe(`${base}/other`), null)
    assert.equal(await new HttpDiscoveryRepository().probe(`${base}/none`), null)
  })

  it('takes both documents as well-known ones', () => {
    assert.equal(LocalEngine.isWellKnown(API_8), true)
    assert.equal(LocalEngine.isWellKnown(API_9), true)
  })
})
