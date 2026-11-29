import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { MarkerText } from '../../../../../src/domain/model/ci/marker-text.model'

const MARKER = [
  '# One-line marker: the WarpEngine host serves the full pipeline.',
  'platform: c64',
  'build: acme  # the assembler',
  'outline: true',
  'foo: kept',
  '',
  ''
].join('\n')

describe('MarkerText', () => {
  it('changes a value in its line and keeps comments, order and unknown keys', () => {
    const text: string = MarkerText.write(MARKER, { build: 'oscar64', outline: 'on' })
    assert.equal(text, '# One-line marker: the WarpEngine host serves the full pipeline.\nplatform: c64\nbuild: oscar64  # the assembler\noutline: on\nfoo: kept\n')
  })

  it('removes a key set back to the default and adds a new one at the end', () => {
    const text: string = MarkerText.write(MARKER, { build: null, media: 'd64', release: null })
    assert.equal(text, '# One-line marker: the WarpEngine host serves the full pipeline.\nplatform: c64\noutline: true\nfoo: kept\nmedia: d64\n')
  })

  it('leaves a line with the same value as it is written, quotes and all', () => {
    assert.equal(MarkerText.write('platform: dos\nprograms: "GAME EDITW"\n', { programs: 'GAME EDITW' }), 'platform: dos\nprograms: "GAME EDITW"\n')
  })

  it('keeps Windows line endings and skips indented and commented lines', () => {
    const text: string = MarkerText.write('platform: c64\r\n# build: acme\r\nsteps:\r\n  build: x\r\n', { build: 'cc65' })
    assert.equal(text, 'platform: c64\r\n# build: acme\r\nsteps:\r\n  build: x\r\nbuild: cc65\r\n')
  })
})
