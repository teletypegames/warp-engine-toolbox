import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { HttpBuildRepository } from '../../../../../src/infrastructure/http/host/build.http-repository'
import type { WarpEngineHttpClient } from '../../../../../src/infrastructure/http/shared/warp-engine.http-client'

describe('play preview URL', () => {
  const repository: HttpBuildRepository = new HttpBuildRepository({ baseUrl: 'https://games.example.org' } as unknown as WarpEngineHttpClient)

  it('sends the category, so a tool starts with the keyboard', () => {
    const url: URL = new URL(repository.playPreviewUrl({ platform: 'c64', title: 'Gate', params: null, start: null, binding: null, category: 'tool' }))
    assert.equal(url.pathname, '/play-preview/c64')
    assert.equal(url.searchParams.get('payload'), 'message')
    assert.equal(url.searchParams.get('category'), 'tool')
  })

  it('leaves the category out when the project has none', () => {
    const url: URL = new URL(repository.playPreviewUrl({ platform: 'c64', title: '', params: null, start: null, binding: 'vice', category: null }))
    assert.equal(url.pathname, '/play-preview/c64/vice')
    assert.equal(url.searchParams.has('category'), false)
  })
})

describe('marker check', () => {
  function repository(status: number, text: string, paths: string[]): HttpBuildRepository {
    const client = { baseUrl: 'https://games.example.org', answer: async (path: string): Promise<{ status: number, text: string }> => { paths.push(path); return Promise.resolve({ status, text }) } }
    return new HttpBuildRepository(client as unknown as WarpEngineHttpClient)
  }

  it('sends the options as options[key] and takes a 200 as no problems', async () => {
    const paths: string[] = []
    assert.deepEqual(await repository(200, 'steps: []', paths).markerProblems({ platform: 'dos', name: 'gmenu', options: { programs: 'GAME EDITW' } }), [])
    const url: URL = new URL(`https://x${paths[0] ?? ''}`)
    assert.equal(url.pathname, '/build/config')
    assert.equal(url.searchParams.get('platform'), 'dos')
    assert.equal(url.searchParams.get('name'), 'gmenu')
    assert.equal(url.searchParams.get('options[programs]'), 'GAME EDITW')
  })

  it('reads the problems of a 422, or its error when it lists none', async () => {
    const body: string = JSON.stringify({ error: 'Invalid marker: foo', problems: ['foo: dos has no such option'] })
    assert.deepEqual(await repository(422, body, []).markerProblems({ platform: 'dos', name: null, options: { foo: 'x' } }), ['foo: dos has no such option'])
    assert.deepEqual(await repository(422, JSON.stringify({ error: 'Invalid marker' }), []).markerProblems({ platform: 'dos', name: null, options: {} }), ['Invalid marker'])
  })
})
