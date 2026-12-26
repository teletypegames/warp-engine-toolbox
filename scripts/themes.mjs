// Builds the WarpEngine brand color themes (Dark, Light, Retro) from the brand's tokens in themes/source/;
// --check fails when a theme file is out of date or a text color is below its contrast minimum.
import { readFileSync, writeFileSync } from 'node:fs'

const TOKENS = 'themes/source/tokens.css'
const PLATFORMS = 'themes/source/platforms.json'
const MIN_TEXT = 4.5
const MIN_QUIET = 3
const SURFACES = [
  ['editor text', 'editor.foreground', 'editor.background'], ['title bar', 'titleBar.activeForeground', 'titleBar.activeBackground'],
  ['status bar', 'statusBar.foreground', 'statusBar.background'], ['activity bar', 'activityBar.foreground', 'activityBar.background'],
  ['remote indicator', 'statusBarItem.remoteForeground', 'statusBarItem.remoteBackground'], ['tab', 'tab.activeForeground', 'tab.activeBackground']
]

function blocks(file) {
  const text = readFileSync(file, 'utf8')
  const result = {}
  for (const [, selector, body] of text.matchAll(/([^{}/]+)\{([^}]*)\}/g)) {
    const vars = {}
    for (const [, name, value] of body.matchAll(/--c-([a-z-]+):\s*(\d+)\s+(\d+)\s+(\d+)\s*;/g).map((match) => [match[0], match[1], [match[2], match[3], match[4]]])) {
      vars[name] = `#${value.map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`
    }
    for (const one of selector.split(',')) result[one.trim()] = { ...result[one.trim()], ...vars }
  }
  return result
}

function palettes() {
  const tokens = blocks(TOKENS)
  const light = tokens[':root']
  const dark = { ...light, ...tokens["[data-theme='dark']"] }
  const retro = { ...light, ...tokens["[data-retro='1']"] }
  return {
    dark: { label: 'WarpEngine - Dark', ui: 'vs-dark', c: dark, code: { keyword: dark.accent, type: dark['accent-hover'], string: dark.warn, number: dark.info, comment: dark['fg-subtle'] } },
    light: { label: 'WarpEngine - Light', ui: 'vs', c: light, code: { keyword: light.accent, type: light['accent-hover'], string: light.warn, number: light.info, comment: light['fg-subtle'] } },
    retro: { label: 'WarpEngine - Retro', ui: 'vs-dark', c: retro, code: { keyword: retro.accent, type: retro['accent-hover'], string: '#bbf7d0', number: '#ffb000', comment: retro['fg-subtle'] }, colors: { 'titleBar.border': `${retro.accent}73`, 'statusBar.border': `${retro.accent}73`, 'panel.border': `${retro.accent}59`, 'tab.activeBorderTop': retro.accent, 'editorCursor.foreground': retro.accent } },
    ...platforms()
  }
}

function platforms() {
  const entries = Object.entries(JSON.parse(readFileSync(PLATFORMS, 'utf8'))).filter(([name]) => !name.startsWith('_'))
  return Object.fromEntries(entries.map(([name, palette]) => [name, { label: palette.label, ui: palette.ui, c: palette.c, code: palette.code, colors: palette.colors ?? {} }]))
}

function workbench(colors) {
  return {
    foreground: colors.fg, descriptionForeground: colors['fg-muted'], errorForeground: colors.danger, focusBorder: colors.accent,
    'widget.border': colors.line, 'contrastBorder': undefined, 'selection.background': colors['accent-quiet'], 'icon.foreground': colors['fg-muted'],
    'editor.background': colors.page, 'editor.foreground': colors.fg, 'editorLineNumber.foreground': colors['fg-subtle'], 'editorLineNumber.activeForeground': colors.fg,
    'editorCursor.foreground': colors.accent, 'editor.selectionBackground': colors['accent-quiet'], 'editor.inactiveSelectionBackground': colors.raised,
    'editor.lineHighlightBackground': colors.surface, 'editor.lineHighlightBorder': colors.surface, 'editorIndentGuide.background1': colors.line, 'editorIndentGuide.activeBackground1': colors['line-strong'],
    'editorWhitespace.foreground': colors.line, 'editorBracketMatch.border': colors.accent, 'editorBracketMatch.background': colors['accent-quiet'],
    'editorGutter.background': colors.page, 'editorGroup.border': colors.line, 'editorGroupHeader.tabsBackground': colors.surface, 'editorGroupHeader.tabsBorder': colors.line,
    'editorWidget.background': colors.raised, 'editorWidget.border': colors['line-strong'], 'editorSuggestWidget.background': colors.raised, 'editorSuggestWidget.selectedBackground': colors['accent-quiet'],
    'editorHoverWidget.background': colors.raised, 'editorHoverWidget.border': colors['line-strong'],
    'editorError.foreground': colors.danger, 'editorWarning.foreground': colors.warn, 'editorInfo.foreground': colors.info,
    'tab.activeBackground': colors.page, 'tab.activeForeground': colors.fg, 'tab.activeBorderTop': colors.accent, 'tab.inactiveBackground': colors.surface, 'tab.inactiveForeground': colors['fg-muted'], 'tab.border': colors.line,
    'activityBar.background': colors.page, 'activityBar.foreground': colors.fg, 'activityBar.inactiveForeground': colors['fg-subtle'], 'activityBar.border': colors.line,
    'activityBar.activeBorder': colors.accent, 'activityBarBadge.background': colors.accent, 'activityBarBadge.foreground': colors['accent-fg'],
    'sideBar.background': colors.surface, 'sideBar.foreground': colors.fg, 'sideBar.border': colors.line, 'sideBarTitle.foreground': colors.fg,
    'sideBarSectionHeader.background': colors.surface, 'sideBarSectionHeader.foreground': colors.fg, 'sideBarSectionHeader.border': colors.line,
    'list.activeSelectionBackground': colors['accent-quiet'], 'list.activeSelectionForeground': colors.fg, 'list.inactiveSelectionBackground': colors.raised,
    'list.hoverBackground': colors.raised, 'list.focusOutline': colors.accent, 'list.highlightForeground': colors.accent, 'list.errorForeground': colors.danger, 'list.warningForeground': colors.warn,
    'titleBar.activeBackground': colors.page, 'titleBar.activeForeground': colors.fg, 'titleBar.inactiveBackground': colors.page, 'titleBar.inactiveForeground': colors['fg-subtle'], 'titleBar.border': colors.line,
    'statusBar.background': colors.surface, 'statusBar.foreground': colors['fg-muted'], 'statusBar.border': colors.line, 'statusBar.noFolderBackground': colors.surface,
    'statusBar.debuggingBackground': colors.warn, 'statusBar.debuggingForeground': colors['accent-fg'],
    'statusBarItem.remoteBackground': colors.accent, 'statusBarItem.remoteForeground': colors['accent-fg'], 'statusBarItem.hoverBackground': colors.raised,
    'panel.background': colors.surface, 'panel.border': colors.line, 'panelTitle.activeForeground': colors.fg, 'panelTitle.activeBorder': colors.accent, 'panelTitle.inactiveForeground': colors['fg-subtle'],
    'terminal.background': colors.page, 'terminal.foreground': colors.fg, 'terminalCursor.foreground': colors.accent,
    'input.background': colors.raised, 'input.foreground': colors.fg, 'input.border': colors['line-strong'], 'input.placeholderForeground': colors['fg-subtle'],
    'inputOption.activeBorder': colors.accent, 'dropdown.background': colors.raised, 'dropdown.border': colors['line-strong'], 'dropdown.foreground': colors.fg,
    'button.background': colors.accent, 'button.foreground': colors['accent-fg'], 'button.hoverBackground': colors['accent-hover'],
    'button.secondaryBackground': colors.raised, 'button.secondaryForeground': colors.fg, 'button.secondaryHoverBackground': colors['line-strong'],
    'badge.background': colors.accent, 'badge.foreground': colors['accent-fg'], 'progressBar.background': colors.accent,
    'textLink.foreground': colors.accent, 'textLink.activeForeground': colors['accent-hover'],
    'notifications.background': colors.raised, 'notifications.border': colors['line-strong'], 'notificationsInfoIcon.foreground': colors.info,
    'notificationsWarningIcon.foreground': colors.warn, 'notificationsErrorIcon.foreground': colors.danger,
    'gitDecoration.addedResourceForeground': colors.accent, 'gitDecoration.modifiedResourceForeground': colors.info,
    'gitDecoration.deletedResourceForeground': colors.danger, 'gitDecoration.untrackedResourceForeground': colors.accent, 'gitDecoration.ignoredResourceForeground': colors['fg-subtle'],
    'scrollbarSlider.background': `${colors['line-strong']}99`, 'scrollbarSlider.hoverBackground': colors['line-strong'], 'scrollbarSlider.activeBackground': colors['fg-subtle']
  }
}

function tokenColors(colors, code) {
  const rule = (scope, foreground, fontStyle) => ({ scope, settings: fontStyle ? { foreground, fontStyle } : { foreground } })
  return [
    rule(['comment', 'punctuation.definition.comment'], code.comment, 'italic'),
    rule(['string', 'string.quoted', 'string.template'], code.string),
    rule(['constant.numeric', 'constant.language', 'constant.character', 'constant.other', 'variable.other.constant', 'support.constant'], code.number),
    rule(['keyword', 'keyword.control', 'keyword.instructions', 'storage', 'storage.type', 'storage.modifier'], code.keyword),
    rule(['keyword.operator', 'punctuation'], colors['fg-muted']),
    rule(['entity.name.type', 'entity.name.class', 'entity.other.inherited-class', 'support.type', 'support.class', 'meta.preprocessor', 'keyword.other.directive', 'entity.name.namespace'], code.type),
    rule(['entity.name.function', 'support.function', 'meta.function-call entity.name.function'], colors.fg, 'bold'),
    rule(['variable', 'variable.parameter', 'variable.other'], colors.fg),
    rule(['entity.name.tag', 'markup.heading'], code.keyword),
    rule(['markup.bold'], colors.fg, 'bold'),
    rule(['markup.italic'], colors.fg, 'italic'),
    rule(['markup.inline.raw', 'markup.fenced_code'], code.string),
    rule(['invalid', 'keyword.illegal'], colors.danger)
  ]
}

function theme(palette) {
  const colors = Object.fromEntries(Object.entries({ ...workbench(palette.c), ...(palette.colors ?? {}) }).filter(([, value]) => value !== undefined))
  return {
    $schema: 'vscode://schemas/color-theme', name: palette.label, type: palette.ui === 'vs' ? 'light' : 'dark', semanticHighlighting: true, colors,
    tokenColors: tokenColors(palette.c, palette.code),
    semanticTokenColors: { function: { foreground: palette.c.fg, bold: true }, method: { foreground: palette.c.fg, bold: true }, type: palette.code.type, class: palette.code.type, namespace: palette.code.type, keyword: palette.code.keyword, number: palette.code.number, string: palette.code.string, comment: { foreground: palette.code.comment, italic: true }, 'variable.readonly': palette.code.number }
  }
}

function luminance(hex) {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255).map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(first, second) {
  const [hi, lo] = [luminance(first), luminance(second)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function contrastProblems(name, palette) {
  const pairs = [
    ['keyword', palette.code.keyword, palette.c.page, MIN_TEXT], ['type', palette.code.type, palette.c.page, MIN_TEXT], ['string', palette.code.string, palette.c.page, MIN_TEXT],
    ['number', palette.code.number, palette.c.page, MIN_TEXT], ['comment', palette.code.comment, palette.c.page, MIN_QUIET], ['text', palette.c.fg, palette.c.page, MIN_TEXT],
    ['side bar text', palette.c.fg, palette.c.surface, MIN_TEXT], ['muted text', palette.c['fg-muted'], palette.c.surface, MIN_TEXT],
    ['button', palette.c['accent-fg'], palette.c.accent, MIN_TEXT], ['selection text', palette.c.fg, palette.c['accent-quiet'], MIN_TEXT],
    ['error in a list', palette.c.danger, palette.c.surface, MIN_QUIET], ['warning in a list', palette.c.warn, palette.c.surface, MIN_QUIET],
    ...SURFACES.map(([what, fg, bg]) => [what, theme(palette).colors[fg], theme(palette).colors[bg], MIN_TEXT])
  ]
  return pairs.filter(([, fg, bg, min]) => contrast(fg, bg) < min).map(([what, fg, bg, min]) => `${name}: ${what} ${fg} on ${bg} is ${contrast(fg, bg).toFixed(2)}:1, below ${min}:1`)
}

const built = Object.entries(palettes()).map(([name, palette]) => ({ name, palette, file: `themes/teletype-games-${name}.json`, text: `${JSON.stringify(theme(palette), null, 2)}\n` }))
if (process.argv.includes('--check')) {
  const problems = built.flatMap(({ name, palette, file, text }) => {
    let current = null
    try { current = readFileSync(file, 'utf8') } catch { current = null }
    return [...(current === text ? [] : [`${file} is out of date: run npm run themes`]), ...contrastProblems(name, palette)]
  })
  const listed = JSON.parse(readFileSync('package.json', 'utf8')).contributes.themes.map((entry) => entry.path.replace(/^\.\//, ''))
  problems.push(...built.filter(({ file }) => !listed.includes(file)).map(({ file }) => `${file} is not listed in package.json contributes.themes`))
  for (const problem of problems) console.error(problem)
  process.exit(problems.length > 0 ? 1 : 0)
}
for (const { file, text } of built) writeFileSync(file, text)
for (const { name, palette } of built) for (const problem of contrastProblems(name, palette)) console.warn(problem)
