/**
 * The palette files WarpEngine Paint reads and writes: JASC `.pal` (Paint Shop Pro), GIMP `.gpl` and Lospec `.hex`.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { Palettes } from '@/domain/model/paint/sprite/palette.model'
import type { PaletteColor } from '@/domain/model/paint/sprite/palette.model'

/** The palette file formats, by extension. */
export type PaletteFormat = 'pal' | 'gpl' | 'hex'

/** Reads and writes palette files. */
export class PaletteFormats {
  /**
   * The format of a file name.
   *
   * @param name - The file name.
   * @returns The format.
   * @throws {@link domain/model/shared/message.model!DomainError} For any other extension.
   */
  public static of(name: string): PaletteFormat {
    const extension: string = name.slice(name.lastIndexOf('.') + 1).toLowerCase()
    if (extension === 'pal' || extension === 'gpl' || extension === 'hex') return extension
    throw new DomainError(msg('{0} is not a palette file Paint reads (.pal, .gpl, .hex).', name))
  }

  /**
   * Reads the colors of a palette file.
   *
   * @param text - The file's text.
   * @param format - Its format.
   * @returns The colors, opaque.
   * @throws {@link domain/model/shared/message.model!DomainError} When the file has no color.
   */
  public static read(text: string, format: PaletteFormat): PaletteColor[] {
    const lines: string[] = text.split(/\r?\n/).map((line: string) => line.trim())
    const colors: PaletteColor[] = format === 'hex' ? PaletteFormats.hexLines(lines) : PaletteFormats.rgbLines(lines, format)
    if (colors.length === 0) throw new DomainError(msg('The palette file has no color.'))
    return colors.slice(0, Palettes.MAX_COLORS)
  }

  /**
   * Writes colors as a palette file.
   *
   * @param colors - The colors (alpha is not written: none of the formats has it).
   * @param format - The format.
   * @returns The file's text.
   */
  public static write(colors: readonly PaletteColor[], format: PaletteFormat): string {
    const rgb = (color: PaletteColor): string => `${String(color.red)} ${String(color.green)} ${String(color.blue)}`
    if (format === 'hex') return `${colors.map((color: PaletteColor) => Palettes.hex({ ...color, alpha: 255 })).join('\n')}\n`
    if (format === 'pal') return `JASC-PAL\n0100\n${String(colors.length)}\n${colors.map(rgb).join('\n')}\n`
    return `GIMP Palette\nName: WarpEngine Paint\nColumns: 16\n#\n${colors.map((color: PaletteColor, index: number) => `${rgb(color)}\t#${String(index)}`).join('\n')}\n`
  }

  private static hexLines(lines: readonly string[]): PaletteColor[] {
    return lines.filter((line: string) => /^#?[0-9a-f]{6}$/i.test(line)).map((line: string) => Palettes.parseHex(line))
  }

  private static rgbLines(lines: readonly string[], format: PaletteFormat): PaletteColor[] {
    const body: readonly string[] = format === 'pal' ? lines.slice(3) : lines.filter((line: string) => !/^(GIMP Palette|Name:|Columns:|#)/.test(line))
    return body.flatMap((line: string) => {
      const [red, green, blue] = line.split(/\s+/).slice(0, 3).map(Number)
      const valid: boolean = [red, green, blue].every((value: number | undefined) => value !== undefined && Number.isInteger(value) && value >= 0 && value <= 255)
      return valid ? [{ red: red ?? 0, green: green ?? 0, blue: blue ?? 0, alpha: 255 }] : []
    })
  }
}
