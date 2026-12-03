/**
 * The CI settings form: the keys of the CI marker in sections, their values, and the keys the host does not know.
 *
 * @module
 */
import type { MarkerOptionDescription } from '@/domain/model/host/platform-description.model'
import { msg } from '@/domain/model/shared/message.model'
import { CiFields, type CiField, type CiProblem } from '@/domain/model/ci/ci-field.model'

/** The sections in the order the form shows them; a group the host adds later comes after them. */
const GROUP_ORDER: readonly string[] = ['build', 'check', 'release']

/** A section of the form: the fields of one group. */
export interface CiSection {
  /** The group, such as `build`; `''` for the keys of a host that does not group them. */
  readonly group: string
  /** The fields, in the host's order. */
  readonly fields: readonly CiField[]
}

/** The form of a marker: its sections, the values of their fields, and the marker keys the platform does not describe. */
export interface CiForm {
  /** The sections: `build`, `check` and `release` first, then any other group. */
  readonly sections: readonly CiSection[]
  /** The form's value of every field by key; `''` for not set (the default). */
  readonly values: Readonly<Record<string, string>>
  /** The marker keys besides `platform` and `name` the platform does not describe, with their values. */
  readonly unknown: Readonly<Record<string, string>>
}

/** The rules of the CI settings form: building it from the host's description and a marker, checking it, and what to write. */
export class CiForms {
  /**
   * Builds the form of a marker.
   *
   * @param options - The marker keys as the host describes them.
   * @param marker - The marker's keys besides `platform` and `name`, with the values it holds.
   * @returns The form.
   */
  public static build(options: readonly MarkerOptionDescription[], marker: Readonly<Record<string, string>>): CiForm {
    const fields: CiField[] = options.map((option: MarkerOptionDescription) => CiFields.of(option))
    const known: ReadonlySet<string> = new Set(fields.map((field: CiField) => field.key))
    return {
      sections: CiForms.sections(fields),
      values: Object.fromEntries(fields.map((field: CiField) => [field.key, CiFields.read(field, marker[field.key] ?? '')])),
      unknown: Object.fromEntries(Object.entries(marker).filter(([key]: [string, string]) => !known.has(key)))
    }
  }

  /**
   * Checks the form's values, and names every marker key the platform does not describe.
   *
   * @param form - The form.
   * @param values - The values to check by key; a missing key is not set.
   * @returns The problems of the fields first, then one per unknown key.
   */
  public static problems(form: CiForm, values: Readonly<Record<string, string>>): CiProblem[] {
    return [...CiForms.fieldProblems(form, values), ...CiForms.unknownProblems(form)]
  }

  /**
   * Checks only the form's values.
   *
   * @param form - The form.
   * @param values - The values to check by key; a missing key is not set.
   * @returns The problems of the fields.
   */
  public static fieldProblems(form: CiForm, values: Readonly<Record<string, string>>): CiProblem[] {
    return CiForms.fields(form).flatMap((field: CiField) => CiFields.problems(field, CiForms.value(field, values)))
  }

  /**
   * The marker lines the form's values ask for: every field by key, `null` for one set back to the default. Keys the
   * platform does not describe are left out, so they are never written.
   *
   * @param form - The form.
   * @param values - The values by key; a missing key is not set.
   * @returns The changes for {@link domain/model/ci/marker-text.model!MarkerText.write}.
   */
  public static changes(form: CiForm, values: Readonly<Record<string, string>>): Record<string, string | null> {
    return Object.fromEntries(CiForms.fields(form).map((field: CiField) => [field.key, CiForms.value(field, values) || null]))
  }

  private static fields(form: CiForm): CiField[] {
    return form.sections.flatMap((section: CiSection) => [...section.fields])
  }

  private static value(field: CiField, values: Readonly<Record<string, string>>): string {
    const raw: unknown = values[field.key]
    return typeof raw === 'string' ? CiFields.read(field, raw) : ''
  }

  private static unknownProblems(form: CiForm): CiProblem[] {
    return Object.keys(form.unknown).map((key: string) => ({ key, message: msg('{0}: the platform has no such option', key) }))
  }

  private static sections(fields: readonly CiField[]): CiSection[] {
    const groups: string[] = [...new Set(fields.map((field: CiField) => field.group))]
    groups.sort((a: string, b: string) => CiForms.rank(a) - CiForms.rank(b))
    return groups.map((group: string) => ({ group, fields: fields.filter((field: CiField) => field.group === group) }))
  }

  private static rank(group: string): number {
    const index: number = GROUP_ORDER.indexOf(group)
    return index < 0 ? GROUP_ORDER.length : index
  }
}
