/**
 * The Dashboard's Files tab: the files a project should hold, by group (common, CI marker, platform), with what is
 * there, what is missing and what is not needed (grey), and the host's problems with the CI marker.
 *
 * @packageDocumentation
 */

import { FileChecks, type FileCheckRow, type FileReport, type FileStatus } from '@/domain/model/files/file-check.model'
import type { FileGroup, FileNeed } from '@/domain/model/files/file-rule.model'
import type { HealthStatus } from '@/domain/model/app/health.model'
import { WebviewHtml } from '@/extension/view/shared/webview.html'
import type { DashboardText } from '@/extension/view/app/dashboard.renderer'

const esc = (text: string): string => WebviewHtml.escape(text)

/** Renders the Files tab's cards; every path and text from the project or the host is escaped. */
export class DashboardFilesRenderer {
  /**
   * Creates the renderer.
   *
   * @param text - The texts in the display language.
   */
  public constructor(private readonly text: DashboardText) {}

  /**
   * The worst state of the project's files, for the tab's dot.
   *
   * @param report - The project's Files report.
   * @returns The worst state; a file not needed counts as `ok`.
   */
  public static status(report: FileReport): HealthStatus {
    const worst: FileStatus = FileChecks.worst(report)
    return worst === 'absent' ? 'ok' : worst
  }

  /**
   * Renders the cards: one per group, the CI marker's with the host's problems.
   *
   * @param report - The project's Files report.
   * @returns The cards' HTML.
   */
  public render(report: FileReport): string {
    return FileChecks.GROUPS.map((group: FileGroup) => this.group(report, group)).join('')
  }

  private group(report: FileReport, group: FileGroup): string {
    const { t } = this.text
    const titles: Record<FileGroup, string> = { common: t('Common'), ci: t('CI'), platform: t('Platform') }
    const rows: FileCheckRow[] = FileChecks.shown(report, group)
    const marker: string = group === 'ci' ? this.marker(report) : ''
    if (rows.length === 0 && marker === '') return this.card(esc(titles[group]), `<p class="muted">${esc(t('The platform names no files of its own.'))}</p>`)
    const head = `<thead><tr><th>${esc(t('File'))}</th><th>${esc(t('State'))}</th><th>${esc(t('Need'))}</th><th>${esc(t('What it is for'))}</th><th>${esc(t('Changed'))}</th></tr></thead>`
    const table: string = rows.length > 0 ? `<table class="files">${head}${rows.map((row: FileCheckRow) => this.row(row)).join('')}</table>` : ''
    return this.card(`${esc(titles[group])} <span class="count">${String(rows.length)}</span>`, `${table}${marker}`)
  }

  private row(row: FileCheckRow): string {
    const detail: string = row.detail ? `<div class="muted small">${esc(this.text.message(row.detail))}</div>` : ''
    const found: string = row.found.length > 0 && (row.found.length > 1 || row.found[0] !== row.rule.path) ? `<div class="muted small">${row.found.map((path: string) => `<code>${esc(path)}</code>`).join(' ')}</div>` : ''
    return `<tr${row.status === 'absent' ? ' class="absent"' : ''}><td><code>${esc(row.rule.path)}</code>${found}</td><td>${DashboardFilesRenderer.pill(row.status, this.stateLabel(row))}${detail}</td>
<td>${esc(this.needLabel(row.rule.need))}</td><td>${esc(this.text.message(row.rule.why))}</td><td>${this.when(row.modifiedAt)}</td></tr>`
  }

  private marker(report: FileReport): string {
    const { t } = this.text
    if (report.marker.skipped) return `<p class="muted">${esc(this.text.message(report.marker.skipped))}</p>`
    if (report.marker.problems.length === 0) return `<p class="muted">${DashboardFilesRenderer.dot('ok')}${esc(t('The host builds the CI marker as it is.'))}</p>`
    const items: string = report.marker.problems.map((problem: string) => `<li>${esc(problem)}</li>`).join('')
    return `<p>${DashboardFilesRenderer.dot('error')}${esc(t('The host refuses the CI marker:'))}</p><ul>${items}</ul>`
  }

  private stateLabel(row: FileCheckRow): string {
    const { t } = this.text
    if (row.status === 'absent') return row.applies ? t('Not there') : t('Not needed')
    if (row.found.length === 0) return t('Missing')
    const labels: Record<Exclude<FileStatus, 'absent'>, string> = { ok: t('OK'), info: t('Info'), warning: t('Warning'), error: t('Error') }
    return labels[row.status]
  }

  private needLabel(need: FileNeed): string {
    const { t } = this.text
    const labels: Record<FileNeed, string> = { required: t('required'), recommended: t('recommended'), optional: t('optional'), paired: t('in a pair'), obsolete: t('obsolete') }
    return labels[need]
  }

  private card(title: string, body: string): string {
    return `<section class="card wide"><h2>${title}</h2>${body}</section>`
  }

  private when(value: string | null): string {
    if (!value) return ''
    return `<span title="${esc(this.text.time(value))}">${esc(this.text.ago(value))}</span>`
  }

  private static pill(status: FileStatus, label: string): string {
    return `<span class="pill ${status}">${esc(label)}</span>`
  }

  private static dot(status: FileStatus): string {
    return `<span class="dot ${status}"></span>`
  }
}
