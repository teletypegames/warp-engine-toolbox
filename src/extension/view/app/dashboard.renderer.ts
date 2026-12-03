/**
 * The Dashboard page: the {@link extension/view/app/dashboard.collector!DashboardData} as HTML tables.
 *
 * @packageDocumentation
 */

import { HealthChecks, type HealthCheck, type HealthSection, type HealthStatus } from '@/domain/model/app/health.model'
import type { Message, Remedy } from '@/domain/model/shared/message.model'
import { PipelineRuns, type PipelineRun } from '@/domain/model/host/pipeline.model'
import { Servers, type ServerContainer } from '@/domain/model/local/server.model'
import type { SyncLink } from '@/domain/model/host/sync.model'
import { WebviewHtml } from '@/extension/view/shared/webview.html'
import { DashboardPaintRenderer } from '@/extension/view/app/dashboard-paint.renderer'
import { DashboardFilesRenderer } from '@/extension/view/app/dashboard-files.renderer'
import type { DashboardCatalog, DashboardData, DashboardRelease, DashboardSoftware } from '@/extension/view/app/dashboard.collector'

/** The button of a remedy on the page. */
export interface RemedyButton {
  /** The button's text. */
  readonly label: string
  /** The id of the command it runs. */
  readonly command: string
}

/** The texts and command ids the page needs, in the display language. */
export interface DashboardText {
  /**
   * Translates an English text with `{0}` placeholders.
   *
   * @param text - The text.
   * @param args - The placeholder values.
   * @returns The translation.
   */
  readonly t: (text: string, ...args: (string | number)[]) => string
  /**
   * Translates a domain message.
   *
   * @param message - The message.
   * @returns The translation.
   */
  readonly message: (message: Message) => string
  /**
   * Gives the button of a remedy.
   *
   * @param remedy - The remedy.
   * @returns Its label and the command id that performs it.
   */
  readonly remedy: (remedy: Remedy) => RemedyButton
  /**
   * Formats an ISO 8601 time for the reader.
   *
   * @param value - The time, or `null`.
   * @returns The local date and time, or an empty text.
   */
  readonly time: (value: string | null) => string
  /**
   * Formats an ISO 8601 time relative to now, such as *3 hours ago*.
   *
   * @param value - The time, or `null`.
   * @returns The relative time, or an empty text.
   */
  readonly ago: (value: string | null) => string
}

/** Where the page loads its style and script from, and the nonce of its script. */
export interface DashboardPage {
  /** The webview's CSP source. */
  readonly cspSource: string
  /** The script's nonce. */
  readonly nonce: string
  /** The style sheet's webview URI. */
  readonly style: string
  /** The script's webview URI. */
  readonly script: string
  /** The tab to show first instead of the one left last time, or `null`. */
  readonly startTab: string | null
  /** The tabs not to show, such as `machine` while the local engine is off. */
  readonly hiddenTabs: readonly string[]
}

const esc = (text: string): string => WebviewHtml.escape(text)

const SHOWN_ROWS = 5

interface Tab {
  readonly id: string
  readonly label: string
  readonly status: HealthStatus | null
  readonly body: string
}

/** Renders the Dashboard page; every text from the host or the project is escaped. */
export class DashboardRenderer {
  /**
   * Creates the renderer.
   *
   * @param text - The texts in the display language.
   */
  public constructor(private readonly text: DashboardText) {}

  /**
   * Renders the whole page: the header with the project's actions, then the tabs (`data-tab`, the script shows one
   * `data-panel` and remembers it) — *Project* with Health, Pipeline and Releases; *Paint* with the sources, their
   * generated files and the orphan entries, when Paint is on for the project; *This Machine* with Local Server and
   * Sync; *Catalog*. Pipeline and Releases list their newest five rows, and a *More* button (`data-dialog`) opens all
   * of them in a dialog. Buttons carry a `data-command` (a catalog entry's *Open* a `data-open` with the software
   * name), links a `data-url`; the script posts them.
   *
   * @param data - What to show.
   * @param page - The CSP source, the nonce and the asset URIs.
   * @returns The HTML document.
   */
  public render(data: DashboardData, page: DashboardPage): string {
    const tabs: Tab[] = this.tabs(data).filter((tab: Tab) => tab.body !== '' && !page.hiddenTabs.includes(tab.id))
    const bar: string = tabs.map((tab: Tab) => `<button class="tab" role="tab" data-tab="${tab.id}">${tab.status ? DashboardRenderer.dot(tab.status) : ''}${esc(tab.label)}</button>`).join('')
    const panels: string = tabs.map((tab: Tab) => `<main data-panel="${tab.id}">${tab.body}</main>`).join('')
    return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${page.cspSource}; script-src 'nonce-${page.nonce}'">
<link rel="stylesheet" href="${page.style}"><title>WarpEngine</title></head>
<body${page.startTab === null ? '' : ` data-start-tab="${esc(page.startTab)}"`}>${this.header(data)}<div class="tabs" role="tablist">${bar}</div>${panels}
<script nonce="${page.nonce}" src="${page.script}"></script></body></html>`
  }

  private tabs(data: DashboardData): Tab[] {
    const { t } = this.text
    const checks: HealthCheck[] = data.health.flatMap((section: HealthSection) => section.checks)
    const paint: Tab[] = data.paint ? [{ id: 'paint', label: t('Paint'), status: DashboardPaintRenderer.status(data.paint), body: new DashboardPaintRenderer(this.text).render(data.paint) }] : []
    const files: Tab[] = data.files ? [{ id: 'files', label: t('Files'), status: DashboardFilesRenderer.status(data.files), body: new DashboardFilesRenderer(this.text).render(data.files) }] : []
    return [
      { id: 'project', label: t('Project'), status: checks.length > 0 ? HealthChecks.worst(checks) : null, body: [this.health(data.health), this.runs(data), this.releases(data)].join('') },
      ...files,
      ...paint,
      { id: 'machine', label: t('This Machine'), status: null, body: [this.servers(data.containers), this.sync(data.sync)].join('') },
      { id: 'catalog', label: t('Catalog'), status: null, body: this.catalog(data.catalog) }
    ]
  }

  private header(data: DashboardData): string {
    const { t } = this.text
    const project = data.project
    const title: string = project ? esc(project.title) : esc(t('No WarpEngine project in this workspace'))
    const facts: [string, string][] = project ? [[t('Platform'), project.platform], [t('Version'), project.version ?? t('no version')], [t('Branch'), project.branch ?? '']] : []
    const chips: string = facts.filter(([, value]) => value).map(([label, value]) => `<span class="chip"><span>${esc(label)}</span>${esc(value)}</span>`).join('')
    const host: string = data.host ? `<a class="chip" data-url="${esc(data.host.url)}"><span>${esc(t('Host'))}</span>${esc(data.host.name)}</a>` : `<span class="chip">${esc(t('No host is set'))}</span>`
    const actions: [string, string][] = project
      ? [['warpengine.play', t('Play')], ['warpengine.checkPublish', t('Check publish')], ['warpengine.release', t('Release…')], ['warpengine.triggerPipeline', t('Run Pipeline')]]
      : [['warpengine.newGame', t('New Game…')], ['warpengine.addToProject', t('Add WarpEngine to This Project')]]
    return `<header><div><h1>${title}</h1><p class="chips">${chips}${host}</p></div>
<nav>${actions.map(([command, label]) => DashboardRenderer.button(command, label)).join('')}${DashboardRenderer.button('warpengine.openDashboard', t('Refresh'), 'secondary')}${DashboardRenderer.button('warpengine.reset', t('Reset…'), 'secondary')}</nav></header>`
  }

  private health(sections: readonly HealthSection[]): string {
    if (sections.length === 0) return ''
    const rows: string = sections.flatMap((section: HealthSection, group: number) => section.checks.map((check: HealthCheck, index: number) =>
      `<tr${index === 0 && group > 0 ? ' class="group"' : ''}><td class="section">${index === 0 ? esc(this.text.message(section.title)) : ''}</td><td>${this.pill(check.status)}</td><td>${esc(this.text.message(check.title))}</td>
<td>${check.detail ? esc(this.text.message(check.detail)) : ''}</td><td>${this.fix(check)}</td></tr>`)).join('')
    const worst: HealthStatus = HealthChecks.worst(sections.flatMap((section: HealthSection) => section.checks))
    return this.card(`${DashboardRenderer.dot(worst)}${esc(this.text.t('Health'))}`, `<table>${rows}</table>`, 'wide')
  }

  private fix(check: HealthCheck): string {
    if (check.remedy) {
      const remedy = this.text.remedy(check.remedy)
      return DashboardRenderer.button(remedy.command, remedy.label, 'small')
    }
    return check.url ? `<a data-url="${esc(check.url)}">${esc(this.text.t('Open'))}</a>` : ''
  }

  private runs(data: DashboardData): string {
    if (!data.project) return ''
    const { t } = this.text
    if (data.runs.length === 0) return this.card(esc(t('Pipeline')), `<p class="muted">${esc(t('No run yet'))}</p>`)
    const head = `<thead><tr><th class="num">#</th><th>${esc(t('Status'))}</th><th>${esc(t('Event'))}</th><th>${esc(t('Branch'))}</th><th>${esc(t('Commit'))}</th><th>${esc(t('Started'))}</th></tr></thead>`
    const row = (run: PipelineRun): string => `<tr${run.commit === data.head ? ' class="head"' : ''}>
<td class="num">${run.url ? `<a data-url="${esc(run.url)}">#${String(run.number)}</a>` : `#${String(run.number)}`}</td><td>${DashboardRenderer.pill(DashboardRenderer.runStatus(run), run.status)}</td>
<td>${esc(run.event ?? '')}</td><td>${esc(run.branch ?? '')}</td><td><code>${esc(run.commit?.slice(0, 7) ?? '')}</code>${run.commit === data.head ? ` <span class="tag">HEAD</span>` : ''}</td>
<td>${this.when(run.createdAt)}</td></tr>`
    return this.card(DashboardRenderer.counted(t('Pipeline'), data.runs.length), this.limited('runs', t('Pipeline'), head, data.runs.map(row)), 'wide')
  }

  private releases(data: DashboardData): string {
    if (!data.project) return ''
    const { t } = this.text
    const all: DashboardRelease[] = [...(data.branchBuild ? [data.branchBuild] : []), ...data.releases]
    if (all.length === 0) return this.card(esc(t('Releases')), `<p class="muted">${esc(t('No release yet'))}</p>`)
    const head = `<thead><tr><th>${esc(t('Version'))}</th><th>${esc(t('Channel'))}</th><th>${esc(t('Commit'))}</th><th class="num">${esc(t('Files'))}</th><th>${esc(t('Created'))}</th><th></th></tr></thead>`
    const latest: DashboardRelease | undefined = data.releases[0]
    const row = (item: DashboardRelease): string => `<tr${item === latest ? ' class="latest"' : ''}><td><b>${esc(item.release.version)}</b>${item === latest ? ` <span class="tag">${esc(t('latest'))}</span>` : ''}</td>
<td>${item.release.channel ? `<span class="chip small">${esc(item.release.channel)}</span>` : ''}</td>
<td><code>${esc(item.release.commitSha?.slice(0, 7) ?? '')}</code></td><td class="num">${String(item.release.assets.length)}</td><td>${this.when(item.release.createdAt)}</td>
<td>${item.playUrl ? `<a data-url="${esc(item.playUrl)}">${esc(t('Play'))}</a>` : ''}</td></tr>`
    return this.card(DashboardRenderer.counted(t('Releases'), all.length), this.limited('releases', t('Releases'), head, all.map(row)), 'wide')
  }

  private limited(id: string, title: string, head: string, rows: readonly string[]): string {
    const table = `<table>${head}${rows.slice(0, SHOWN_ROWS).join('')}</table>`
    if (rows.length <= SHOWN_ROWS) return table
    const { t } = this.text
    return `${table}<p class="more"><button class="small" data-dialog="${id}">${esc(t('More ({0})', rows.length - SHOWN_ROWS))}</button></p>
<dialog id="${id}"><div class="dialog-head"><h2>${esc(title)} <span class="count">${String(rows.length)}</span></h2><button class="small" data-close>${esc(t('Close'))}</button></div>
<div class="dialog-body"><table>${head}${rows.join('')}</table></div></dialog>`
  }

  private catalog(catalog: DashboardCatalog | null): string {
    const { t } = this.text
    if (!catalog) return this.card(esc(t('Catalog')), `<p class="muted">${esc(t('Sign in to see the catalog.'))}</p>${DashboardRenderer.button('warpengine.signIn', t('Sign in'), 'small')}`, 'wide strip')
    const who: string = catalog.principal ? `<p class="muted">${esc(t('Signed in as {0}', catalog.principal))}</p>` : ''
    const head = `<thead><tr><th>${esc(t('Title'))}</th><th>${esc(t('Name'))}</th><th>${esc(t('Platform'))}</th><th>${esc(t('Status'))}</th><th>${esc(t('Category'))}</th><th>${esc(t('Project'))}</th></tr></thead>`
    const rows: string = catalog.softwares.map((row: DashboardSoftware) => `<tr${row.local === 'here' ? ' class="head"' : ''}><td>${row.software.highlighted ? '★ ' : ''}${esc(row.software.title)}</td>
<td><code>${esc(row.software.name)}</code></td><td>${esc(row.platform)}</td><td>${esc(row.software.status ?? '—')}</td><td>${esc(row.software.category ?? '—')}</td><td>${this.local(row)}</td></tr>`).join('')
    return this.card(`${esc(t('Catalog'))} <span class="count">${String(catalog.softwares.length)}</span>`, `${who}<table>${head}${rows}</table>`, 'wide')
  }

  private local(row: DashboardSoftware): string {
    if (row.local === 'here') return `<span class="tag">${esc(this.text.t('open'))}</span>`
    if (row.local === 'known') return `<button class="small" data-open="${esc(row.software.name)}">${esc(this.text.t('Open'))}</button>`
    return ''
  }

  private servers(containers: readonly ServerContainer[] | null): string {
    const { t } = this.text
    if (containers === null) return this.card(esc(t('Local Server')), `<p class="muted">${esc(t('Docker does not answer'))}</p>`)
    if (containers.length === 0) return this.card(esc(t('Local Server')), `<p class="muted">${esc(t('No WarpEngine container on this machine'))}</p>${DashboardRenderer.button('warpengine.installLocalEngine', t('Install a local engine'), 'small')}`)
    const rows: string = containers.map((container: ServerContainer) => {
      const url: string | null = Servers.url(container)
      const name: string = url ? `<a data-url="${esc(url)}">${esc(container.name)}</a>` : esc(container.name)
      return `<tr><td>${DashboardRenderer.dot(container.state === 'running' ? 'ok' : 'error')}${name}</td><td>${esc(container.status)}</td><td>${container.hostPorts.map((port: number) => `:${String(port)}`).join(' ')}</td></tr>`
    }).join('')
    return this.card(esc(t('Local Server')), `<table>${rows}</table>`)
  }

  private sync(links: readonly SyncLink[] | null): string {
    if (links === null) return ''
    const { t } = this.text
    if (links.length === 0) return this.card(esc(t('Sync')), `<p class="muted">${esc(t('This engine syncs nowhere yet.'))}</p>${DashboardRenderer.button('warpengine.syncTo', t('Sync to…'), 'small')}`)
    const rows: string = links.map((link: SyncLink) => `<tr><td>${DashboardRenderer.dot(link.peer.lastError ? 'error' : 'ok')}<a data-url="${esc(link.remoteUrl)}">${esc(link.peer.label)}</a></td>
<td>${esc(link.channels.join(' + '))}</td><td>${esc(link.peer.lastError ?? (link.peer.lastSyncedAt ? this.text.time(link.peer.lastSyncedAt) : t('nothing sent yet')))}</td></tr>`).join('')
    return this.card(esc(t('Sync')), `<table>${rows}</table>`)
  }

  private card(title: string, body: string, size: string = ''): string {
    return `<section class="card ${size}"><h2>${title}</h2>${body}</section>`
  }

  private when(value: string | null): string {
    if (!value) return ''
    return `<span title="${esc(this.text.time(value))}">${esc(this.text.ago(value))}</span>`
  }

  private pill(status: HealthStatus): string {
    const { t } = this.text
    const labels: Record<HealthStatus, string> = { ok: t('OK'), info: t('Info'), warning: t('Warning'), error: t('Error') }
    return DashboardRenderer.pill(status, labels[status])
  }

  private static pill(status: HealthStatus, label: string): string {
    return `<span class="pill ${status}">${esc(label)}</span>`
  }

  private static counted(title: string, count: number): string {
    return `${esc(title)} <span class="count">${String(count)}</span>`
  }

  private static runStatus(run: PipelineRun): HealthStatus {
    if (PipelineRuns.isRunning(run)) return 'info'
    return PipelineRuns.isSuccess(run) ? 'ok' : 'error'
  }

  private static dot(status: HealthStatus): string {
    return `<span class="dot ${status}"></span>`
  }

  private static button(command: string, label: string, kind: string = ''): string {
    return `<button class="${kind}" data-command="${esc(command)}">${esc(label)}</button>`
  }
}
