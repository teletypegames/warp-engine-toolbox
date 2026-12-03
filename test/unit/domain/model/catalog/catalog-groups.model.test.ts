import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import type { Software } from '@/domain/model/host/catalog.model'
import { CatalogGroups } from '@/domain/model/catalog/catalog-groups.model'

const software = (name: string, platform: string, status: string | null, category: string | null): Software =>
  ({ id: 1, name, title: name.toUpperCase(), platform, status, category, author: null, desc: null, license: null })

const ALL: Software[] = [software('zed', 'c64', 'released', null), software('ant', 'tic80', null, 'puzzle'), software('bee', 'c64', 'wip', 'puzzle')]

describe('CatalogGroups', () => {
  it('groups by platform, status or category, the ones without a value last, each by title', () => {
    assert.deepEqual(CatalogGroups.of(ALL, 'platform')?.map((group) => [group.key, group.softwares.map((item) => item.name)]), [['c64', ['bee', 'zed']], ['tic80', ['ant']]])
    assert.deepEqual(CatalogGroups.of(ALL, 'status')?.map((group) => group.key), ['released', 'wip', ''])
    assert.deepEqual(CatalogGroups.of(ALL, 'category')?.map((group) => [group.key, group.softwares.length]), [['puzzle', 2], ['', 1]])
  })

  it('makes no groups for none', () => {
    assert.equal(CatalogGroups.of(ALL, 'none'), null)
    assert.deepEqual(CatalogGroups.byTitle(ALL).map((item) => item.name), ['ant', 'bee', 'zed'])
  })
})
