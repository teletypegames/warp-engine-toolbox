/**
 * The character codes of a band of a C64 screen set: the pinned characters first, then — with stable codes — the
 * codes the current export gives the characters still used, then the other characters in ascending order on the
 * lowest free codes.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import type { ScreenBand, ScreenChar } from '@/domain/model/paint/platform/commodore/c64-screen-set.model'

/** What a band's codes are given from. */
export interface CodeJob {
  /** The band. */
  readonly band: ScreenBand
  /** Its place among the bands (for messages). */
  readonly at: number
  /** Its distinct characters by key, in ascending order. */
  readonly chars: ReadonlyMap<string, ScreenChar>
  /** The pinned characters: key → code. */
  readonly pinned: readonly (readonly [string, number])[]
  /** The codes of the current export: key → code (empty for none). */
  readonly previous: ReadonlyMap<string, number>
}

/** A band's codes. */
export interface BandCodes {
  /** The code of every key. */
  readonly codes: ReadonlyMap<string, number>
  /** The character of every code from the band's first on (`null` for a free code). */
  readonly slots: readonly (ScreenChar | null)[]
}

/** The codes given so far, both ways. */
interface Assignment {
  readonly codes: Map<string, number>
  readonly used: Map<number, string>
}

/** Gives a band's characters their codes. */
export class ScreenCodes {
  /**
   * Gives every character of a band a code.
   *
   * @param job - The band, its characters, the pinned ones and the current export's codes.
   * @returns The codes and the characters by code.
   * @throws {@link domain/model/shared/message.model!DomainError} When two characters are pinned to one code (or one to two), a pinned code is outside the band, or the band needs more codes than it may have.
   */
  public static assign(job: CodeJob): BandCodes {
    const state: Assignment = { codes: new Map<string, number>(), used: new Map<number, string>() }
    for (const [key, code] of job.pinned) ScreenCodes.pin(job, state, key, code)
    for (const [key, code] of job.previous) ScreenCodes.keep(job, state, key, code)
    ScreenCodes.fill(job, state)
    return ScreenCodes.slots(job, state.codes, state.used)
  }

  private static pin(job: CodeJob, state: Assignment, key: string, code: number): void {
    const clash: boolean = (state.used.get(code) ?? key) !== key || (state.codes.get(key) ?? code) !== code
    if (!ScreenCodes.inside(job.band, code) || clash) throw new DomainError(msg('Band {0}: the pinned code {1} is outside the band or taken twice.', job.at, code))
    ScreenCodes.take(state, key, code)
  }

  private static keep(job: CodeJob, state: Assignment, key: string, code: number): void {
    if (job.chars.has(key) && !state.codes.has(key) && !state.used.has(code) && ScreenCodes.inside(job.band, code)) ScreenCodes.take(state, key, code)
  }

  private static fill(job: CodeJob, state: Assignment): void {
    let free: number = job.band.first
    for (const key of job.chars.keys()) {
      if (state.codes.has(key)) continue
      while (state.used.has(free)) free++
      ScreenCodes.take(state, key, free)
    }
  }

  private static take(state: Assignment, key: string, code: number): void {
    state.codes.set(key, code)
    state.used.set(code, key)
  }

  private static inside(band: ScreenBand, code: number): boolean {
    return code >= band.first && code < band.first + band.limit
  }

  private static slots(job: CodeJob, codes: Map<string, number>, used: Map<number, string>): BandCodes {
    const top: number = Math.max(job.band.first - 1, ...used.keys())
    if (top - job.band.first + 1 > job.band.limit) throw new DomainError(msg('Band {0} has {1} distinct characters; it may have {2}.', job.at, top - job.band.first + 1, job.band.limit))
    const slots: (ScreenChar | null)[] = Array.from({ length: top - job.band.first + 1 }, (_u: unknown, at: number) => job.chars.get(used.get(job.band.first + at) ?? '') ?? null)
    return { codes, slots }
  }
}
