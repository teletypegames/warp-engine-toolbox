/**
 * The import's choice of decoder: the export description of the host's profile picks the inverse of the encoder
 * that writes it (the same choice the export makes), so the Toolbox has no platform branches of its own.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { C64CellsDecoder } from '@/domain/model/paint/platform/commodore/c64-cells-decoder.model'
import { C64Decoder } from '@/domain/model/paint/platform/commodore/c64-decoder.model'
import { C64ScreensDecoder } from '@/domain/model/paint/platform/commodore/c64-screens-decoder.model'
import { C64Encoder } from '@/domain/model/paint/platform/commodore/c64-encoder.model'
import { Plus4Decoder } from '@/domain/model/paint/platform/commodore/plus4-decoder.model'
import type { DecodeJob } from '@/domain/model/paint/platform/commodore/c64-decoder.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'
import type { ScreenOptions } from '@/domain/model/paint/platform/commodore/c64-screen-set.model'

const ENCODERS: ReadonlyMap<string, (job: DecodeJob) => PixelImage[]> = new Map<string, (job: DecodeJob) => PixelImage[]>([
  ['tilemap', (job: DecodeJob): PixelImage[] => [C64Decoder.charscreen(job)]],
  ['ted_attributes', (job: DecodeJob): PixelImage[] => [Plus4Decoder.bitmap(job)]],
  ['cell_attributes', (job: DecodeJob): PixelImage[] => [C64Decoder.bitmap(job)]],
  ['cell_dictionary', (job: DecodeJob): PixelImage[] => [C64CellsDecoder.packed(job)]],
  ['cell_figure', (job: DecodeJob): PixelImage[] => [C64CellsDecoder.figure(job)]],
  ['screen_set', (job: DecodeJob): PixelImage[] => C64ScreensDecoder.decode(job)]
])

/** Reads exported data back into pictures. */
export class GraphicsDecoders {
  /**
   * Reads data as the export of a preset would have written it.
   *
   * @param job - The data, the export, the shared colors and the preset's canvas.
   * @returns The frames (one, except for hardware sprites).
   * @throws {@link domain/model/shared/message.model!DomainError} When the export has no import yet (TIC-80, PNG, DOS), or the data does not fit the format.
   */
  public static decode(job: DecodeJob): PixelImage[] {
    const spec = job.spec
    const encoder: ((job: DecodeJob) => PixelImage[]) | undefined = ENCODERS.get(spec.encoder ?? '')
    if (encoder !== undefined) return encoder(job)
    if (spec.encoder === null && spec.format === null && !spec.wrappers.includes('tic80_lua')) {
      if (spec.layout.kind === 'tiles') return [C64Decoder.charset(job)]
      if (C64Encoder.isSprite(spec)) return C64Decoder.sprites(job)
    }
    throw new DomainError(msg('Importing this format is not supported yet.'))
  }

  /**
   * The settings a screen set's export entry needs to write decoded data back the same: its bands, its row colors,
   * stable codes (the data as the current export) and its color and map forms.
   *
   * @param job - The data and the preset's canvas.
   * @returns The settings, or `null` for any other export.
   * @throws {@link domain/model/shared/message.model!DomainError} When the data is not a screen set.
   */
  public static screen(job: DecodeJob): ScreenOptions | null {
    return job.spec.encoder === 'screen_set' ? C64ScreensDecoder.options(job.bytes, job.size.width / 4) : null
  }

  /**
   * How many tiles the export of decoded data writes, when that is fewer than the canvas {@link GraphicsDecoders.decode}
   * made holds (a character set that does not fill its last row).
   *
   * @param job - The data, the export and the preset's canvas.
   * @returns The number of tiles to keep as the export's `count`, or `null` for all of them.
   */
  public static count(job: DecodeJob): number | null {
    const spec = job.spec
    return spec.encoder === null && spec.format === null && spec.layout.kind === 'tiles' ? C64Decoder.charCount(job) : null
  }
}
