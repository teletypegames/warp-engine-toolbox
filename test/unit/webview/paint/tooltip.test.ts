import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { tip } from '../../../../src/webview/paint/tooltip'

const texts = (table: Readonly<Record<string, string>>): { text(english: string): string } => ({ text: (english: string): string => table[english] ?? english })

describe('tip', () => {
  it('gives the name, the key and on the next line what the control does', () => {
    const shown: string = tip(texts({ 'Pencil': 'Ceruza', 'hint:Pencil': 'Pixelt rajzol.' }), 'Pencil', 'B')
    assert.equal(shown, 'Ceruza (B)\nPixelt rajzol.')
  })

  it('gives only the name when there is no description', () => {
    assert.equal(tip(texts({}), 'Zoom in'), 'Zoom in')
  })
})
