import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { ValidateCli } from '../../../../src/cli/paint/validate.cli'
import { msg } from '../../../../src/domain/model/shared/message.model'

describe('ValidateCli.report', () => {
  it('prints <file>: <pointer>: <message> lines and fails only on an error', () => {
    const out: string[] = []
    const code: number = ValidateCli.report([
      { file: 'we.metadata.json', problems: [], skipped: msg('The metadata schema is not checked: the project\'s platform is not known.') },
      { file: 'we.paint.json', problems: [{ pointer: '/exports/a~1b.aseprite/count', message: msg('{0} is below the minimum {1}.', -1, 0), severity: 'error' }], skipped: null },
      { file: 'we.sound.json', problems: [{ pointer: '', message: msg('Unknown WarpEngine file {0}; the known ones are {1}.', 'we.sound.json', 'we.metadata.json, we.paint.json'), severity: 'warning' }], skipped: null }
    ], (line: string) => { out.push(line) })
    assert.equal(code, 1)
    assert.deepEqual(out, [
      'we.metadata.json: skipped: The metadata schema is not checked: the project\'s platform is not known.',
      'we.paint.json: /exports/a~1b.aseprite/count: -1 is below the minimum 0.',
      'we.sound.json: /: warning: Unknown WarpEngine file we.sound.json; the known ones are we.metadata.json, we.paint.json.',
      '3 file(s) checked: 1 error(s), 1 warning(s).'
    ])
    assert.equal(ValidateCli.report([{ file: 'we.paint.json', problems: [], skipped: null }], () => undefined), 0)
  })
})
