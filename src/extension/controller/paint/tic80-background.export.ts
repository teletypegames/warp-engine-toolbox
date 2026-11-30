/**
 * The TIC-80 background export of `warpengine.sprite.export`: the background's distinct tiles into TILES and its cells
 * into MAP, refused when its tiles would overlap another sprite's, asked about when it would overwrite tiles or map
 * cells drawn in TIC-80 or edited since the last export, and telling when it leaves its old map cells behind.
 *
 * @packageDocumentation
 */
import { Tic80Backgrounds } from '../../../domain/model/paint/tic80-background.model'
import { Tic80Carts } from '../../../domain/model/paint/tic80-cart.model'
import { DomainError, msg } from '../../../domain/model/shared/message.model'
import { FilePath } from '../../../domain/model/shared/path.model'
import type { BackgroundCheck } from '../../../domain/model/paint/tic80-background.model'
import type { Sprite, SpriteProperty } from '../../../domain/model/paint/sprite.model'
import type { Tic80Place } from '../../../domain/model/paint/tic80-cart.model'
import type { MapPlace } from '../../../domain/model/paint/tic80-map.model'
import type { BackgroundPlan, MapWritten, SpriteExportService } from '../../../domain/service/paint/sprite-export.service'
import { Dialogs } from '../../ui/shared/dialogs'
import { t } from '../../ui/shared/l10n'

/** One background export. */
export interface BackgroundJob {
  /** The background, indexed. */
  readonly sprite: Sprite
  /** Its properties: read as the last export left them, then updated with this one's. */
  readonly properties: Record<string, SpriteProperty>
  /** The project folder. */
  readonly folder: string
  /** The background's file. */
  readonly path: string
  /** `true` asks nothing: an export that needs an answer is skipped. */
  readonly quiet: boolean
  /** The first tile. */
  readonly place: Tic80Place
  /** The map cell of its top-left corner. */
  readonly map: MapPlace
  /** The cart's absolute path. */
  readonly cart: string
}

/** Exports TIC-80 backgrounds. */
export class Tic80BackgroundExport {
  /**
   * Creates the export.
   *
   * @param exports - Reads and writes the cart.
   */
  public constructor(private readonly exports: SpriteExportService) {}

  /**
   * Checks the cart, asks when something there would be overwritten, writes the tiles and the map, and keeps the
   * export's tiles, area and hashes in the properties.
   *
   * @param job - The background, its place and its cart.
   * @returns What was written, or `null` when it was cancelled or skipped.
   * @throws {@link domain/model/shared/message.model!DomainError} When its tiles overlap another sprite's, or the tiles or the map do not fit.
   */
  public async write(job: BackgroundJob): Promise<string | null> {
    const at: Tic80Place & { readonly map: MapPlace } = { ...job.place, map: job.map }
    const plan: BackgroundPlan = await this.exports.backgroundCheck({ ...job.sprite, properties: job.properties }, at, job.cart)
    const next: Record<string, SpriteProperty> = { ...job.properties, 'warpengine.tic80.place': Tic80Carts.formatPlace(job.place), 'warpengine.tic80.map': `${String(job.map.x)},${String(job.map.y)}`, [Tic80Backgrounds.TILES]: plan.tiles.length }
    const overlaps: string[] = await this.exports.overlaps(job.folder, { ...job.sprite, properties: next }, job.path)
    if (overlaps.length > 0) throw new DomainError(msg('The tiles of this background ({0}–{1}) overlap those of {2}: pick another first tile.', job.place.tile, job.place.tile + plan.tiles.length - 1, overlaps.join(', ')))
    if (!(await Tic80BackgroundExport.allowed(plan.check, job.quiet))) return null
    const written: MapWritten = await this.exports.writeTic80Map(job.sprite, at, job.cart)
    Object.assign(job.properties, next, { [Tic80Backgrounds.TILE_HASH]: written.hash, [Tic80Backgrounds.MAP_AREA]: Tic80Backgrounds.formatArea(written.area), [Tic80Backgrounds.MAP_HASH]: written.mapHash })
    const done: string = t('Wrote {0} tiles from tile {1} and the map at {2},{3} into {4}. In the code: map({2}, {3}, {5}, {6})', written.tiles, job.place.tile, job.map.x, job.map.y, FilePath.basename(job.cart), written.area.columns, written.area.rows)
    const left = plan.check.leftBehind
    return left === null ? done : `${done} ${t('The cells of its last export at {0},{1} ({2}×{3}) are still on the map.', left.x, left.y, left.columns, left.rows)}`
  }

  private static async allowed(check: BackgroundCheck, quiet: boolean): Promise<boolean> {
    const reasons: string[] = [
      ...(check.foreign.length > 0 ? [t('{0} tiles in its range hold something else (drawn in TIC-80?): {1}.', check.foreign.length, check.foreign.join(', '))] : []),
      ...(check.tilesEdited ? [t('Its tiles changed in the cart since the last export.')] : []),
      ...(check.mapEdited ? [t('Its map cells changed in the cart since the last export (edited in TIC-80?).')] : [])
    ]
    if (reasons.length === 0) return true
    if (quiet) return false
    return Dialogs.confirm(`${t('The export would overwrite the cart:')} ${reasons.join(' ')}`, t('Overwrite'))
  }
}
