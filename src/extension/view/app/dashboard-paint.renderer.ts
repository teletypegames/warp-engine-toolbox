/**
 * The Dashboard's Paint tab: the project's `.aseprite` sources, their export settings, the files Paint generates
 * from them and whether those are what Paint writes now.
 *
 * @packageDocumentation
 */

import { PaintIntegrities, type PaintCounts, type PaintIntegrity, type PaintOutput, type PaintOutputState, type PaintSource, type PaintSourceState } from '@/domain/model/paint/export/paint-integrity.model'
import type { HealthStatus } from '@/domain/model/app/health.model'
import { WebviewHtml } from '@/extension/view/shared/webview.html'
import type { DashboardText } from '@/extension/view/app/dashboard.renderer'

const esc = (text: string): string => WebviewHtml.escape(text)

const SOURCE_STATUS: Record<PaintSourceState, HealthStatus> = { ok: 'ok', stale: 'warning', missing: 'warning', unset: 'info', conflict: 'error', error: 'error' }
const OUTPUT_STATUS: Record<PaintOutputState, HealthStatus> = { ok: 'ok', changed: 'warning', missing: 'error' }

/** Renders the Paint tab's cards; every path and setting from the project is escaped. */
export class DashboardPaintRenderer {
  /**
   * Creates the renderer.
   *
   * @param text - The texts in the display language.
   */
  public constructor(private readonly text: DashboardText) {}

  /**
   * The worst state of the project's Paint, for the tab's dot.
   *
   * @param integrity - The project's Paint state.
   * @returns `ok` when everything is what Paint writes, else the worst state of a source, `warning` for an orphan entry.
   */
  public static status(integrity: PaintIntegrity): HealthStatus {
    const order: HealthStatus[] = ['ok', 'info', 'warning', 'error']
    const states: HealthStatus[] = [...integrity.sources.map((source: PaintSource) => SOURCE_STATUS[source.state]), ...(integrity.orphans.length > 0 ? ['warning' as const] : [])]
    return states.reduce((worst: HealthStatus, state: HealthStatus) => (order.indexOf(state) > order.indexOf(worst) ? state : worst), 'ok')
  }

  /**
   * Renders the cards: the summary with the counts and the latest times, the sources with their settings and
   * generated files, and the `we.paint.json` entries without a source.
   *
   * @param integrity - The project's Paint state.
   * @returns The cards' HTML.
   */
  public render(integrity: PaintIntegrity): string {
    return [this.summary(integrity), this.sources(integrity), this.orphans(integrity.orphans)].join('')
  }

  private summary(integrity: PaintIntegrity): string {
    const { t } = this.text
    const counts: PaintCounts = PaintIntegrities.counts(integrity)
    const clean: boolean = PaintIntegrities.clean(integrity)
    const facts: [string, string][] = [
      [t('Sources'), String(counts.sources)], [t('Up to date'), String(counts.ok)], [t('Export again'), String(counts.outdated)], [t('Not set up'), String(counts.unset)],
      [t('Failed'), String(counts.failed)], [t('Generated files'), String(counts.outputs)]
    ]
    const times: [string, string | null][] = [
      [t('Last source change'), PaintIntegrities.latest(integrity.sources.map((source: PaintSource) => source.modifiedAt))],
      [t('Last export'), PaintIntegrities.latest(integrity.sources.flatMap((source: PaintSource) => source.outputs.map((output: PaintOutput) => output.modifiedAt)))],
      [t('we.paint.json changed'), integrity.settingsModifiedAt]
    ]
    const chips: string = [...facts.map(([label, value]) => DashboardPaintRenderer.chip(label, esc(value))), ...times.map(([label, value]) => DashboardPaintRenderer.chip(label, value ? this.when(value) : '—'))].join('')
    const verdict: string = clean ? t('Every export is what Paint writes from its source.') : t('Some exports are not what Paint writes: export again from the .aseprite sources and commit the result.')
    return this.card(`${DashboardPaintRenderer.dot(DashboardPaintRenderer.status(integrity))}${esc(t('Paint integrity'))}`, `<p class="muted">${esc(verdict)}</p><p class="chips">${chips}</p>`)
  }

  private sources(integrity: PaintIntegrity): string {
    const { t } = this.text
    const title = `${esc(t('Sources'))} <span class="count">${String(integrity.sources.length)}</span>`
    if (integrity.sources.length === 0) return this.card(title, `<p class="muted">${esc(t('No .aseprite source in this project yet.'))}</p>`)
    const head = `<thead><tr><th>${esc(t('Source'))}</th><th>${esc(t('State'))}</th><th>${esc(t('Preset'))}</th><th>${esc(t('Export settings'))}</th><th>${esc(t('Generated files'))}</th><th>${esc(t('Changed'))}</th></tr></thead>`
    return this.card(title, `<table class="paint">${head}${integrity.sources.map((source: PaintSource) => this.source(source)).join('')}</table>`)
  }

  private source(source: PaintSource): string {
    const detail: string = source.detail ? `<div class="muted small">${esc(this.text.message(source.detail))}</div>` : ''
    return `<tr><td><code>${esc(source.path)}</code></td><td>${DashboardPaintRenderer.pill(SOURCE_STATUS[source.state], this.stateLabel(source.state))}${detail}</td>
<td>${source.preset ? `<code>${esc(source.preset)}</code>` : '—'}</td><td>${this.settings(source)}</td><td>${this.outputs(source.outputs)}</td><td>${this.when(source.modifiedAt)}</td></tr>`
  }

  private stateLabel(state: PaintSourceState): string {
    const { t } = this.text
    const labels: Record<PaintSourceState, string> = { ok: t('Up to date'), stale: t('Export again'), missing: t('Export missing'), unset: t('Not set up'), conflict: t('Conflict'), error: t('Error') }
    return labels[state]
  }

  private settings(source: PaintSource): string {
    const { t } = this.text
    const places: Record<PaintSource['settings'], string> = { project: 'we.paint.json', sprite: t('in the sprite'), none: t('not set') }
    const place = `<span class="chip small">${esc(places[source.settings])}</span>`
    const values: string = Object.entries(source.entry).map(([key, value]) => `<div><span class="muted">${esc(key)}</span> <code>${esc(String(value))}</code></div>`).join('')
    return `${place}${values}`
  }

  private outputs(outputs: readonly PaintOutput[]): string {
    if (outputs.length === 0) return '—'
    const { t } = this.text
    const labels: Record<PaintOutputState, string> = { ok: t('as Paint writes it'), changed: t('differs from the source'), missing: t('missing') }
    return outputs.map((output: PaintOutput) => `<div title="${esc(labels[output.state])}">${DashboardPaintRenderer.dot(OUTPUT_STATUS[output.state])}<code>${esc(output.path)}</code>${output.modifiedAt ? ` <span class="muted">${this.when(output.modifiedAt)}</span>` : ` <span class="muted">${esc(labels[output.state])}</span>`}</div>`).join('')
  }

  private orphans(orphans: readonly string[]): string {
    if (orphans.length === 0) return ''
    const { t } = this.text
    const rows: string = orphans.map((key: string) => `<tr><td>${DashboardPaintRenderer.dot('warning')}<code>${esc(key)}</code></td></tr>`).join('')
    return this.card(`${esc(t('Entries without a source'))} <span class="count">${String(orphans.length)}</span>`, `<p class="muted">${esc(t('we.paint.json keeps export settings for these sources, but the files are gone (renamed, moved or deleted outside the editor).'))}</p><table>${rows}</table>`)
  }

  private card(title: string, body: string): string {
    return `<section class="card wide"><h2>${title}</h2>${body}</section>`
  }

  private when(value: string | null): string {
    if (!value) return ''
    return `<span title="${esc(this.text.time(value))}">${esc(this.text.ago(value))}</span>`
  }

  private static chip(label: string, value: string): string {
    return `<span class="chip"><span>${esc(label)}</span>${value}</span>`
  }

  private static pill(status: HealthStatus, label: string): string {
    return `<span class="pill ${status}">${esc(label)}</span>`
  }

  private static dot(status: HealthStatus): string {
    return `<span class="dot ${status}"></span>`
  }
}
