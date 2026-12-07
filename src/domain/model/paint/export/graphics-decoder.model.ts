/**
 * The import's choice of decoder: the export description of the host's profile picks the codec whose encoder writes
 * it (the same choice the export makes, through {@link domain/model/paint/export/paint-platforms.model!PaintPlatforms}),
 * so the import has no platform branches of its own.
 *
 * @module
 */
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { PaintPlatforms } from '@/domain/model/paint/export/paint-platforms.model'
import type { DecodeJob, PaintCodec, ScreenOptions } from '@/domain/model/paint/format/paint-codec.model'
import type { PixelImage } from '@/domain/model/paint/sprite/pixel-image.model'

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
    const decode: ((job: DecodeJob) => PixelImage[]) | undefined = PaintPlatforms.codec(job.spec)?.decode
    if (decode === undefined) throw new DomainError(msg('Importing this format is not supported yet.'))
    return decode(job)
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
    const codec: PaintCodec | null = PaintPlatforms.codec(job.spec)
    return codec?.screen === undefined ? null : codec.screen(job)
  }

  /**
   * How many tiles the export of decoded data writes, when that is fewer than the canvas {@link GraphicsDecoders.decode}
   * made holds (a character set that does not fill its last row).
   *
   * @param job - The data, the export and the preset's canvas.
   * @returns The number of tiles to keep as the export's `count`, or `null` for all of them.
   */
  public static count(job: DecodeJob): number | null {
    const codec: PaintCodec | null = PaintPlatforms.codec(job.spec)
    return codec?.count === undefined ? null : codec.count(job)
  }
}
