import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { ExportBlocks } from '@/domain/model/paint/export/export-blocks.model'
import { ExportSpecs } from '@/domain/model/paint/format/export-spec.model'
import { GraphicsDecoders } from '@/domain/model/paint/export/graphics-decoder.model'
import { ImportSources } from '@/domain/model/paint/import/import-source.model'
import { NewSprites } from '@/domain/model/paint/sprite/new-sprite.model'
import { PaintSettingsFiles } from '@/domain/model/paint/format/paint-settings.model'
import { PixelTexts } from '@/domain/model/paint/sprite/pixel-text.model'
import { Tic80Carts } from '@/domain/model/paint/platform/tic80/tic80-cart.model'
import { PaintImportService } from '@/domain/service/paint/import/paint-import.service'
import { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'
import { ZlibCompressionRepository } from '@/infrastructure/zlib/paint/compression.zlib-repository'
import { MemoryBytes } from '@test/unit/fakes'
import { C64, PLUS4 } from '@test/unit/domain/service/paint/profiles.fixture'
import type { GraphicsDescription } from '@/domain/model/host/graphics-description.model'
import type { C64Colors } from '@/domain/model/paint/format/shared-colors.model'
import type { ImportOutcome, ImportRequest } from '@/domain/model/paint/import/paint-import.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

const ZLIB: ZlibCompressionRepository = new ZlibCompressionRepository()
const C64_SET: C64Colors = { background: 6, d022: 11, d023: 12, d025: 1, d026: 2 }
const PLUS4_SET: C64Colors = { background: 0, d022: 0x71, d023: 0, d025: 0, d026: 0 }

function random(seed: number): (limit: number) => number {
  let state: number = seed
  return (limit: number): number => {
    state = (state * 1103515245 + 12345) & 0x7fffffff
    return state % limit
  }
}

function bytes(length: number, seed: number, value?: (next: (limit: number) => number, at: number) => number): Uint8Array {
  const next = random(seed)
  return Uint8Array.from({ length }, (_unused: unknown, at: number) => (value === undefined ? next(256) : value(next, at)))
}

function blank(profile: GraphicsDescription, preset: string): Sprite {
  const found = profile.presets.find((item) => item.key === preset)
  const palette = profile.palettes[0]
  if (found === undefined || palette === undefined) throw new Error(preset)
  return NewSprites.fromPreset({ profile: profile.profile, preset: found, palette })
}

function picture(profile: GraphicsDescription, preset: string, data: Uint8Array, colors: C64Colors): Sprite {
  const start: Sprite = blank(profile, preset)
  const spec = ExportSpecs.parse(profile.exports[profile.presets.find((item) => item.key === preset)?.export ?? ''] ?? {})
  const images = GraphicsDecoders.decode({ bytes: data, spec, colors, size: { width: start.width, height: start.height }, multicolor: start.pixelRatio.width === 2 })
  return PixelTexts.fill(start, images.map((image) => ImportSources.rows(image)), false)
}

function exported(profile: GraphicsDescription, sprite: Sprite, job: { readonly colors: C64Colors, readonly wrapper: string, readonly name: string }): string | Uint8Array {
  const spec = ExportSpecs.parse(profile.exports[profile.presets.find((item) => item.key === sprite.properties[NewSprites.PRESET])?.export ?? ''] ?? {})
  return ExportBlocks.render(ExportBlocks.of(sprite, { spec, colors: job.colors }, job.name), job.wrapper)
}

interface Trip {
  readonly profile: GraphicsDescription
  readonly preset: string
  readonly sprite: Sprite
  readonly colors: C64Colors
  readonly wrapper?: string
}

async function roundTrip(trip: Trip): Promise<{ readonly files: MemoryBytes, readonly outcome: ImportOutcome }> {
  const wrapper: string = trip.wrapper ?? 'acme'
  const files = new MemoryBytes()
  const family = PaintSettingsFiles.family(trip.profile)
  await files.writeText('/game/we.paint.json', PaintSettingsFiles.serialize(PaintSettingsFiles.withSet(PaintSettingsFiles.EMPTY, family, 'default', trip.colors)))
  const content: string | Uint8Array = exported(trip.profile, trip.sprite, { colors: trip.colors, wrapper, name: 'art' })
  const file = `/game/gfx/art.${wrapper === 'acme' ? 'asm' : 'bin'}`
  if (typeof content === 'string') await files.writeText(file, content)
  else await files.writeBytes(file, content)
  const service = new PaintImportService({ files, sprites: new SpriteFileService(files, ZLIB), paintProject: new PaintProjectService(files) })
  const request: ImportRequest = { folder: '/game', file, profile: trip.profile, preset: trip.preset, palette: null, labels: null, out: null, wrapper: null, colors: null }
  return { files, outcome: await service.import(request) }
}

async function identical(trip: Trip): Promise<void> {
  const { files, outcome } = await roundTrip(trip)
  if (outcome.kind !== 'done') throw new Error(outcome.kind)
  const [made] = outcome.sprites
  assert.equal(made?.difference, null, `${trip.preset}: ${JSON.stringify(made?.difference)}`)
  assert.equal(made.registered, true)
  assert.equal(made.path, '/game/assets_src/art.aseprite')
  const exports = PaintSettingsFiles.parse(files.text('/game/we.paint.json')).exports
  assert.deepEqual(exports['assets_src/art.aseprite'], { path: `gfx/art.${trip.wrapper === 'bin' ? 'bin' : 'asm'}`, wrapper: trip.wrapper ?? 'acme' })
}

const CELLS: readonly number[][] = [[0, 0, 0, 0, 0, 0, 0, 0], [0xff, 0x81, 0x81, 0x81, 0x81, 0x81, 0x81, 0xff], [0x18, 0x3c, 0x7e, 0xff, 0xff, 0x7e, 0x3c, 0x18], [0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55]]

function fewCells(seed: number, extra: number, tail: (next: (limit: number) => number, at: number) => number): Uint8Array {
  const next = random(seed)
  const bitmap: number[] = Array.from({ length: 1000 }, () => CELLS[next(CELLS.length)] ?? []).flat()
  return Uint8Array.from([...bitmap, ...Array.from({ length: extra }, (_unused: unknown, at: number) => tail(next, at))])
}

describe('PaintImportService round trip (export, import, export: byte for byte)', () => {
  it('C64 hires sprites, two frames', async () => {
    await identical({ profile: C64, preset: 'sprite_hires', sprite: picture(C64, 'sprite_hires', bytes(128, 1), C64_SET), colors: C64_SET })
  })

  it('C64 multicolor sprites', async () => {
    await identical({ profile: C64, preset: 'sprite_multicolor', sprite: picture(C64, 'sprite_multicolor', bytes(192, 2), C64_SET), colors: C64_SET })
  })

  it('C64 hires and multicolor charsets', async () => {
    await identical({ profile: C64, preset: 'charset_hires', sprite: picture(C64, 'charset_hires', bytes(2048, 3), C64_SET), colors: C64_SET })
    await identical({ profile: C64, preset: 'charset_multicolor', sprite: picture(C64, 'charset_multicolor', bytes(2048, 4), C64_SET), colors: C64_SET })
  })

  it('C64 hires bitmap and Koala picture (binary)', async () => {
    await identical({ profile: C64, preset: 'bitmap_hires', sprite: picture(C64, 'bitmap_hires', bytes(9000, 5), C64_SET), colors: C64_SET })
    const koala: Uint8Array = bytes(10003, 6, (next: (limit: number) => number, at: number) => (at === 0 ? 0 : at === 1 ? 0x60 : at === 10002 ? C64_SET.background : next(256)))
    await identical({ profile: C64, preset: 'bitmap_multicolor', sprite: picture(C64, 'bitmap_multicolor', koala, C64_SET), colors: C64_SET, wrapper: 'bin' })
  })

  it('C64 character background', async () => {
    const next = random(7)
    const data: Uint8Array = Uint8Array.from([...CELLS.flat(), ...Array.from({ length: 1000 }, () => next(4)), ...Array.from({ length: 1000 }, () => next(16))])
    await identical({ profile: C64, preset: 'background_chars', sprite: picture(C64, 'background_chars', data, C64_SET), colors: C64_SET })
  })

  it('C64 packed pictures, hires and multicolor', async () => {
    const hires: Uint8Array = fewCells(8, 1000, (next: (limit: number) => number) => next(256))
    const bitmap: Sprite = picture(C64, 'bitmap_hires', hires, C64_SET)
    await identical({ profile: C64, preset: 'packed_hires', sprite: { ...bitmap, properties: { ...bitmap.properties, [NewSprites.PRESET]: 'packed_hires' } }, colors: C64_SET })
    const multicolor: Uint8Array = Uint8Array.from([0, 0x60, ...fewCells(9, 2001, (next: (limit: number) => number, at: number) => (at === 2000 ? C64_SET.background : next(256)))])
    const koala: Sprite = picture(C64, 'bitmap_multicolor', multicolor, C64_SET)
    await identical({ profile: C64, preset: 'packed_multicolor', sprite: { ...koala, properties: { ...koala.properties, [NewSprites.PRESET]: 'packed_multicolor' } }, colors: C64_SET })
  })

  it('C64 cell figures with see-through pixels', async () => {
    const hires: Sprite = PixelTexts.fill(blank(C64, 'figure_hires'), PixelTexts.parse(['2222222222222222', '2..2222.........', '2..2222.........', '2222222.........', '2222222.........', '2222222.........', '2222333.........', '22223333........'].join('\n')), false)
    await identical({ profile: C64, preset: 'figure_hires', sprite: hires, colors: C64_SET })
    const multicolor: Sprite = PixelTexts.fill(blank(C64, 'figure_multicolor'), PixelTexts.parse(['234.....', '2344....', '2.34....', '2234....', '2344555.', '2344555.', '.......5', '2344....'].join('\n')), false)
    await identical({ profile: C64, preset: 'figure_multicolor', sprite: multicolor, colors: C64_SET })
  })

  it('Plus/4 charset and hires and multicolor bitmaps', async () => {
    await identical({ profile: PLUS4, preset: 'charset_hires', sprite: picture(PLUS4, 'charset_hires', bytes(2048, 10), PLUS4_SET), colors: PLUS4_SET })
    await identical({ profile: PLUS4, preset: 'bitmap_hires', sprite: picture(PLUS4, 'bitmap_hires', bytes(10000, 11), PLUS4_SET), colors: PLUS4_SET })
    await identical({ profile: PLUS4, preset: 'bitmap_multicolor', sprite: picture(PLUS4, 'bitmap_multicolor', bytes(10000, 12), PLUS4_SET), colors: PLUS4_SET })
  })

  it('Plus/4 packed pictures, hires and multicolor', async () => {
    for (const mode of ['hires', 'multicolor']) {
      const ted: Sprite = picture(PLUS4, `bitmap_${mode}`, fewCells(14, 2000, (next: (limit: number) => number) => next(256)), PLUS4_SET)
      await identical({ profile: PLUS4, preset: `packed_${mode}`, sprite: { ...ted, properties: { ...ted.properties, [NewSprites.PRESET]: `packed_${mode}` } }, colors: PLUS4_SET })
    }
  })

  it('a raw binary of sprites', async () => {
    await identical({ profile: C64, preset: 'sprite_hires', sprite: picture(C64, 'sprite_hires', bytes(64, 13), C64_SET), colors: C64_SET, wrapper: 'bin' })
  })
})

describe('PaintImportService', () => {
  function service(files: MemoryBytes): PaintImportService {
    return new PaintImportService({ files, sprites: new SpriteFileService(files, ZLIB), paintProject: new PaintProjectService(files) })
  }

  const request = (file: string, more: Partial<ImportRequest> = {}): ImportRequest => ({ folder: '/game', file, profile: C64, preset: 'sprite_hires', palette: null, labels: null, out: null, wrapper: null, colors: null, ...more })

  it('imports one sprite per chosen label, skips the code in it, and does not register what it cannot reproduce', async () => {
    const files = new MemoryBytes()
    const frame = (value: number): string => Array.from({ length: 8 }, () => `  !byte ${Array.from({ length: 8 }, () => `$${value.toString(16).padStart(2, '0')}`).join(',')}`).join('\n')
    await files.writeText('/game/gfx/both.asm', `; hand written\nhero:\n${frame(0xff)}\n  rts\nenemy\n${frame(0x81)}\n`)
    const outcome = await service(files).import(request('/game/gfx/both.asm', { labels: ['hero', 'enemy'] }))
    if (outcome.kind !== 'done') throw new Error(outcome.kind)
    assert.deepEqual(outcome.sprites.map((made) => [made.path, made.frames, made.skipped, made.registered]), [['/game/assets_src/hero.aseprite', 1, [11], false], ['/game/assets_src/enemy.aseprite', 1, [], false]])
    assert.deepEqual(outcome.sprites[0]?.difference, { kind: 'line', at: 1 })
    assert.equal(files.text('/game/we.paint.json'), null)
  })

  it('fails on a value it cannot evaluate only when its section is imported', async () => {
    const files = new MemoryBytes()
    await files.writeText('/game/gfx/t.asm', `table:\n  !byte <other, >other\nhero:\n  !fill 64, $ff\n`)
    await assert.rejects(service(files).import(request('/game/gfx/t.asm', { labels: ['table'] })), /Line 2: the import cannot evaluate "<other"/)
    await assert.rejects(service(files).import(request('/game/gfx/t.asm')), /Line 2/)
    const outcome = await service(files).import(request('/game/gfx/t.asm', { labels: ['hero'] }))
    assert.equal(outcome.kind, 'done')
  })

  it('reads a .prg without its load address; the binary export keeps .prg and honestly differs at byte 0', async () => {
    const files = new MemoryBytes()
    await files.writeBytes('/game/gfx/hero.prg', Uint8Array.from([0x00, 0x20, ...bytes(64, 20)]))
    const outcome = await service(files).import(request('/game/gfx/hero.prg'))
    if (outcome.kind !== 'done') throw new Error(outcome.kind)
    assert.deepEqual(outcome.sprites[0]?.difference, { kind: 'offset', at: 0 })
  })

  it('registers a .kla imported with the binary form under its own name', async () => {
    const files = new MemoryBytes()
    const sprite: Sprite = picture(C64, 'sprite_hires', bytes(64, 22), C64_SET)
    await files.writeBytes('/game/gfx/hero.kla', exported(C64, sprite, { colors: C64_SET, wrapper: 'bin', name: 'hero' }) as Uint8Array)
    const outcome = await service(files).import(request('/game/gfx/hero.kla', { wrapper: 'bin' }))
    if (outcome.kind !== 'done') throw new Error(outcome.kind)
    assert.equal(outcome.sprites[0]?.difference, null)
    assert.deepEqual(PaintSettingsFiles.parse(files.text('/game/we.paint.json')).exports['assets_src/hero.aseprite'], { path: 'gfx/hero.kla', wrapper: 'bin' })
  })

  it('refuses a file outside the project folder', async () => {
    const files = new MemoryBytes()
    await files.writeBytes('/elsewhere/hero.bin', bytes(64, 23))
    await files.writeBytes('/game2/hero.bin', bytes(64, 23))
    await assert.rejects(service(files).import(request('/elsewhere/hero.bin')), /outside the project folder/)
    await assert.rejects(service(files).import(request('/game2/hero.bin')), /outside the project folder/)
  })

  it('reads a !bin include from the project folder first, then from the source\'s folder', async () => {
    const files = new MemoryBytes()
    await files.writeBytes('/game/gfx/data/hero.raw', Uint8Array.from({ length: 64 }, () => 0xff))
    await files.writeText('/game/gfx/hero.asm', 'hero:\n  !bin "gfx/data/hero.raw"\n')
    const outcome = await service(files).import(request('/game/gfx/hero.asm'))
    assert.equal(outcome.kind, 'done')
    await files.writeBytes('/game/gfx/near.raw', Uint8Array.from({ length: 64 }, () => 0x81))
    await files.writeText('/game/gfx/near.asm', 'near:\n  !bin "near.raw"\n')
    assert.equal((await service(files).import(request('/game/gfx/near.asm'))).kind, 'done')
    await files.writeBytes('/game/hero.raw', Uint8Array.from({ length: 64 }, () => 0x18))
    await files.writeText('/game/gfx/both.asm', 'both:\n  !bin "hero.raw"\n')
    await files.writeBytes('/game/gfx/hero.raw', Uint8Array.from({ length: 10 }, () => 0))
    assert.deepEqual((await service(files).sections('/game', '/game/gfx/both.asm')).map((section) => section.bytes.length), [64])
  })

  it('takes the colors of we.paint.json, refuses different given ones and accepts equal ones', async () => {
    const files = new MemoryBytes()
    await files.writeText('/game/we.paint.json', PaintSettingsFiles.serialize(PaintSettingsFiles.withSet(PaintSettingsFiles.EMPTY, 'c64', 'default', C64_SET)))
    await files.writeBytes('/game/gfx/chars.bin', bytes(2048, 24))
    await assert.rejects(service(files).import(request('/game/gfx/chars.bin', { preset: 'charset_hires', colors: { background: 3 } })), /already has the shared colors background=6, d022=11, d023=12, d025=1, d026=2.*background=3/)
    const outcome = await service(files).import(request('/game/gfx/chars.bin', { preset: 'charset_hires', colors: { background: 6 } }))
    assert.equal(outcome.kind, 'done')
  })

  it('refuses given colors missing one the format needs, or out of the profile\'s range', async () => {
    const files = new MemoryBytes()
    await files.writeBytes('/game/gfx/chars.bin', bytes(2048, 25))
    await assert.rejects(service(files).import(request('/game/gfx/chars.bin', { preset: 'charset_multicolor', colors: { background: 0, d022: 1 } })), /needs the shared colors background, d022, d023; missing: d023/)
    await assert.rejects(service(files).import(request('/game/gfx/chars.bin', { preset: 'charset_hires', colors: { background: 16 } })), /background=16 is out of range: the colors are 0–15/)
    const plus4 = await service(files).import(request('/game/gfx/chars.bin', { profile: PLUS4, preset: 'charset_hires', colors: { background: 100 } }))
    assert.equal(plus4.kind, 'done')
    assert.deepEqual(PaintSettingsFiles.parse(files.text('/game/we.paint.json')).colors['plus4']?.['default'], { background: 100, d022: 0, d023: 0, d025: 0, d026: 0 })
  })

  it('lays 146 characters out 16 a row, keeps count 146 and reproduces the original', async () => {
    const files = new MemoryBytes()
    await files.writeText('/game/we.paint.json', PaintSettingsFiles.serialize(PaintSettingsFiles.withSet(PaintSettingsFiles.EMPTY, 'c64', 'default', C64_SET)))
    const original: Uint8Array = bytes(146 * 8, 26)
    await files.writeBytes('/game/gfx/font.bin', original)
    const outcome = await service(files).import(request('/game/gfx/font.bin', { preset: 'charset_hires' }))
    if (outcome.kind !== 'done') throw new Error(outcome.kind)
    assert.equal(outcome.sprites[0]?.difference, null)
    assert.deepEqual(PaintSettingsFiles.parse(files.text('/game/we.paint.json')).exports['assets_src/font.aseprite'], { path: 'gfx/font.bin', wrapper: 'bin', count: 146 })
    const sprite = (await new SpriteFileService(files, ZLIB).open('/game/assets_src/font.aseprite')).sprite
    assert.deepEqual([sprite.width, sprite.height], [128, 80])
    const spec = ExportSpecs.parse(C64.exports['charset'] ?? {})
    assert.deepEqual(ExportBlocks.render(ExportBlocks.of(sprite, { spec, colors: C64_SET, count: 146 }, 'font'), 'bin'), original)
    assert.equal((ExportBlocks.render(ExportBlocks.of(sprite, { spec, colors: C64_SET }, 'font'), 'bin') as Uint8Array).length, 160 * 8)
  })

  it('stores no count when the characters fill whole rows', async () => {
    const files = new MemoryBytes()
    await files.writeText('/game/we.paint.json', PaintSettingsFiles.serialize(PaintSettingsFiles.withSet(PaintSettingsFiles.EMPTY, 'c64', 'default', C64_SET)))
    await files.writeBytes('/game/gfx/font.bin', bytes(32 * 8, 27))
    const outcome = await service(files).import(request('/game/gfx/font.bin', { preset: 'charset_hires' }))
    if (outcome.kind !== 'done') throw new Error(outcome.kind)
    assert.deepEqual(PaintSettingsFiles.parse(files.text('/game/we.paint.json')).exports['assets_src/font.aseprite'], { path: 'gfx/font.bin', wrapper: 'bin' })
  })

  it('asks for the shared colors a format needs, takes given ones and keeps them', async () => {
    const files = new MemoryBytes()
    await files.writeBytes('/game/gfx/chars.bin', bytes(2048, 21))
    assert.deepEqual(await service(files).import(request('/game/gfx/chars.bin', { preset: 'charset_hires' })), { kind: 'colors', keys: ['background'], set: 'default', family: 'c64', limit: 15 })
    const outcome = await service(files).import(request('/game/gfx/chars.bin', { preset: 'charset_hires', colors: C64_SET }))
    assert.equal(outcome.kind, 'done')
    assert.deepEqual(PaintSettingsFiles.parse(files.text('/game/we.paint.json')).colors['c64']?.['default'], C64_SET)
  })

  it('refuses a label without data, a missing label, a format without import and an existing file', async () => {
    const files = new MemoryBytes()
    await files.writeText('/game/gfx/x.asm', 'empty:\nfull:\n  !byte 1\n')
    await assert.rejects(service(files).import(request('/game/gfx/x.asm', { labels: ['empty'] })), /holds no data/)
    await assert.rejects(service(files).import(request('/game/gfx/x.asm', { labels: ['nope'] })), /has no label nope/)
    await files.writeBytes('/game/assets_src/x.aseprite', Uint8Array.of(1))
    await assert.rejects(service(files).import(request('/game/gfx/x.asm', { labels: ['full'], out: '/game/assets_src/x.aseprite' })), /already there/)
    const vga = { ...C64, presets: [{ ...C64.presets[0], key: 'vga', export: 'vga' }], exports: { vga: { encoder: 'vga_linear' } } } as unknown as GraphicsDescription
    await assert.rejects(service(files).import(request('/game/gfx/x.asm', { profile: vga, preset: 'vga', labels: ['full'] })), /not supported yet/)
  })
})

describe('PaintImportService from a TIC-80 text cart', () => {
  const TIC80: GraphicsDescription = {
    profile: 'tic80', meta: null, freeSize: null, exports: { cart: { bpp: 4, order: 'lsb', layout: { kind: 'tiles', width: 8, height: 8 }, indexOffset: 1, transparentAs: 0, wrappers: ['tic80_lua'] } },
    palettes: [{ key: 'sweetie16', label: 'Sweetie 16', fixed: false, colors: ['1a1c2c', '5d275d', 'b13e53', 'ef7d57', 'ffcd75', 'a7f070', '38b764', '257179', '29366f', '3b5dc9', '41a6f6', '73eff7', 'f4f4f4', '94b0c2', '566c86', '333c57'] }],
    presets: [
      { key: 'tile', label: 'Tile 8×8', width: 8, height: 8, pixelRatio: [1, 1], colors: { max: 16, transparent: true, slots: [] }, cell: null, export: 'cart' },
      { key: 'sprite16', label: 'Sprite 16×16', width: 16, height: 16, pixelRatio: [1, 1], colors: { max: 16, transparent: true, slots: [] }, cell: null, export: 'cart' }
    ]
  } as unknown as GraphicsDescription
  const service = (files: MemoryBytes): PaintImportService => new PaintImportService({ files, sprites: new SpriteFileService(files, ZLIB), paintProject: new PaintProjectService(files) })
  const request = (more: Partial<ImportRequest>): ImportRequest => ({ folder: '/game', file: '/game/inc/meta/meta.assets.lua', profile: TIC80, preset: 'sprite16', palette: null, labels: null, out: null, wrapper: null, colors: null, ...more })
  const row = (seed: number): string => Array.from({ length: 64 }, (_unused: unknown, at: number) => ((seed * 7 + at * 3) % 16).toString(16)).join('')
  const ids: readonly number[] = [2, 3, 18, 19, 4, 5, 20]
  const cart: string = ['-- <SPRITES>', ...ids.map((id: number) => `-- ${String(id).padStart(3, '0')}:${row(id)}`), '-- </SPRITES>', ''].join('\n')

  it('reads two 16×16 frames side by side, stores the cart and place in the sprite, and writes the same rows back', async () => {
    const files = new MemoryBytes()
    await files.writeText('/game/inc/meta/meta.assets.lua', cart)
    const outcome = await service(files).import(request({ place: 'SPRITES:0:2', frames: 2, labels: ['mouse'] }))
    if (outcome.kind !== 'done') throw new Error(outcome.kind)
    const [made] = outcome.sprites
    assert.equal(made?.path, '/game/assets_src/mouse.aseprite')
    assert.equal(made.frames, 2)
    assert.equal(made.difference, null)
    assert.equal(made.place, 'SPRITES:0:2')
    const { sprite } = await new SpriteFileService(files, ZLIB).open('/game/assets_src/mouse.aseprite')
    assert.equal(sprite.properties['warpengine.tic80.cart'], 'inc/meta/meta.assets.lua')
    assert.equal(sprite.properties['warpengine.tic80.place'], 'SPRITES:0:2')
    const place = Tic80Carts.parsePlace('SPRITES:0:2')
    if (place === null) throw new Error('place')
    const written: Map<number, string> = Tic80Carts.rows(sprite, place)
    for (const id of ids) assert.equal(written.get(id), row(id))
    assert.equal(written.get(21), '0'.repeat(64))
    assert.equal(sprite.properties['warpengine.tic80.hash'], Tic80Carts.hash(Tic80Carts.read(cart, 'SPRITES'), Tic80Carts.ids(sprite, place)))
  })

  it('refuses a text that is no place and frames that leave the bank', async () => {
    const files = new MemoryBytes()
    await files.writeText('/game/inc/meta/meta.assets.lua', cart)
    await assert.rejects(service(files).import(request({ place: 'SPRITES:9:2' })), /no TIC-80 place/)
    await assert.rejects(service(files).import(request({ place: 'SPRITES:0:14', frames: 2 })), /do not fit in the bank/)
  })
})
