/**
 * The groups the catalog view shows the softwares in: by platform, status or category, or one list without groups.
 *
 * @module
 */
import type { Software } from '@/domain/model/host/catalog.model'
import type { CatalogGrouping } from '@/domain/model/shared/toolbox-settings.model'

/** One group of softwares: its key (a platform name, a status, a category, or empty for no value) and its softwares. */
export interface CatalogGroup {
  /** The value the softwares share; empty for those without one. */
  readonly key: string
  /** The softwares, by title. */
  readonly softwares: readonly Software[]
}

/** Puts the softwares into groups. */
export class CatalogGroups {
  /**
   * Groups the softwares by a field.
   *
   * @param softwares - The softwares.
   * @param grouping - The field, or `none`.
   * @returns The groups by key, the one without a value last; with `none`, `null`.
   */
  public static of(softwares: readonly Software[], grouping: CatalogGrouping): CatalogGroup[] | null {
    if (grouping === 'none') return null
    const groups: Map<string, Software[]> = new Map<string, Software[]>()
    for (const software of softwares) {
      const key: string = CatalogGroups.key(software, grouping)
      groups.set(key, [...(groups.get(key) ?? []), software])
    }
    return [...groups.entries()]
      .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
      .map(([key, members]) => ({ key, softwares: CatalogGroups.byTitle(members) }))
  }

  /**
   * Sorts softwares by title.
   *
   * @param softwares - The softwares.
   * @returns A sorted copy.
   */
  public static byTitle(softwares: readonly Software[]): Software[] {
    return [...softwares].sort((a: Software, b: Software) => (a.title || a.name).localeCompare(b.title || b.name))
  }

  private static key(software: Software, grouping: Exclude<CatalogGrouping, 'none'>): string {
    if (grouping === 'platform') return software.platform
    return (grouping === 'status' ? software.status : software.category) ?? ''
  }
}
