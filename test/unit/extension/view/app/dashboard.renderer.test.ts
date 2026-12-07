import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import type { PaintIntegrity } from '@/domain/model/paint/export/paint-integrity.model'
import type { FileReport } from '@/domain/model/files/file-check.model'
import { FileRules } from '@/domain/model/files/file-rule.model'
import type { Software } from '@/domain/model/host/catalog.model'
import type { Message } from '@/domain/model/shared/message.model'
import type { DashboardData } from '@/extension/view/app/dashboard.collector'
import { DashboardRenderer, type DashboardPage } from '@/extension/view/app/dashboard.renderer'

const fill = (text: string, args: readonly (string | number)[]): string => text.replace(/\{(\d+)\}/g, (_: string, index: string) => String(args[Number(index)] ?? ''))
const RENDERER: DashboardRenderer = new DashboardRenderer({
  t: (text: string, ...args: (string | number)[]) => fill(text, args),
  message: (message: Message) => fill(message.text, message.args),
  remedy: (remedy) => ({ label: `fix ${remedy}`, command: `warpengine.${remedy}` }),
  time: (value: string | null) => value ?? '',
  ago: (value: string | null) => (value ? `ago ${value}` : '')
})
const PAGE: DashboardPage = { cspSource: 'vscode-resource:', nonce: 'NONCE', style: 'style.css', script: 'script.js', startTab: null, hiddenTabs: [] }

const DATA: DashboardData = {
  host: { name: 'Local', url: 'http://127.0.0.1:7470' },
  project: { title: 'Rabbit <b>', name: 'rabbit', platform: 'TIC-80', version: '1.2.0', branch: 'master' },
  health: [{ title: { text: 'Host', args: [] }, checks: [{ title: { text: 'Not signed in', args: [] }, status: 'warning', detail: null, remedy: 'signIn', url: null }] }],
  runs: [{ number: 7, status: 'failure', branch: 'master', message: null, createdAt: null, url: 'http://ci/7', commit: 'abcdef123', event: 'push', ref: null }],
  head: 'abcdef123',
  releases: [{ release: { id: 1, softwareId: 1, version: '1.2.0', commitSha: 'abcdef123', assets: [], createdAt: null }, playUrl: 'http://127.0.0.1:7470/play/rabbit/1.2.0' }],
  branchBuild: null, catalog: null, containers: [], sync: null, paint: null, files: null
}

describe('DashboardRenderer', () => {
  it('leaves out the hidden tabs and names the tab to start on', () => {
    const page: string = RENDERER.render(DATA, { ...PAGE, startTab: 'catalog', hiddenTabs: ['machine'] })
    assert.ok(page.includes('<body data-start-tab="catalog">'))
    assert.ok(!page.includes('data-tab="machine"'))
    assert.ok(RENDERER.render(DATA, PAGE).includes('data-tab="machine"'))
  })

  it('locks the page down with a CSP and a nonced script', () => {
    const page: string = RENDERER.render(DATA, PAGE)
    assert.match(page, /default-src 'none'; style-src vscode-resource:; script-src 'nonce-NONCE'/)
    assert.ok(page.includes('<script nonce="NONCE" src="script.js"></script>'))
  })

  it('escapes the project texts and lists the runs, releases and the fixes as commands and links', () => {
    const page: string = RENDERER.render(DATA, PAGE)
    assert.ok(page.includes('Rabbit &lt;b&gt;'))
    assert.ok(page.includes('data-command="warpengine.signIn">fix signIn</button>'))
    assert.ok(page.includes('<tr class="head">'))
    assert.ok(page.includes('data-url="http://ci/7">#7</a>'))
    assert.ok(page.includes('data-url="http://127.0.0.1:7470/play/rabbit/1.2.0"'))
    assert.ok(page.includes('data-command="warpengine.installLocalEngine"'))
    assert.ok(!page.includes('>Sync<'))
  })

  it('lists the catalog last, as a table, with Open for a project opened before', () => {
    const software = (name: string): Software => ({ id: 1, name, title: name.toUpperCase(), platform: 'tic80', status: 'published', category: null, author: null, desc: null, license: null })
    const catalog = { principal: 'admin', softwares: [
      { software: software('rabbit'), platform: 'TIC-80', local: 'here' as const },
      { software: software('fox'), platform: 'TIC-80', local: 'known' as const },
      { software: software('owl'), platform: 'TIC-80', local: null }
    ] }
    const page: string = RENDERER.render({ ...DATA, catalog, sync: [] }, PAGE)
    assert.ok(page.indexOf('<main data-panel="catalog"><section class="card wide"><h2>Catalog') > page.indexOf('>Sync<'))
    assert.ok(page.indexOf('>Sync<') > page.indexOf('>Local Server<'))
    assert.ok(page.includes('<button class="small" data-open="fox">Open</button>'))
    assert.ok(!page.includes('data-open="owl"'))
    assert.ok(page.includes('<span class="tag">open</span>'))
  })

  it('shows the five newest runs and releases, and all of them behind More', () => {
    const [run] = DATA.runs
    const [release] = DATA.releases
    assert.ok(run && release)
    const runs = Array.from({ length: 7 }, (_: unknown, index: number) => ({ ...run, number: 20 - index, url: `http://ci/${String(20 - index)}` }))
    const releases = Array.from({ length: 3 }, (_: unknown, index: number) => ({ ...release, release: { ...release.release, version: `1.${String(index)}`, createdAt: '2026-11-20T10:00:00Z' } }))
    const page: string = RENDERER.render({ ...DATA, runs, releases }, PAGE)
    assert.ok(page.includes('Pipeline <span class="count">7</span>'))
    assert.ok(page.includes('data-dialog="runs">More (2)</button>'))
    assert.ok(page.includes('<dialog id="runs">'))
    assert.equal(page.split('data-url="http://ci/14"').length - 1, 1)
    assert.ok(!page.includes('data-dialog="releases"'))
    assert.ok(page.includes('<tr class="latest"><td><b>1.0</b> <span class="tag">latest</span>'))
    assert.ok(page.includes('<span title="2026-11-20T10:00:00Z">ago 2026-11-20T10:00:00Z</span>'))
  })

  it('offers a new game without a project', () => {
    const page: string = RENDERER.render({ ...DATA, project: null, runs: [], releases: [] }, PAGE)
    assert.ok(page.includes('data-command="warpengine.newGame"'))
    assert.ok(!page.includes('>Pipeline<'))
  })

  it('puts the parts on tabs, Paint only when the project has Paint', () => {
    const page: string = RENDERER.render(DATA, PAGE)
    assert.ok(page.includes('data-tab="project"><span class="dot warning"></span>Project</button>'))
    assert.ok(page.includes('data-tab="machine">This Machine</button>'))
    assert.ok(page.includes('data-tab="catalog">Catalog</button>'))
    assert.ok(!page.includes('data-tab="paint"'))
    assert.ok(page.indexOf('<main data-panel="project">') < page.indexOf('>Pipeline'))
    assert.ok(page.indexOf('<main data-panel="machine">') < page.indexOf('>Local Server<'))
  })

  it('lists the Paint sources with their settings, generated files and orphan entries', () => {
    const paint: PaintIntegrity = {
      settingsModifiedAt: '2026-12-01T10:00:00Z', orphans: ['assets_src/gone.aseprite'],
      sources: [
        { path: 'assets_src/hero.aseprite', modifiedAt: '2026-12-01T09:00:00Z', preset: 's16', settings: 'project' as const, entry: { path: 'gfx/hero.asm', wrapper: 'acme' }, state: 'stale' as const, detail: { text: 'A generated file is not what Paint writes from the source now.', args: [] as string[] }, outputs: [{ path: 'gfx/hero.asm', state: 'changed' as const, modifiedAt: '2026-11-30T09:00:00Z' }] },
        { path: 'assets_src/<tree>.aseprite', modifiedAt: null, preset: null, settings: 'none' as const, entry: {}, state: 'unset' as const, detail: null, outputs: [] }
      ]
    }
    const page: string = RENDERER.render({ ...DATA, paint }, PAGE)
    assert.ok(page.includes('data-tab="paint"><span class="dot warning"></span>Paint</button>'))
    assert.ok(page.includes('<span class="pill warning">Export again</span>'))
    assert.ok(page.includes('<span class="pill info">Not set up</span>'))
    assert.ok(page.includes('<code>gfx/hero.asm</code> <span class="muted"><span title="2026-11-30T09:00:00Z">'))
    assert.ok(page.includes('<span class="muted">wrapper</span> <code>acme</code>'))
    assert.ok(page.includes('assets_src/&lt;tree&gt;.aseprite'))
    assert.ok(page.includes('Entries without a source <span class="count">1</span>'))
    assert.ok(page.includes('<span>Last export</span><span title="2026-11-30T09:00:00Z">'))
  })

  it('puts the Files tab after Project, with the missing, needed and grey rows and the host\'s marker problems', () => {
    const why = { text: 'why', args: [] as string[] }
    const files: FileReport = {
      rows: [
        { rule: FileRules.of('common', 'we.metadata.json', 'required', why), found: ['we.metadata.json'], applies: true, status: 'ok', detail: null, modifiedAt: '2026-12-01T10:00:00Z' },
        { rule: FileRules.of('common', 'README.md', 'recommended', why), found: [], applies: true, status: 'warning', detail: { text: 'Recommended.', args: [] }, modifiedAt: null },
        { rule: FileRules.of('common', 'we.paint.json', 'paired', why), found: [], applies: true, status: 'absent', detail: null, modifiedAt: null },
        { rule: { ...FileRules.of('platform', 'src/<x>/', 'required', why), when: { build: ['oscar64'] } }, found: [], applies: false, status: 'absent', detail: null, modifiedAt: null }
      ],
      marker: { problems: ['build: nasm is not <one>'], skipped: null }
    }
    const page: string = RENDERER.render({ ...DATA, files }, PAGE)
    assert.ok(page.includes('data-tab="files"><span class="dot error"></span>Files</button>'))
    assert.ok(page.indexOf('data-tab="project"') < page.indexOf('data-tab="files"'))
    assert.ok(page.includes('<span class="pill warning">Missing</span>'))
    assert.ok(page.includes('<tr class="absent"><td><code>we.paint.json</code></td><td><span class="pill absent">Not there</span>'))
    assert.ok(page.includes('<code>src/&lt;x&gt;/</code></td><td><span class="pill absent">Not needed</span>'))
    assert.ok(page.includes('<li>build: nasm is not &lt;one&gt;</li>'))
  })
})
