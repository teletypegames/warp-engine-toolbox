/**
 * The files of WarpEngine Paint: reading and writing indexed Aseprite files, converting a true-color one into a new
 * indexed file next to it (never over it), and reading and writing PNG.
 *
 * @module
 */
import { AsepriteReader } from '../../model/paint/aseprite-reader.model'
import { AsepriteWriter } from '../../model/paint/aseprite-writer.model'
import { ColorConversion } from '../../model/paint/color-conversion.model'
import { PngReader } from '../../model/paint/png-reader.model'
import { PngWriter } from '../../model/paint/png-writer.model'
import { FilePath } from '../../model/shared/path.model'
import { DomainError, msg } from '../../model/shared/message.model'
import { PaletteFormats } from '../../model/paint/palette-formats.model'
import type { PaletteColor } from '../../model/paint/palette.model'
import type { AsepriteFile } from '../../model/paint/aseprite-reader.model'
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
   * @returns The indexed sprite to edit, or the true-color sprite to convert, with what a save would not keep.
   * @throws {@link domain/model/shared/message.model!DomainError} When the file is not an Aseprite file Paint can read; any error of reading the file.
   */
  public async open(path: string): Promise<AsepriteFile> {
    return AsepriteReader.read(await this.files.readBytes(path), this.zlib.inflate)
  }

  /**
   * Writes a sprite as an indexed Aseprite file, replacing the file.
   *
   * @param path - The absolute path.
   * @param sprite - The sprite.
   */
  public async save(path: string, sprite: Sprite): Promise<void> {
    await this.files.writeBytes(path, AsepriteWriter.write(sprite, this.zlib.deflate))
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
    const stem: string = FilePath.basename(original).replace(/\.(aseprite|ase)$/i, '')
    for (let attempt = 1; ; attempt++) {
      const path: string = FilePath.join(folder, `${stem}.indexed${attempt === 1 ? '' : `-${String(attempt)}`}.aseprite`)
      if (!(await this.files.exists(path))) return path
    }
  }
}
