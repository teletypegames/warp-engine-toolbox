import type { MarkerOptionDescription, PlatformDescription } from '../../src/domain/model/host/platform-description.model'
import { Platform } from '../../src/domain/model/host/platform.model'

export const C64_DESCRIPTION: PlatformDescription = {
  name: 'c64',
  label: 'C64',
  kinds: [
    { name: 'package', upload: 'NAME-VERSION.prg', required: true, optional: false, built: true, always: true },
    { name: 'win_x64', upload: 'NAME-VERSION-win-x64.zip', required: false, optional: false, built: true, always: false },
    { name: 'mac_arm64', upload: 'NAME-VERSION-mac-arm64.zip', required: false, optional: false, built: false, always: false }
  ],
  metadata: { format: 'json', file: 'we.metadata.json', keys: ['name', 'title'] },
  version: { source: 'metadata', command: null },
  releaseRule: null,
  web: [{ key: 'emulatorjs', runtime: 'emulatorjs', label: 'EmulatorJS', payload: 'package', default: true, params: [] }],
  ci: { adapter: 'Woodpecker', served: true, marker: { file: '.woodpecker.yaml', content: 'platform: c64\n' }, builder: 'registry/c64-builder' },
  tooling: { template: 'https://git.example/build/c64-tools', ref: 'master', extensions: ['rosc.vs64'], docs: 'https://wiki.example/platforms/c64' }
}

export const TIC80_DESCRIPTION: PlatformDescription = {
  ...C64_DESCRIPTION,
  name: 'tic80',
  label: 'TIC-80',
  metadata: { format: 'lua', file: null, keys: ['name', 'title'] },
  version: { source: 'command', command: "sed -n 's/^-- version: //p' inc/meta/meta.header.lua | head -n 1" },
  tooling: {}
}

export const ELECTRON_DESCRIPTION: PlatformDescription = {
  ...C64_DESCRIPTION,
  name: 'electron',
  label: 'Electron',
  version: { source: 'command', command: "sed -n 's/version//p' package.json", file: 'package.json' },
  web: [],
  tooling: {}
}

export const C64: Platform = new Platform(C64_DESCRIPTION)
export const ELECTRON: Platform = new Platform(ELECTRON_DESCRIPTION)
export const TIC80: Platform = new Platform(TIC80_DESCRIPTION)

export const C64_OPTIONS: MarkerOptionDescription[] = [
  { name: 'release', label: 'Release', group: 'release', values: ['push', 'tag'], description: 'tag (default) or push' },
  { name: 'disable', label: 'Turned off', group: 'release', values: ['docs', 'win_x64', 'web'], description: 'The kinds the software turns off' },
  { name: 'build', label: 'Toolchain', group: 'build', values: ['acme', 'oscar64', 'cc65'], description: 'acme (default)' },
  { name: 'outline', label: 'Outliner', group: 'build', values: ['on'], description: 'oscar64: on adds -Oo' },
  { name: 'test', label: 'Tests', group: 'check', values: ['host', 'all'], description: 'host: the unit tests' }
]

export const DOS_OPTIONS: MarkerOptionDescription[] = [
  { name: 'disable', label: 'Turned off', group: 'release', values: ['win_x86', 'docs', 'web'], description: 'The kinds the software turns off' },
  { name: 'programs', label: 'Programs', group: 'build', values: [], description: 'the executables to build', pattern: '\\A[A-Z0-9_]{1,8}\\z', list: 4 }
]
