import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { AcmeExpressions } from '../../../../../src/domain/model/paint/acme-expression.model'
import { AcmeSources } from '../../../../../src/domain/model/paint/acme-source.model'
import type { AcmeItem, AcmeSection } from '../../../../../src/domain/model/paint/acme-source.model'

const NONE: ReadonlyMap<string, number> = new Map<string, number>()

function bytes(section: AcmeSection | undefined): number[] {
  return (section?.items ?? []).flatMap((item: AcmeItem) => (item.kind === 'bytes' ? [...item.bytes] : []))
}

describe('AcmeExpressions', () => {
  it('reads hex, binary with pixels, decimal and symbols', () => {
    assert.equal(AcmeExpressions.evaluate('$ff', NONE), 255)
    assert.equal(AcmeExpressions.evaluate('0x1F', NONE), 31)
    assert.equal(AcmeExpressions.evaluate('%10000001', NONE), 129)
    assert.equal(AcmeExpressions.evaluate('%..##..##', NONE), 0x33)
    assert.equal(AcmeExpressions.evaluate('42', NONE), 42)
    assert.equal(AcmeExpressions.evaluate('CHAR0 + 2 * 3', new Map([['CHAR0', 64]])), 70)
    assert.equal(AcmeExpressions.evaluate('(1 + 2) * 3 - 1 << 1', NONE), 16)
    assert.equal(AcmeExpressions.evaluate('$f0 | $0f & $03', NONE), 0xf3)
    assert.equal(AcmeExpressions.evaluate('-1', NONE), -1)
  })

  it('takes the low and high byte below the arithmetic, as ACME does', () => {
    assert.equal(AcmeExpressions.evaluate('<$1234', NONE), 0x34)
    assert.equal(AcmeExpressions.evaluate('>$1234', NONE), 0x12)
    assert.equal(AcmeExpressions.evaluate('>$1234 + 1', NONE), 0x12)
    assert.equal(AcmeExpressions.evaluate('>$1234 - >$1000', NONE), (0x1234 - 0x10) >> 8)
    assert.equal(AcmeExpressions.evaluate('(>$1234) - (>$1000)', NONE), 2)
  })

  it('cannot evaluate an unknown symbol or other syntax', () => {
    assert.equal(AcmeExpressions.evaluate('label_address', NONE), null)
    assert.equal(AcmeExpressions.evaluate('1 +', NONE), null)
    assert.equal(AcmeExpressions.evaluate('"text"', NONE), null)
    assert.equal(AcmeExpressions.evaluate('4 / 0', NONE), null)
  })
})

describe('AcmeSources', () => {
  it('splits the data by labels, with assignments, words, fill, comments and code', () => {
    const sections: AcmeSection[] = AcmeSources.parse([
      '; header', 'BASE = $10', 'NEXT = BASE + 1', '', 'first:', '    !byte $01, %11, 3 ; three', '    !by BASE, NEXT', 'second !word $1234, 5',
      '    !fill 3, $aa', '    lda #0', '.local', '    !8 <$abcd, >$abcd'
    ].join('\n'))
    assert.deepEqual(sections.map((section: AcmeSection) => section.label), [null, 'first', 'second', '.local'])
    assert.deepEqual(bytes(sections[1]), [1, 3, 3, 0x10, 0x11])
    assert.deepEqual(bytes(sections[2]), [0x34, 0x12, 5, 0, 0xaa, 0xaa, 0xaa])
    assert.deepEqual(sections[2]?.code, [10])
    assert.equal(sections[1]?.line, 5)
    assert.deepEqual(bytes(sections[3]), [0xcd, 0xab])
    assert.deepEqual(AcmeSources.parse('x:\n  !byte ";", 2\n')[1]?.items.map((item: AcmeItem) => item.kind), ['error'])
  })

  it('notes a !bin include with its size and skip', () => {
    const [, section] = AcmeSources.parse('pic:\n  !bin "koala.kla", 8000, 2\n  !binary "rest.bin"\n')
    assert.deepEqual(section?.items, [{ kind: 'bin', line: 2, path: 'koala.kla', size: 8000, skip: 2 }, { kind: 'bin', line: 3, path: 'rest.bin', size: null, skip: 0 }])
  })

  it('keeps a value it cannot evaluate, or one out of range, as an error with its line', () => {
    const errors = (text: string): unknown[] => AcmeSources.parse(text).flatMap((section: AcmeSection) => section.items.flatMap((item: AcmeItem) => (item.kind === 'error' ? [item.detail] : [])))
    assert.deepEqual(errors('a:\n  !byte 1\n  !byte table_lo\n'), [{ text: 'Line {0}: the import cannot evaluate "{1}".', args: [3, 'table_lo'] }])
    assert.deepEqual(errors('a:\n  !byte 256\n'), [{ text: 'Line {0}: {1} does not fit in a byte.', args: [2, 256] }])
    assert.deepEqual(errors('a:\n  !word 70000\n'), [{ text: 'Line {0}: {1} does not fit in a word.', args: [2, 70000] }])
  })

  it('takes a mnemonic at the start of a line for code, not a label', () => {
    const sections: AcmeSection[] = AcmeSources.parse('rts\nloop: lda #1\n')
    assert.deepEqual(sections.map((section: AcmeSection) => [section.label, section.code]), [[null, [1]], ['loop', [2]]])
  })
})
