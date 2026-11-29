import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { CiFields, type CiField, type CiProblem } from '../../../../../src/domain/model/ci/ci-field.model'
import { CiForms, type CiForm, type CiSection } from '../../../../../src/domain/model/ci/ci-form.model'
import type { MarkerOptionDescription } from '../../../../../src/domain/model/host/platform-description.model'
import { C64_OPTIONS, DOS_OPTIONS } from '../../../fixtures'

function keys(problems: readonly CiProblem[]): (string | null)[] {
  return problems.map((problem: CiProblem) => problem.key)
}

function dosFields(): [CiField, CiField] {
  const [disable, programs] = DOS_OPTIONS.map((option: MarkerOptionDescription) => CiFields.of(option))
  assert.ok(disable && programs)
  return [disable, programs]
}

describe('CiFields', () => {
  it('takes the caption, the help and the section from the host, the key when the host sends no label', () => {
    const field: CiField = CiFields.of({ name: 'build', label: 'Toolchain', group: 'build', values: ['acme'], description: 'the assembler' })
    assert.deepEqual([field.caption, field.help, field.group, field.kind], ['Toolchain', 'the assembler', 'build', 'choice'])
    const old: CiField = CiFields.of({ name: 'release', values: ['tag', 'push'], description: 'how' })
    assert.deepEqual([old.caption, old.group], ['release', ''])
  })

  it('makes disable a multi-choice and a key without values a list of names', () => {
    const [disable, programs] = dosFields()
    assert.equal(disable.kind, 'multi')
    assert.equal(programs.kind, 'names')
    assert.equal(programs.pattern, '^[A-Z0-9_]{1,8}$')
    assert.equal(programs.max, 4)
  })

  it('translates the Ruby anchors and drops a pattern JavaScript cannot compile', () => {
    assert.equal(CiFields.pattern('\\A[a-z]+\\z'), '^[a-z]+$')
    assert.equal(CiFields.pattern('\\A(?<x>a\\Z'), null)
  })

  it('reads YAML booleans as on and off where the key takes them', () => {
    const outline: CiField = CiFields.of({ name: 'outline', values: ['on'], description: '' })
    assert.equal(CiFields.read(outline, 'true'), 'on')
    assert.equal(CiFields.read(outline, ' yes '), 'on')
    assert.equal(CiFields.read(outline, 'false'), 'false')
    const toggle: CiField = CiFields.of({ name: 'toggle', values: ['on', 'off'], description: '' })
    assert.equal(CiFields.read(toggle, 'false'), 'off')
  })

  it('checks names by pattern and count, choices by the values', () => {
    const [disable, programs] = dosFields()
    assert.deepEqual(CiFields.problems(programs, 'GAME EDITW'), [])
    assert.deepEqual(CiFields.problems(programs, 'game').map((problem: CiProblem) => problem.message.args), [['programs', 'game']])
    assert.equal(CiFields.problems(programs, 'A B C D E').length, 1)
    assert.equal(CiFields.problems(programs, 'A A').length, 1)
    assert.deepEqual(CiFields.problems(disable, 'docs web'), [])
    assert.equal(CiFields.problems(disable, 'docs stores').length, 1)
    assert.deepEqual(CiFields.problems(disable, ''), [])
  })

  it('puts the host problems on the keys they name', () => {
    const problems: CiProblem[] = CiFields.fromHost(['outline: "true" is not a value it takes', 'Invalid marker'])
    assert.deepEqual(keys(problems), ['outline', null])
    assert.deepEqual(problems[0]?.message, { text: 'outline: "true" is not a value it takes', args: [] })
  })
})

describe('CiForms', () => {
  it('orders the sections build, check, release and keeps the host order inside them', () => {
    const form: CiForm = CiForms.build(C64_OPTIONS, {})
    assert.deepEqual(form.sections.map((section: CiSection) => section.group), ['build', 'check', 'release'])
    assert.deepEqual(form.sections[0]?.fields.map((field: CiField) => field.key), ['build', 'outline'])
    assert.deepEqual(form.sections[2]?.fields.map((field: CiField) => field.key), ['release', 'disable'])
  })

  it('puts every key of an older host into one section', () => {
    const form: CiForm = CiForms.build([{ name: 'release', values: ['tag'], description: '' }, { name: 'app', values: ['gui'], description: '' }], {})
    assert.deepEqual(form.sections.map((section: CiSection) => section.group), [''])
  })

  it('fills the values from the marker and names the keys the platform does not describe', () => {
    const form: CiForm = CiForms.build(C64_OPTIONS, { outline: 'true', build: 'oscar64', foo: 'x' })
    assert.equal(form.values['outline'], 'on')
    assert.equal(form.values['release'], '')
    assert.deepEqual(form.unknown, { foo: 'x' })
    assert.deepEqual(keys(CiForms.problems(form, form.values)), ['foo'])
  })

  it('asks for the documented values, null for a field set back to the default, never an unknown key', () => {
    const form: CiForm = CiForms.build(C64_OPTIONS, { foo: 'x' })
    const changes: Record<string, string | null> = CiForms.changes(form, { outline: 'true', build: '', foo: 'y', disable: 'docs  web' })
    assert.equal(changes['outline'], 'on')
    assert.equal(changes['build'], null)
    assert.equal(changes['disable'], 'docs web')
    assert.equal('foo' in changes, false)
  })
})
