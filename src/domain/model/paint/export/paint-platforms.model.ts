/**
 * The platforms of WarpEngine Paint whose exports are blocks of bytes, and the choice of an export's codec among
 * them. A new platform folder adds its {@link domain/model/paint/format/paint-codec.model!PaintPlatform} here.
 *
 * @module
 */
import { COMMODORE } from '@/domain/model/paint/platform/commodore/commodore.platform.model'
import { DOS } from '@/domain/model/paint/platform/dos/dos.platform.model'
import { PaintCodecs } from '@/domain/model/paint/format/paint-codec.model'
import type { PaintCodec, PaintPlatform } from '@/domain/model/paint/format/paint-codec.model'
import type { ExportSpec } from '@/domain/model/paint/format/export-spec.model'

const PLATFORMS: readonly PaintPlatform[] = [COMMODORE, DOS]

/** Finds an export's codec. */
export class PaintPlatforms {
  /**
   * The codec of an export.
   *
   * @param spec - The export's parameters.
   * @returns The codec, or `null` when no platform has one for it (a file format, a TIC-80 cart).
   */
  public static codec(spec: ExportSpec): PaintCodec | null {
    const key: string | null = PaintCodecs.key(spec)
    if (key === null) return null
    return PLATFORMS.map((platform: PaintPlatform) => platform.codecs.get(key)).find((codec: PaintCodec | undefined) => codec !== undefined) ?? null
  }
}
