/**
 * The DOS platform of WarpEngine Paint: linear 8-bit pixels (VGA mode 13h); its palette file is written by the
 * export service. No import yet.
 *
 * @module
 */
import { VgaEncoder } from '@/domain/model/paint/platform/dos/vga-encoder.model'
import type { BlocksJob, PaintCodec, PaintPlatform } from '@/domain/model/paint/format/paint-codec.model'
import type { LabeledBytes } from '@/domain/model/paint/format/export-wrapper.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'

/** The DOS platform's codecs. */
export const DOS: PaintPlatform = {
  name: 'dos',
  codecs: new Map<string, PaintCodec>([
    ['vga_linear', { encode: (sprite: Sprite, _job: BlocksJob, label: string): LabeledBytes[] => [{ label, bytes: VgaEncoder.pixels(sprite) }] }]
  ])
}
