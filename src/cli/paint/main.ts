/**
 * `warpengine-paint`, WarpEngine Paint on the command line, and its composition root: it reads the project's
 * platform from `.woodpecker.yaml`, the graphics profile from the host (`--host`, `WARPENGINE_HOST`, else
 * teletypegames.org) or a file (`--platforms`), and wires the same domain services the editor uses on `node:fs`;
 * `validate` checks the project's `we.*.json` files against their schemas.
 *
 * @module
 */
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Marker } from '@/domain/model/project/marker.model'
import { PaintSettingsFiles } from '@/domain/model/paint/format/paint-settings.model'
import { DomainError } from '@/domain/model/shared/message.model'
import { PaintBatchService } from '@/domain/service/paint/export/paint-batch.service'
import { PaintExportService } from '@/domain/service/paint/export/paint-export.service'
import { PaintImportService } from '@/domain/service/paint/import/paint-import.service'
import { PaintEditService } from '@/domain/service/paint/editor/paint-edit.service'
import { PaintMigrationService } from '@/domain/service/paint/import/paint-migration.service'
import { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'
import { HttpBuildRepository } from '@/infrastructure/http/host/build.http-repository'
import { WarpEngineHttpClient } from '@/infrastructure/http/shared/warp-engine.http-client'
import { NodeFileSystemRepository } from '@/infrastructure/node/project/file-system.node-repository'
import { OverlayFileSystemRepository } from '@/infrastructure/node/project/overlay.file-system-repository'
import { ZlibCompressionRepository } from '@/infrastructure/zlib/paint/compression.zlib-repository'
import { WeFileValidationService } from '@/domain/service/project/we-file-validation.service'
import { SpriteReshape } from '@/domain/model/paint/editor/sprite-reshape.model'
import { CliArgsParser } from '@/cli/paint/cli-args'
import { EditCli } from '@/cli/paint/edit.cli'
import { EXIT, PaintCli } from '@/cli/paint/paint.cli'
import { ValidateCli } from '@/cli/paint/validate.cli'
import type { GraphicsDescription } from '@/domain/model/host/graphics-description.model'
import type { ImportRequest } from '@/domain/model/paint/import/paint-import.model'
import type { PlatformDescription } from '@/domain/model/host/platform-description.model'
import type { FileSystemRepository } from '@/domain/repository/project/file-system.repository'
import type { CliArgs } from '@/cli/paint/cli-args'
import type { SpriteSource } from '@/domain/service/paint/export/paint-batch.service'

const USAGE = `warpengine-paint: WarpEngine Paint without the editor

  warpengine-paint export [sprite.aseprite …]   export the sprites (all of the project by default)
  warpengine-paint check                         fail when an export is not what Paint writes from its source
  warpengine-paint new <sprite.aseprite> --preset <key> [--palette <key>|image]
                   [--pixels <art.txt> | --png <image.png>] [--set warpengine.<key>=<value> …]
  warpengine-paint edit <sprite.aseprite> [--remove-background [--tolerance <0-255>]] [--trim]
                   [--resize <W>x<H>|<n>%] [--canvas <W>x<H>[:<anchor>]]
                                                 edit the sprite file, in this order: the background color
                                                 (its top-left pixel's) flooded away from the edges, the canvas
                                                 cut to the content, every cel resized by the nearest pixel, the
                                                 canvas cut or widened around an anchor (top-left, top, …, center)
  warpengine-paint import <file> --preset <key> [--label <label>] [--out <sprite.aseprite>]
                   [--wrapper acme|c|bin] [--colors background=<n>,d022=<n>,…] [--palette <key>]
                   [--place SPRITES|TILES:<bank>:<first tile> [--frames <n>]]
                                                 a new sprite from a game's graphics data (gfx/*.asm, .bin, .prg,
                                                 or a TIC-80 text cart's tiles at a place, frames side by side)
  warpengine-paint presets                       the platform's presets and palettes
  warpengine-paint migrate [folder]              move .warpengine/paint.json and the sprites' export settings
                                                 into we.paint.json (needs no host)
  warpengine-paint validate                      check the project's we.*.json files against their schemas
                                                 (we.metadata.json against the host's schema of the platform)

options: --project <folder> (default: .)  --platform <name> (default: .woodpecker.yaml)
         --host <url> (default: $WARPENGINE_HOST or https://teletypegames.org)  --platforms <platforms.json>
text pixel art: one character a pixel, "." see-through, 0-9 a-z A-Z the palette's colors, "---" the next frame`

function batchOn(files: FileSystemRepository): PaintBatchService {
  const compression: ZlibCompressionRepository = new ZlibCompressionRepository()
  return new PaintBatchService({ files: new SpriteFileService(files, compression), paintProject: new PaintProjectService(files), paint: new PaintExportService(files, compression) })
}

function importOn(files: FileSystemRepository): PaintImportService {
  const compression: ZlibCompressionRepository = new ZlibCompressionRepository()
  return new PaintImportService({ files, sprites: new SpriteFileService(files, compression), paintProject: new PaintProjectService(files) })
}

function migrationOn(files: FileSystemRepository): PaintMigrationService {
  const compression: ZlibCompressionRepository = new ZlibCompressionRepository()
  return new PaintMigrationService({ files: new SpriteFileService(files, compression), paintProject: new PaintProjectService(files) })
}

async function platformOf(args: CliArgs, folder: string): Promise<string> {
  const marker: string = await readFile(join(folder, '.woodpecker.yaml'), 'utf8').catch(() => '')
  const platform: string | null = CliArgsParser.option(args, 'platform') ?? Marker.parse(marker).platform
  if (platform === null) throw new Error('No platform: the project has no .woodpecker.yaml with a platform: line (or give --platform).')
  return platform
}

function hostOf(args: CliArgs): string {
  return CliArgsParser.option(args, 'host') ?? process.env['WARPENGINE_HOST'] ?? 'https://teletypegames.org'
}

async function validate(args: CliArgs, out: (line: string) => void): Promise<number> {
  const folder: string = resolve(CliArgsParser.option(args, 'project') ?? '.')
  const platform: string | null = await platformOf(args, folder).catch(() => null)
  const service: WeFileValidationService = new WeFileValidationService(new NodeFileSystemRepository(), new HttpBuildRepository(new WarpEngineHttpClient(hostOf(args))))
  return ValidateCli.report(await service.validate({ folder, platform }), out)
}

async function descriptions(args: CliArgs): Promise<PlatformDescription[]> {
  const file: string | null = CliArgsParser.option(args, 'platforms')
  if (file !== null) return (JSON.parse(await readFile(file, 'utf8')) as { platforms: PlatformDescription[] }).platforms
  return new HttpBuildRepository(new WarpEngineHttpClient(hostOf(args))).platforms()
}

async function profileOf(args: CliArgs, folder: string): Promise<GraphicsDescription> {
  const platform: string = await platformOf(args, folder)
  const graphics: GraphicsDescription | null | undefined = (await descriptions(args)).find((description: PlatformDescription) => description.name === platform)?.graphics
  if (graphics === null || graphics === undefined) throw new Error(`WarpEngine Paint is not available for the ${platform} platform.`)
  return graphics
}

async function source(args: CliArgs, folder: string): Promise<SpriteSource> {
  const [pixels, png] = [CliArgsParser.option(args, 'pixels'), CliArgsParser.option(args, 'png')]
  if (pixels !== null) return { kind: 'text', text: await readFile(resolve(folder, pixels), 'utf8') }
  return png === null ? { kind: 'blank' } : { kind: 'png', path: resolve(folder, png) }
}

async function run(args: CliArgs): Promise<number> {
  const out = (line: string): void => { console.log(line) }
  if (args.command === 'validate') return validate(args, out)
  if (args.command === 'migrate') return PaintCli.migrate(migrationOn(new NodeFileSystemRepository()), resolve(args.args[0] ?? CliArgsParser.option(args, 'project') ?? '.'), out)
  const folder: string = resolve(CliArgsParser.option(args, 'project') ?? '.')
  const profile: GraphicsDescription = await profileOf(args, folder)
  return onProject(args, { cli: new PaintCli({ folder, profile, out }), folder, profile, disk: new NodeFileSystemRepository() })
}

async function onProject(args: CliArgs, on: Command): Promise<number> {
  if (args.command === 'export') return on.cli.export(batchOn(on.disk), args.args)
  if (args.command === 'check') {
    const overlay: OverlayFileSystemRepository = new OverlayFileSystemRepository(on.disk)
    return on.cli.check(batchOn(overlay), async () => overlay.changes())
  }
  if (args.command === 'import') return importFile(args, on)
  if (args.command === 'edit') return edit(args, on)
  return args.command === 'presets' ? on.cli.presets() : create(args, on)
}

async function importFile(args: CliArgs, on: Command): Promise<number> {
  const [file] = args.args
  const preset: string | null = CliArgsParser.option(args, 'preset')
  if (file === undefined || preset === null) throw new Error(USAGE)
  const [label, out] = [CliArgsParser.option(args, 'label'), CliArgsParser.option(args, 'out')]
  const request: ImportRequest = {
    folder: on.folder, file: resolve(on.folder, file), profile: on.profile, preset, palette: CliArgsParser.option(args, 'palette'),
    labels: label === null ? null : [label], out: out === null ? null : resolve(on.folder, out), wrapper: CliArgsParser.option(args, 'wrapper'), colors: CliArgsParser.colors(args, PaintSettingsFiles.limit(on.profile)),
    place: CliArgsParser.option(args, 'place'), frames: framesOf(args)
  }
  return on.cli.import(importOn(on.disk), request)
}

function framesOf(args: CliArgs): number | null {
  const text: string | null = CliArgsParser.option(args, 'frames')
  if (text === null) return null
  if (!/^[1-9]\d*$/.test(text)) throw new Error(`--frames takes a whole number from 1, not ${text}.`)
  return Number(text)
}

async function edit(args: CliArgs, on: Command): Promise<number> {
  const [path] = args.args
  if (path === undefined) throw new Error(USAGE)
  const service: PaintEditService = new PaintEditService(new SpriteFileService(on.disk, new ZlibCompressionRepository()))
  return EditCli.run(service, { path: resolve(on.folder, path), name: path, plan: EditCli.plan(args, SpriteReshape.TOLERANCE), limit: on.profile.freeSize }, (line: string) => { console.log(line) })
}

async function create(args: CliArgs, on: Command): Promise<number> {
  const [path] = args.args
  const preset: string | null = CliArgsParser.option(args, 'preset')
  if (args.command !== 'new' || path === undefined || preset === null) throw new Error(USAGE)
  return on.cli.create(batchOn(on.disk), { path: resolve(on.folder, path), folder: on.folder, profile: on.profile, preset, palette: CliArgsParser.option(args, 'palette'), source: await source(args, on.folder), properties: CliArgsParser.properties(args) })
}

/** What a command of a project runs with. */
interface Command {
  readonly cli: PaintCli
  readonly folder: string
  readonly profile: GraphicsDescription
  readonly disk: NodeFileSystemRepository
}

async function main(): Promise<void> {
  const args: CliArgs = CliArgsParser.parse(process.argv.slice(2))
  if (args.command === 'help' || args.options.has('help')) {
    console.log(USAGE)
    return
  }
  try {
    process.exitCode = await run(args)
  } catch (error: unknown) {
    console.error(error instanceof DomainError || error instanceof Error ? error.message : String(error))
    process.exitCode = EXIT.error
  }
}

void main()
