/**
 * What the Dashboard's Paint tab shows of a project's graphics: every `.aseprite` source with its export settings,
 * the files its export writes and whether they are what Paint would write now, and the `we.paint.json` entries whose
 * source is gone.
 *
 * @module
 */
import type { Message } from '@/domain/model/shared/message.model'
import type { PaintExportEntry } from '@/domain/model/paint/format/paint-export-entry.model'

/** The state of one file an export writes: `ok` as Paint writes it, `changed` when Paint would write it differently, `missing` when it is not there. */
export type PaintOutputState = 'ok' | 'changed' | 'missing'

/** One file a source's export writes. */
export interface PaintOutput {
  /** The path relative to the project folder, with `/` separators. */
  readonly path: string
  /** Whether it is what Paint writes. */
  readonly state: PaintOutputState
  /** When it last changed, as ISO 8601, or `null` when it is not there. */
  readonly modifiedAt: string | null
}

/**
 * A source's state: `ok` when every file of its export is what Paint writes, `stale` when one differs or its stored
 * answers would change, `missing` when a file of its export is not there, `unset` when the export still needs an
 * answer (it was never exported), `conflict` when the export stops at a changed target, `error` when the source
 * cannot be read or does not fit its format.
 */
export type PaintSourceState = 'ok' | 'stale' | 'missing' | 'unset' | 'conflict' | 'error'

/** Where a source's export settings are kept: in `we.paint.json`, still in the sprite (`warpengine.export.*`), or nowhere. */
export type PaintSettingsPlace = 'project' | 'sprite' | 'none'

/** One `.aseprite` source of the project. */
export interface PaintSource {
  /** The path relative to the project folder, with `/` separators (its key in `we.paint.json`). */
  readonly path: string
  /** When it last changed, as ISO 8601, or `null` when that cannot be read. */
  readonly modifiedAt: string | null
  /** The preset it was made from (`warpengine.preset`), or `null`. */
  readonly preset: string | null
  /** Where its export settings are kept. */
  readonly settings: PaintSettingsPlace
  /** The export settings: `we.paint.json` over the sprite's own `warpengine.export.*` properties. */
  readonly entry: PaintExportEntry
  /** The state. */
  readonly state: PaintSourceState
  /** Why it is not `ok`, or `null`. */
  readonly detail: Message | null
  /** The files its export writes, by path; a TIC-80 export lists its cart. */
  readonly outputs: readonly PaintOutput[]
}

/** The Paint state of a project. */
export interface PaintIntegrity {
  /** Every source, by path. */
  readonly sources: readonly PaintSource[]
  /** The `we.paint.json` entries whose source is not there, by key. */
  readonly orphans: readonly string[]
  /** When `we.paint.json` last changed, as ISO 8601, or `null` when the project has none. */
  readonly settingsModifiedAt: string | null
}

/** The counts of the Paint tab's summary. */
export interface PaintCounts {
  /** All sources. */
  readonly sources: number
  /** Sources whose export is what Paint writes. */
  readonly ok: number
  /** Sources that need an export again (`stale` or `missing`). */
  readonly outdated: number
  /** Sources never exported (`unset`). */
  readonly unset: number
  /** Sources that stop at a conflict or cannot be read. */
  readonly failed: number
  /** Generated files. */
  readonly outputs: number
}

/** The rules of {@link PaintIntegrity}. */
export class PaintIntegrities {
  /**
   * Counts the sources by state and the generated files.
   *
   * @param integrity - The project's Paint state.
   * @returns The counts.
   */
  public static counts(integrity: PaintIntegrity): PaintCounts {
    const count = (...states: PaintSourceState[]): number => integrity.sources.filter((source: PaintSource) => states.includes(source.state)).length
    return {
      sources: integrity.sources.length, ok: count('ok'), outdated: count('stale', 'missing'), unset: count('unset'), failed: count('conflict', 'error'),
      outputs: integrity.sources.reduce((sum: number, source: PaintSource) => sum + source.outputs.length, 0)
    }
  }

  /**
   * Tells whether everything is what Paint writes: every source exported and up to date, and no orphan entry.
   *
   * @param integrity - The project's Paint state.
   * @returns `true` when the project would pass `warpengine-paint check`.
   */
  public static clean(integrity: PaintIntegrity): boolean {
    return integrity.orphans.length === 0 && integrity.sources.every((source: PaintSource) => source.state === 'ok')
  }

  /**
   * The newest of a list of ISO 8601 times.
   *
   * @param times - The times; `null`s are skipped.
   * @returns The newest, or `null` when there is none.
   */
  public static latest(times: readonly (string | null)[]): string | null {
    return times.reduce<string | null>((newest: string | null, time: string | null) => (time !== null && (newest === null || time > newest) ? time : newest), null)
  }
}
