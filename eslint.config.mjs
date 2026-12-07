// Strict on purpose: the toolbox writes projects, pushes repositories and holds tokens.
import tseslint from 'typescript-eslint'

const DOMAIN_FORBIDDEN = ['vscode', 'node:*', '**/infrastructure/**', '**/extension/**']

const LAYER_MESSAGE = 'This import crosses a layer boundary: see STRUCTURE.md.'
const MODULE_MESSAGE = 'This import crosses a module boundary: see STRUCTURE.md, "Modules".'
const PAINT_MESSAGE = 'This import goes against the direction of Paint\'s parts: see STRUCTURE.md, "Paint".'
// Every import of the toolbox's own code goes through the root aliases of tsconfig.json: @/ (src) and @test/ (test).
const RELATIVE = [{ group: ['./*', '../*', '.', '..'], message: 'Import through the root alias (@/… for src, @test/… for test), not a relative path.' }]

// The modules and the ones each may import: STRUCTURE.md, "Modules". The app level (bootstrap, command, the app
// folders) may import every module; no module imports the app level, paint, ci or files.
const MODULES = {
  shared: [],
  host: ['shared'],
  schema: ['shared'],
  project: ['shared', 'host', 'schema'],
  release: ['shared', 'host', 'schema', 'project'],
  catalog: ['shared', 'host', 'schema', 'project', 'release', 'play'],
  local: ['shared', 'host', 'schema', 'project', 'release'],
  play: ['shared', 'host', 'schema', 'project'],
  paint: ['shared', 'host', 'schema', 'project'],
  ci: ['shared', 'host', 'schema', 'project'],
  files: ['shared', 'host', 'schema', 'project']
}
const APP = ['app', 'bootstrap', 'command']

// Paint's parts inside its module folder of the domain layers, and the parts each may import: STRUCTURE.md, "Paint".
// A platform folder (platform/<name>) may not import another platform. In the service layer the rule is about the
// service parts; a service uses whatever models it needs.
const PAINT_PARTS = {
  sprite: [],
  file: ['sprite'],
  format: ['sprite'],
  platform: ['sprite', 'format'],
  export: ['sprite', 'file', 'format', 'platform'],
  import: ['sprite', 'file', 'format', 'platform', 'export'],
  editor: ['sprite', 'file', 'format', 'platform', 'export']
}
const PAINT_PLATFORMS = ['commodore', 'tic80', 'dos', 'sheet']
const PAINT_FOLDERS = ['src/domain/model', 'src/domain/service']

// The layers: the folder of each, a module folder inside it, and what it may not import.
const LAYERS = [
  { folder: 'src/domain/model', patterns: [...DOMAIN_FORBIDDEN, '**/repository/**', '**/service/**'] },
  { folder: 'src/domain/repository', patterns: [...DOMAIN_FORBIDDEN, '**/service/**'] },
  { folder: 'src/domain/service', patterns: DOMAIN_FORBIDDEN },
  { folder: 'src/infrastructure/*', patterns: ['**/extension/**', '**/domain/service/**', 'vscode'], ignores: ['src/infrastructure/vscode/**'] },
  { folder: 'src/infrastructure/vscode', patterns: ['**/extension/**', '**/domain/service/**'] },
  { folder: 'src/extension/*', patterns: ['**/infrastructure/**'], ignores: ['src/extension/bootstrap/**', 'src/extension/command/**'] },
  { folder: 'src/webview', patterns: [...DOMAIN_FORBIDDEN, '**/domain/repository/**', '**/domain/service/**'] },
  { folder: 'src/cli', patterns: ['vscode', '**/extension/**'] }
]

function restrict(files, groups, ignores = []) {
  return { files, ignores, rules: { 'no-restricted-imports': ['error', { patterns: [...RELATIVE, ...groups] }] } }
}

function groups(patterns, message) {
  return patterns.map((group) => ({ group: [group], message }))
}

function forbiddenModules(module) {
  return [...Object.keys(MODULES).filter((other) => other !== module && !MODULES[module].includes(other)), ...APP]
}

function paintParts(folder, patterns) {
  const scope = folder === 'src/domain/service' ? '**/service/paint' : '**/paint'
  const base = [...groups(patterns, LAYER_MESSAGE), ...groups(forbiddenModules('paint').map((other) => `**/${other}/**`), MODULE_MESSAGE)]
  const forbidden = (part) => Object.keys(PAINT_PARTS).filter((other) => other !== part && !PAINT_PARTS[part].includes(other))
  const parts = Object.keys(PAINT_PARTS).filter((part) => part !== 'platform').map((part) => restrict([`${folder}/paint/${part}/**`], [...base, ...groups(forbidden(part).map((other) => `${scope}/${other}/**`), PAINT_MESSAGE)]))
  const platforms = PAINT_PLATFORMS.map((name) => restrict([`${folder}/paint/platform/${name}/**`], [...base, ...groups([...forbidden('platform').map((other) => `${scope}/${other}/**`), ...PAINT_PLATFORMS.filter((other) => other !== name).map((other) => `${scope}/platform/${other}/**`)], PAINT_MESSAGE)]))
  return [...parts, ...platforms]
}

function layers() {
  return [restrict(['**/*.ts'], []), ...LAYERS.flatMap(({ folder, patterns, ignores = [] }) => [
    restrict([`${folder}/**`], groups(patterns, LAYER_MESSAGE), ignores),
    ...Object.keys(MODULES).map((module) => restrict([`${folder}/${module}/**`], [...groups(patterns, LAYER_MESSAGE), ...groups(forbiddenModules(module).map((other) => `**/${other}/**`), MODULE_MESSAGE)], ignores)),
    ...(PAINT_FOLDERS.includes(folder) ? paintParts(folder, patterns) : [])
  ])]
}

export default tseslint.config(
  { ignores: ['dist/**', 'doc/**', 'dist-test/**', 'node_modules/**', 'scripts/*.mjs', 'scripts/*.cjs', 'media/**', '.vscode-test/**', 'eslint.config.mjs'] },
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname }
    },
    rules: {
      // Types everywhere, including the ones TypeScript would happily infer: a
      // signature is the layer's contract, and it should be readable without
      // running the compiler in your head.
      '@typescript-eslint/explicit-function-return-type': ['error', { allowExpressions: false }],
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/typedef': ['error', { parameter: true, propertyDeclaration: true }],
      // typedef and no-inferrable-types disagree about `fallback: string = ''`. The
      // annotation wins: a signature states its types even where TypeScript could
      // guess them.
      '@typescript-eslint/no-inferrable-types': ['error', { ignoreParameters: true }],
      '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
      '@typescript-eslint/prefer-readonly': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',

      // The naming patterns, enforced rather than trusted.
      '@typescript-eslint/naming-convention': ['error',
        { selector: 'default', format: ['camelCase'] },
        { selector: 'variable', format: ['camelCase', 'UPPER_CASE'] },
        { selector: 'parameter', format: ['camelCase'], leadingUnderscore: 'allow' },
        { selector: 'typeLike', format: ['PascalCase'] },
        { selector: 'enumMember', format: ['UPPER_CASE'] },
        { selector: 'objectLiteralProperty', format: null },
        { selector: 'typeProperty', format: ['camelCase'] },
        { selector: 'classProperty', modifiers: ['static', 'readonly'], format: ['UPPER_CASE'] },
        { selector: 'classMethod', format: ['camelCase'] },
        { selector: 'function', format: ['camelCase'] }
      ],

      'no-console': 'off',
      curly: ['error', 'multi-line'],
      eqeqeq: ['error', 'always'],

      // Small pieces: STRUCTURE.md, "Size".
      'max-lines-per-function': ['error', { max: 25, skipBlankLines: true, skipComments: true }],
      'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 8],
      'max-params': ['error', 4],
      // A class of static methods names one concept (Version, FilePath, Dialogs) where loose functions would not.
      '@typescript-eslint/no-extraneous-class': ['error', { allowStaticOnly: true }]
    }
  },

  // The layers and the modules inside them: STRUCTURE.md. Each block states the whole list for its folder, so a
  // module block repeats its layer's patterns next to the modules it may not import.
  ...layers(),
  restrict(['src/extension/bootstrap/**', 'src/extension/command/**'], groups(['**/infrastructure/**'], LAYER_MESSAGE), ['src/extension/bootstrap/container.ts', 'src/extension/bootstrap/container/**']),
  // The settings are read through the SettingsRepository port only: its adapter (and the host's own adapters) live in
  // src/infrastructure/vscode.
  {
    files: ['src/**/*.ts'],
    ignores: ['src/infrastructure/vscode/**'],
    rules: { 'no-restricted-syntax': ['error', { selector: "MemberExpression[property.name='getConfiguration']", message: 'Read settings through the SettingsRepository (domain/repository/shared/settings.repository), not vscode.workspace.getConfiguration.' }] }
  },
  {
    files: ['test/**/*.ts'],
    rules: { '@typescript-eslint/no-floating-promises': 'off', 'max-lines-per-function': 'off', 'max-lines': 'off' }
  }
)
