import { strict as assert } from 'node:assert'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, it } from 'node:test'
import type { PublishRepository } from '@/domain/repository/host/publish.repository'
import { WarpEngineHttpGateway } from '@/infrastructure/http/host/warp-engine.http-gateway'

describe('HttpPublishRepository', () => {
  it('sends the key, the file and the release to the build endpoints', async () => {
    const seen: string[] = []
    const server: Server = createServer((request: IncomingMessage, response: ServerResponse) => {
      const chunks: Buffer[] = []
      request.on('data', (chunk: Buffer) => { chunks.push(chunk) })
      request.on('end', () => {
        const file: string = /filename="([^"]+)"/.exec(Buffer.concat(chunks).toString('latin1'))?.[1] ?? '-'
        seen.push(`${request.method ?? ''} ${request.url ?? ''} ${String(request.headers['x-update-secret'])} ${file}`)
        response.end('{}')
      })
    })
    await new Promise<void>((resolve: () => void) => { server.listen(0, '127.0.0.1', resolve) })
    try {
      const host = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`
      const publisher: PublishRepository = new WarpEngineHttpGateway().publisher(host, 'secret')
      await publisher.upload({ name: 'duel', version: '1.0' }, { name: 'duel-1.0.prg', bytes: new Uint8Array([1, 8]) })
      await publisher.publish({ name: 'duel', version: '1.0' }, 'c64')
    } finally {
      server.close()
    }
    assert.deepEqual(seen, ['POST /build/upload?name=duel&version=1.0 secret duel-1.0.prg', 'POST /build/publish?name=duel&platform=c64&version=1.0 secret -'])
  })
})
