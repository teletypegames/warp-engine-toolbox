/**
 * The HTML of the CI settings form and the data its script draws the fields from.
 *
 * @packageDocumentation
 */

import type { CiField, CiProblem } from '../../../domain/model/ci/ci-field.model'
import type { CiSection } from '../../../domain/model/ci/ci-form.model'
import type { CiSettings } from '../../../domain/service/ci/ci-settings.service'
import { t, translate } from '../../ui/shared/l10n'
import { WebviewHtml } from '../shared/webview.html'

/** A problem as the form shows it: the key it is about and the translated text. */
export interface CiProblemText {
  /** The marker key, or `null` for the marker as a whole. */
  readonly key: string | null
  /** The text. */
  readonly text: string
}

/** Where the page finds its assets and what its scripts may run with. */
export interface CiPageAssets {
  /** The webview's `cspSource`. */
  readonly cspSource: string
  /** The nonce of the page's scripts. */
  readonly nonce: string
  /** The webview URI of the style sheet. */
  readonly style: string
  /** The webview URI of the script. */
  readonly script: string
}

/** Writes the CI settings page: a heading, the form's data for `media/webview/ci-settings.js`, the buttons. */
export class CiSettingsPage {
  /**
   * Translates problems for the form.
   *
   * @param problems - The problems.
   * @returns The problems with their texts in the editor's language.
   */
  public static problems(problems: readonly CiProblem[]): CiProblemText[] {
    return problems.map((problem: CiProblem) => ({ key: problem.key, text: translate(problem.message) }))
  }

  /**
   * Writes the page of a project's CI settings.
   *
   * @param settings - The settings: the platform, the form and the problems of the marker as written.
   * @param marker - The marker file's path as the workspace shows it.
   * @param assets - The style, the script, the CSP source and the nonce.
   * @returns The HTML, with a Content Security Policy that only runs the page's own script.
   */
  public static render(settings: CiSettings, marker: string, assets: CiPageAssets): string {
    const config: string = WebviewHtml.json(CiSettingsPage.config(settings))
    return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${assets.cspSource}; script-src 'nonce-${assets.nonce}'">
<link rel="stylesheet" href="${assets.style}"></head><body>
<h1>${WebviewHtml.escape(t('{0} CI settings', settings.platform.label))}</h1>
<p class="lead">${WebviewHtml.escape(t('The options of the pipeline marker {0}, as the host describes them. Not set: the host\'s default.', marker))}</p>
<div id="form"></div><div id="problems" class="problems"></div><div id="status" class="status"></div>
<div class="row"><button id="save" class="primary">${WebviewHtml.escape(t('Save'))}</button><button id="check">${WebviewHtml.escape(t('Check with the host'))}</button><button id="source">${WebviewHtml.escape(t('Open as text'))}</button></div>
<script nonce="${assets.nonce}" type="application/json" id="warpengine-config">${config}</script>
<script nonce="${assets.nonce}" src="${assets.script}"></script>
</body></html>`
  }

  private static config(settings: CiSettings): unknown {
    return {
      sections: settings.form.sections.map((section: CiSection) => ({ title: CiSettingsPage.title(section.group), fields: section.fields.map((field: CiField) => CiSettingsPage.field(field)) })),
      values: settings.form.values, unknown: settings.form.unknown, problems: CiSettingsPage.problems(settings.problems),
      texts: {
        notSet: t('(not set: default)'), names: t('Names separated by spaces'), atMost: t('at most {0}', '{0}'), unknown: t('Not described by the platform'),
        saved: t('Saved.'), accepted: t('The host takes this marker.'), notChecked: t('Saved; the host could not check it.'), checking: t('Asking the host…')
      }
    }
  }

  private static field(field: CiField): unknown {
    return { key: field.key, caption: field.caption, help: field.help, kind: field.kind, values: field.values, max: field.max, pattern: field.pattern }
  }

  private static title(group: string): string {
    const titles: Readonly<Record<string, string>> = { build: t('Build'), check: t('Check'), release: t('Release'), '': t('Options') }
    return titles[group] ?? group
  }
}
