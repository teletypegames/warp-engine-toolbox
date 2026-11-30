/**
 * The files of WarpEngine Paint: reading and writing indexed Aseprite files, converting a true-color one into a new
 * indexed file next to it (never over it), and reading and writing PNG.
 *
 * @module
 */
import { AsepriteReader } from '../../model/paint/aseprite-reader.model'
import { AsepriteWriter } from '../../model/paint/aseprite-writer.model'
import { ColorConversion } from '../../model/paint/color-conversion.model'
import { OwnColors } from '../../model/paint/own-colors.model'
import { PngReader } from '../../model/paint/png-reader.model'
import { PngWriter } from '../../model/paint/png-writer.model'
import { FilePath } from '../../model/shared/path.model'
import { DomainError, msg } from '../../model/shared/message.model'
import { PaletteFormats } from '../../model/paint/palette-formats.model'
import type { PaletteColor } from '../../model/paint/palette.model'
import { GifWriter } from '../../model/paint/gif-writer.model'
import { Dithering } from '../../model/paint/dithering.model'
import type { DitherMode } from '../../model/paint/dithering.model'
import type { CellRule } from '../../model/paint/cell-check.model'
import { SpriteSheets } from '../../model/paint/sprite-sheet.model'
import type { GifJob } from '../../model/paint/gif-writer.model'
import type { SheetLayout } from '../../model/paint/sprite-sheet.model'
import type { RgbaImage } from '../../model/paint/indexed-image.model'
import type { AsepriteFile } from '../../model/paint/aseprite-reader.model'
import type { AsepriteDepth } from '../../model/paint/aseprite-header.model'
import type { ConvertedSprite } from '../../model/paint/color-conversion.model'
import type { Zlib } from '../../model/paint/compression.model'
import type { IndexedImage } from '../../model/paint/indexed-image.model'
import type { Palette } from '../../model/paint/palette.model'
import type { PngImage } from '../../model/paint/png-reader.model'
import type { Sprite, TrueColorSprite } from '../../model/paint/sprite.model'
import type { CompressionRepository } from '../../repository/paint/compression.repository'
import type { FileSystemRepository } from '../../repository/project/file-system.repository'

/** Reads, writes and converts the image files of Paint. */
export class SpriteFileService {
  private readonly zlib: Zlib

  /**
   * Creates the service.
   *
   * @param files - Reads and writes the files of the workspace.
   * @param compression - The zlib of the image data.
   */
  public constructor(private readonly files: FileSystemRepository, compression: CompressionRepository) {
    this.zlib = {
      deflate: (bytes: Uint8Array): Uint8Array => compression.deflate(bytes),
      inflate: (bytes: Uint8Array): Uint8Array => compression.inflate(bytes)
    }
  }

  /**
   * Reads an Aseprite file.
   *
   * @param path - The absolute path of the `.aseprite` or `.ase` file.
   * @returns The sprite to edit (an RGBA or grayscale file indexed on its own colors, its depth kept for the save), or
   * the true-color sprite to convert when it uses more colors than a palette holds, with what a save would not keep.
   * @throws {@link domain/model/shared/message.model!DomainError} When the file is not an Aseprite file Paint can read; any error of reading the file.
   */
  public async open(path: string): Promise<AsepriteFile> {
    const file: AsepriteFile = AsepriteReader.read(await this.files.readBytes(path), this.zlib.inflate)
    if (file.kind === 'indexed') return file
    const own: Sprite | null = OwnColors.sprite(file.sprite)
    return own === null ? file : { kind: 'indexed', sprite: own, depth: file.depth, warnings: file.warnings }
  }

  /**
   * Writes a sprite as an Aseprite file, replacing the file.
   *
   * @param path - The absolute path.
   * @param sprite - The sprite.
   * @param depth - The color depth: 8 indexed, 32 RGBA or 16 grayscale (a true-color file stays true-color).
   */
  public async save(path: string, sprite: Sprite, depth: AsepriteDepth = 8): Promise<void> {
    await this.files.writeBytes(path, AsepriteWriter.write(sprite, this.zlib.deflate, depth))
  }

  /**
   * Converts a true-color sprite to a palette.
   *
   * @param sprite - The true-color sprite.
   * @param palette - The palette, its entry 0 transparent.
   * @returns The indexed sprite and how many pixels changed color.
   */
  public convert(sprite: TrueColorSprite, palette: Palette): ConvertedSprite {
    return ColorConversion.sprite(sprite, palette)
  }

  /**
   * Writes a converted sprite into a new file next to the original: `<name>.indexed.aseprite`, or
   * `<name>.indexed-2.aseprite` and on when that exists. The original is never written.
   *
   * @param original - The absolute path of the true-color file.
   * @param sprite - The converted sprite.
   * @returns The absolute path of the new file.
   */
  public async saveConverted(original: string, sprite: Sprite): Promise<string> {
    const path: string = await this.freePath(original)
    await this.save(path, sprite)
    return path
  }

  /**
   * Reads a PNG.
   *
   * @param path - The absolute path.
   * @returns The pixels in RGBA, and the indexes and palette of an indexed PNG.
   * @throws {@link domain/model/shared/message.model!DomainError} When the file is not a PNG Paint can read; any error of reading the file.
   */
  public async readPng(path: string): Promise<PngImage> {
    return PngReader.read(await this.files.readBytes(path), this.zlib.inflate)
  }

  /**
   * Writes an indexed PNG, replacing the file.
   *
   * @param path - The absolute path.
   * @param image - The palette indexes.
   * @param palette - The palette.
   */
  public async writePng(path: string, image: IndexedImage, palette: Palette): Promise<void> {
    await this.files.writeBytes(path, PngWriter.indexed(image, palette, this.zlib.deflate))
  }

  /**
   * Reads a PNG and converts it into an indexed sprite: one frame, or one frame per non-empty cell of a sprite sheet.
   *
   * @param path - The PNG's absolute path.
   * @param layout - How the sheet is cut (cell size 0: the whole image).
   * @param palette - The palette to convert to.
   * @param dither - None (nearest color), ordered or error diffusion.
   * @returns The sprite and how many pixels changed color.
   * @throws {@link domain/model/shared/message.model!DomainError} When the file is no PNG Paint reads, or no cell has a pixel.
   */
  public async importImage(path: string, layout: SheetLayout, palette: Palette, dither: DitherMode): Promise<ConvertedSprite> {
    const frames: RgbaImage[] = SpriteSheets.slice((await this.readPng(path)).rgba, layout)
    if (frames.length === 0) throw new DomainError(msg('No cell of {0} has a pixel.', FilePath.basename(path)))
    const converted: ConvertedSprite = ColorConversion.sprite(SpriteSheets.sprite(frames), palette)
    if (dither === 'none') return converted
    const images: IndexedImage[] = frames.map((frame: RgbaImage) => Dithering.image(frame, palette, dither))
    return { sprite: { ...converted.sprite, cels: [images.map((image: IndexedImage) => ({ kind: 'image' as const, opacity: 255, image }))] }, changedPixels: converted.changedPixels }
  }

  /**
   * Reduces every cel's cells to the colors a cell-based mode allows.
   *
   * @param sprite - The sprite, changed.
   * @param rule - The cell rule.
   * @returns How many pixels changed.
   */
  public reduceCells(sprite: Sprite, rule: CellRule): number {
    return sprite.cels.flat().reduce((sum: number, cel) => sum + (cel?.kind === 'image' ? Dithering.reduce(cel.image, rule, sprite.palette) : 0), 0)
  }

  /**
   * Writes an animated GIF of a sprite.
   *
   * @param path - The absolute path.
   * @param sprite - The sprite.
   * @param job - The frames in playing order and the zoom.
   */
  public async writeGif(path: string, sprite: Sprite, job: GifJob): Promise<void> {
    await this.files.writeBytes(path, GifWriter.write(sprite, job))
  }

  /**
   * Reads a palette file (JASC `.pal`, GIMP `.gpl`, Lospec `.hex`).
   *
   * @param path - The absolute path.
   * @returns The colors.
   * @throws {@link domain/model/shared/message.model!DomainError} When the file is no palette Paint reads, or has no color.
   */
  public async readPalette(path: string): Promise<PaletteColor[]> {
    const text: string | null = await this.files.readText(path)
    if (text === null) throw new DomainError(msg('{0} cannot be read.', path))
    return PaletteFormats.read(text, PaletteFormats.of(path))
  }

  /**
   * Writes a palette file in the format its extension names.
   *
   * @param path - The absolute path.
   * @param colors - The colors.
   * @throws {@link domain/model/shared/message.model!DomainError} For an extension that is no palette format.
   */
  public async writePalette(path: string, colors: readonly PaletteColor[]): Promise<void> {
    await this.files.writeText(path, PaletteFormats.write(colors, PaletteFormats.of(path)))
  }

  /**
   * Reads an image file as it is (a reference image).
   *
   * @param path - The absolute path.
   * @returns The bytes.
   */
  public async readImage(path: string): Promise<Uint8Array> {
    return this.files.readBytes(path)
  }

  private async freePath(original: string): Promise<string> {
    const folder: string = FilePath.dirname(original)
    const stem: string = FilePath.basename(original).replace(/\.[^.]+$/, '')
    for (let attempt = 1; ; attempt++) {
      const path: string = FilePath.join(folder, `${stem}.indexed${attempt === 1 ? '' : `-${String(attempt)}`}.aseprite`)
      if (!(await this.files.exists(path))) return path
    }
  }
}
