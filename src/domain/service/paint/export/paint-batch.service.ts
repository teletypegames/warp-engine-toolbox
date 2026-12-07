/**
 * WarpEngine Paint without the editor: every sprite of a project exported with its stored answers, and new sprites
 * made from a profile preset, from text pixel art or from a PNG. The command line runs it; it asks nothing.
 *
 * @module
 */
import { ImagePalettes } from '@/domain/model/paint/sprite/image-palette.model'
import { NewSprites } from '@/domain/model/paint/sprite/new-sprite.model'
import { PaintExportEntries } from '@/domain/model/paint/format/paint-export-entry.model'
import { PixelTexts } from '@/domain/model/paint/sprite/pixel-text.model'
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { FilePath } from '@/domain/model/shared/path.model'
import type { AsepriteFile } from '@/domain/model/paint/file/aseprite-reader.model'
import type { GraphicsDescription, GraphicsPaletteDescription, GraphicsPresetDescription } from '@/domain/model/host/graphics-description.model'
import type { ExportOutcome } from '@/domain/model/paint/export/paint-export.model'
import type { PaintExportEntry } from '@/domain/model/paint/format/paint-export-entry.model'
import type { Sprite, SpriteProperty } from '@/domain/model/paint/sprite/sprite.model'
import type { PaintExportService } from '@/domain/service/paint/export/paint-export.service'
import type { PaintProjectService } from '@/domain/service/paint/format/paint-project.service'
import type { SpriteFileService } from '@/domain/service/paint/file/sprite-file.service'

/** What {@link PaintBatchService} works with. */
export interface PaintBatchDependencies {
  /** Opens and saves the sprite files. */
  readonly files: SpriteFileService
  /** Finds the project's sprites. */
  readonly paintProject: PaintProjectService
  /** Exports one sprite. */
  readonly paint: PaintExportService
}

/** One sprite's export in a batch. */
export interface BatchItem {
  /** The sprite's file. */
  readonly path: string
  /** What its export did. */
  readonly outcome: ExportOutcome
}

/** Where a new sprite's pixels come from. */
export type SpriteSource =
  | {
    /** An empty canvas of the preset's size. */
    readonly kind: 'blank'
  }
  | {
    /** Text pixel art. */
    readonly kind: 'text'
    /** The pixel art. */
    readonly text: string
  }
  | {
    /** A PNG, the whole image as one frame. */
    readonly kind: 'png'
    /** The PNG's absolute path. */
    readonly path: string
  }

/** A new sprite to make. */
export interface NewSpriteRequest {
  /** The `.aseprite` file to write. */
  readonly path: string
  /** The project folder (its `we.paint.json` keeps the export answers). */
  readonly folder: string
  /** The platform's graphics profile. */
  readonly profile: GraphicsDescription
  /** The preset's key (`free` for any size on a profile with a free size). */
  readonly preset: string
  /** The palette's key, `image` for the PNG's own colors (at most 255), or `null` for the profile's first. */
  readonly palette: string | null
  /** Where the pixels come from: an empty canvas, text pixel art ({@link domain/model/paint/sprite/pixel-text.model!PixelTexts}) or a PNG (its colors taken to the nearest of the palette). */
  readonly source: SpriteSource
  /** Properties to store (`warpengine.*` answers: export path, wrapper, TIC-80 place, …). */
  readonly properties: Readonly<Record<string, SpriteProperty>>
}

/** Runs Paint's exports and makes sprites without the editor. */
export class PaintBatchService {
  /**
   * Creates the service.
   *
   * @param deps - The sprite files, the export writers and the export.
   */
  public constructor(private readonly deps: PaintBatchDependencies) {}

  /**
   * Exports sprites with their stored answers; a sprite whose answers changed (a new hash, a default path) is saved.
   *
   * @param folder - The project folder.
   * @param profile - The platform's graphics profile.
   * @param paths - The sprites, or `null` for every `.aseprite` and `.ase` of the project.
   * @param check - `true` for a check: a project without `we.paint.json` keeps its export settings in the sprites.
   * @returns Every sprite with its outcome, in path order.
   * @throws {@link domain/model/shared/message.model!DomainError} When a sprite cannot be read or does not fit its format.
   */
  public async exportAll(folder: string, profile: GraphicsDescription, paths: readonly string[] | null, check: boolean = false): Promise<BatchItem[]> {
    const items: BatchItem[] = []
    for (const path of paths ?? await this.deps.paintProject.sprites(folder)) {
      const file: AsepriteFile = await this.deps.files.open(path)
      const outcome: ExportOutcome = await this.deps.paint.export({ sprite: file.sprite, path, folder, profile, force: false, check })
      if (outcome.kind === 'done' && JSON.stringify(outcome.properties) !== JSON.stringify(file.sprite.properties)) {
        await this.deps.files.save(path, { ...file.sprite, properties: { ...outcome.properties } }, file.depth)
      }
      items.push({ path, outcome })
    }
    return items
  }

  /**
   * The entries of the project's `we.paint.json` whose source file is not there (renamed, moved or deleted outside
   * the editor).
   *
   * @param folder - The project folder.
   * @returns Their keys, sorted.
   */
  public async orphans(folder: string): Promise<string[]> {
    const found: string[] = []
    for (const key of Object.keys((await this.deps.paintProject.settings(folder)).exports).sort()) {
      if (!(await this.deps.paintProject.exists(FilePath.join(folder, key)))) found.push(key)
    }
    return found
  }

  /**
   * Makes a sprite from a preset of the profile, empty or with pixels from text pixel art or a PNG, and writes it;
   * the `warpengine.export.*` answers go into the project's `we.paint.json`, the others into the sprite.
   *
   * @param request - The file, the profile, the preset, the palette, the pixels and the answers to store.
   * @throws {@link domain/model/shared/message.model!DomainError} When the preset or the palette is not the profile's (or `image` without a PNG, or a PNG of more than 255 colors), or the pixel art is not valid.
   */
  public async create(request: NewSpriteRequest): Promise<void> {
    const preset: GraphicsPresetDescription = PaintBatchService.preset(request)
    const palette: GraphicsPaletteDescription = await this.paletteOf(request)
    const blank: Sprite = NewSprites.fromPreset({ profile: request.profile.profile, preset, palette })
    const sprite: Sprite = await this.pixels(blank, request.source, request.preset !== 'free')
    await this.deps.files.save(request.path, { ...sprite, properties: { ...sprite.properties, ...PaintExportEntries.without(request.properties) } })
    const entry: PaintExportEntry = PaintExportEntries.of(request.properties)
    if (Object.keys(entry).length > 0) await this.deps.paintProject.saveExport(request.folder, PaintExportEntries.key(request.folder, request.path), entry)
  }

  private async paletteOf(request: NewSpriteRequest): Promise<GraphicsPaletteDescription> {
    if (request.palette !== ImagePalettes.KEY) return PaintBatchService.palette(request)
    if (request.source.kind !== 'png') throw new DomainError(msg('The palette "image" takes its colors from a PNG: give one with --png.'))
    return ImagePalettes.of((await this.deps.files.readPng(request.source.path)).rgba, FilePath.basename(request.source.path))
  }

  private async pixels(blank: Sprite, source: SpriteSource, fixedSize: boolean): Promise<Sprite> {
    if (source.kind === 'blank') return blank
    if (source.kind === 'text') return PixelTexts.fill(blank, PixelTexts.parse(source.text), fixedSize)
    const imported: Sprite = (await this.deps.files.importImage(source.path, { width: 0, height: 0, offsetX: 0, offsetY: 0, spacing: 0 }, blank.palette, 'none')).sprite
    return { ...blank, width: imported.width, height: imported.height, frames: imported.frames, cels: imported.cels }
  }

  private static preset(request: NewSpriteRequest): GraphicsPresetDescription {
    const found: GraphicsPresetDescription | undefined = request.profile.presets.find((preset: GraphicsPresetDescription) => preset.key === request.preset)
    if (found !== undefined) return found
    if (request.preset === 'free' && request.profile.freeSize !== null) return NewSprites.freePreset(16, 16, request.profile.presets[0]?.export ?? 'sheet')
    const known: string = request.profile.presets.map((preset: GraphicsPresetDescription) => preset.key).join(', ')
    throw new DomainError(msg('The {0} profile has no preset {1} (it has {2}).', request.profile.profile, request.preset, known))
  }

  private static palette(request: NewSpriteRequest): GraphicsPaletteDescription {
    const wanted: string = request.palette ?? request.profile.palettes[0]?.key ?? ''
    const found: GraphicsPaletteDescription | undefined = request.profile.palettes.find((palette: GraphicsPaletteDescription) => palette.key === wanted)
    if (found === undefined) throw new DomainError(msg('The {0} profile has no palette {1}.', request.profile.profile, wanted))
    return found
  }
}
