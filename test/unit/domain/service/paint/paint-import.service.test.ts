import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { ExportBlocks } from '../../../../../src/domain/model/paint/export-blocks.model'
import { ExportSpecs } from '../../../../../src/domain/model/paint/export-spec.model'
import { GraphicsDecoders } from '../../../../../src/domain/model/paint/graphics-decoder.model'
import { ImportSources } from '../../../../../src/domain/model/paint/import-source.model'
import { NewSprites } from '../../../../../src/domain/model/paint/new-sprite.model'
import { PaintSettingsFiles } from '../../../../../src/domain/model/paint/paint-settings.model'
import { PixelTexts } from '../../../../../src/domain/model/paint/pixel-text.model'
import { PaintImportService } from '../../../../../src/domain/service/paint/paint-import.service'
import { SpriteExportService } from '../../../../../src/domain/service/paint/sprite-export.service'
import { SpriteFileService } from '../../../../../src/domain/service/paint/sprite-file.service'
import { ZlibCompressionRepository } from '../../../../../src/infrastructure/zlib/paint/compression.zlib-repository'
import { MemoryBytes } from '../../../fakes'
import { C64, PLUS4 } from './profiles.fixture'
import type { GraphicsDescription } from '../../../../../src/domain/model/host/graphics-description.model'
import type { C64Colors } from '../../../../../src/domain/model/paint/c64-encoder.model'
import type { ImportOutcome, ImportRequest } from '../../../../../src/domain/model/paint/paint-import.model'
import type { Sprite } from '../../../../../src/domain/model/paint/sprite.model'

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
  const family = PaintSettingsFiles.family(trip.profile.profile)
  await files.writeText('/game/we.paint.json', PaintSettingsFiles.serialize(PaintSettingsFiles.withSet({ c64: {}, plus4: {}, exports: {} }, family, 'default', trip.colors)))
  const content: string | Uint8Array = exported(trip.profile, trip.sprite, { colors: trip.colors, wrapper, name: 'art' })
  const file = `/game/gfx/art.${wrapper === 'acme' ? 'asm' : 'bin'}`
  if (typeof content === 'string') await files.writeText(file, content)
  else await files.writeBytes(file, content)
  const service = new PaintImportService({ files, sprites: new SpriteFileService(files, ZLIB), exports: new SpriteExportService(files, ZLIB) })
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

  it('a raw binary of sprites', async () => {
    await identical({ profile: C64, preset: 'sprite_hires', sprite: picture(C64, 'sprite_hires', bytes(64, 13), C64_SET), colors: C64_SET, wrapper: 'bin' })
  })
})

describe('PaintImportService', () => {
  function service(files: MemoryBytes): PaintImportService {
    return new PaintImportService({ files, sprites: new SpriteFileService(files, ZLIB), exports: new SpriteExportService(files, ZLIB) })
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

  it('reads a .prg without its load address, and says the export would write another file', async () => {
    const files = new MemoryBytes()
    await files.writeBytes('/game/gfx/hero.prg', Uint8Array.from([0x00, 0x20, ...bytes(64, 20)]))
    const outcome = await service(files).import(request('/game/gfx/hero.prg'))
    if (outcome.kind !== 'done') throw new Error(outcome.kind)
    assert.deepEqual(outcome.sprites[0]?.difference, { kind: 'extension', path: 'gfx/hero.bin' })
  })

  it('asks for the shared colors a format needs, takes given ones and keeps them', async () => {
    const files = new MemoryBytes()
    await files.writeBytes('/game/gfx/chars.bin', bytes(2048, 21))
    assert.deepEqual(await service(files).import(request('/game/gfx/chars.bin', { preset: 'charset_hires' })), { kind: 'colors', keys: ['background'], set: 'default', family: 'c64' })
    const outcome = await service(files).import(request('/game/gfx/chars.bin', { preset: 'charset_hires', colors: C64_SET }))
    assert.equal(outcome.kind, 'done')
    assert.deepEqual(PaintSettingsFiles.parse(files.text('/game/we.paint.json')).c64['default'], C64_SET)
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
