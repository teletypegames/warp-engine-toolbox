/**
 * The texts of a WarpEngine Paint export: what it wrote, and why it stops before overwriting a changed TIC-80 cart.
 *
 * @packageDocumentation
 */
import { FilePath } from '@/domain/model/shared/path.model'
import { t } from '@/extension/ui/shared/l10n'
import type { ExportResult } from '@/domain/model/paint/export/paint-export.model'
import type { BackgroundCheck } from '@/domain/model/paint/platform/tic80/tic80-background.model'

/** Turns export outcomes into the messages the user reads. */
export class ExportReport {
  /**
   * Says what an export wrote.
   *
   * @param result - What it wrote.
   * @param folder - The project folder, for relative paths.
   * @param changedPixels - How many pixels of an RGB sprite took the nearest palette color.
   * @returns The message.
   */
  public static done(result: ExportResult, folder: string, changedPixels: number): string {
    const text: string = ExportReport.written(result, folder)
    return changedPixels > 0 ? `${text} ${t('{0} pixels took the nearest palette color.', changedPixels)}` : text
  }

  /**
   * Says why a background export stops: what in the cart it would overwrite.
   *
   * @param check - What the check found.
   * @returns The question to confirm.
   */
  public static background(check: BackgroundCheck): string {
    const reasons: string[] = [
      ...(check.foreign.length > 0 ? [t('{0} tiles in its range hold something else (drawn in TIC-80?): {1}.', check.foreign.length, check.foreign.join(', '))] : []),
      ...(check.tilesEdited ? [t('Its tiles changed in the cart since the last export.')] : []),
      ...(check.mapEdited ? [t('Its map cells changed in the cart since the last export (edited in TIC-80?).')] : [])
    ]
    return `${t('The export would overwrite the cart:')} ${reasons.join(' ')}`
  }

  private static written(result: ExportResult, folder: string): string {
    if (result.kind === 'files') return t('Wrote {0}.', result.files.map((file: string) => FilePath.relative(folder, file)).join(', '))
    if (result.kind === 'tiles') return t('Wrote the tiles into {0}. In the code: spr({1} + frame * {2}, x, y, 0, 1, 0, 0, {3}, {4})', FilePath.basename(result.cart), result.spr.id, result.spr.step, result.spr.width, result.spr.height)
    const done: string = t('Wrote {0} tiles from tile {1} and the map at {2},{3} into {4}. In the code: map({2}, {3}, {5}, {6})', result.tiles, result.tile, result.area.x, result.area.y, FilePath.basename(result.cart), result.area.columns, result.area.rows)
    const left = result.leftBehind
    return left === null ? done : `${done} ${t('The cells of its last export at {0},{1} ({2}×{3}) are still on the map.', left.x, left.y, left.columns, left.rows)}`
  }
}
