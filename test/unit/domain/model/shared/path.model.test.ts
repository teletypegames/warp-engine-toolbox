import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { FilePath } from '../../../../../src/domain/model/shared/path.model'

describe('FilePath.isInside', () => {
  it('tells a path below a folder from one beside it', () => {
    assert.ok(FilePath.isInside('/game', '/game/gfx/a.bin'))
    assert.ok(FilePath.isInside('/game/', '/game/a.bin'))
    assert.ok(FilePath.isInside('C:\\game', 'C:\\game\\a.bin'))
    assert.ok(!FilePath.isInside('/game', '/game2/a.bin'))
    assert.ok(!FilePath.isInside('/game', '/game'))
    assert.ok(!FilePath.isInside('/game', '/other/a.bin'))
  })
})
