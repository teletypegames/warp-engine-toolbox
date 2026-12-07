/**
 * Exports a WarpEngine Paint sprite into a TIC-80 text cart with the answers it keeps: a sprite's tiles into `TILES`
 * or `SPRITES`, a background's tiles and the cart's `MAP`. Stops at a missing answer, and at tiles or map cells
 * changed in the cart since the last export unless the request forces it.
 *
 * @module
 */
import { Tic80Backgrounds } from '@/domain/model/paint/platform/tic80/tic80-background.model'
import { Tic80Carts } from '@/domain/model/paint/platform/tic80/tic80-cart.model'
import { Tic80Maps } from '@/domain/model/paint/platform/tic80/tic80-map.model'
import { DomainError, msg } from '@/domain/model/shared/message.model'
import { FilePath } from '@/domain/model/shared/path.model'
import { TIC80_HASH } from '@/domain/service/paint/platform/tic80/tic80-cart.service'
import type { ExportJob, ExportOutcome } from '@/domain/model/paint/export/paint-export.model'
import type { BackgroundCheck } from '@/domain/model/paint/platform/tic80/tic80-background.model'
import type { SprId, Tic80Place } from '@/domain/model/paint/platform/tic80/tic80-cart.model'
import type { MapPlace } from '@/domain/model/paint/platform/tic80/tic80-map.model'
import type { SpriteProperty } from '@/domain/model/paint/sprite/sprite.model'
import type { BackgroundPlan, CartState, MapWritten, Tic80CartService } from '@/domain/service/paint/platform/tic80/tic80-cart.service'

/** Writes sprites and backgrounds into a TIC-80 cart. */
export class Tic80ExportService {
  /**
   * Creates the service.
   *
   * @param carts - The project's carts.
   */
  public constructor(private readonly carts: Tic80CartService) {}

  /**
   * Writes a sprite's frames as tiles into the cart from its first tile.
   *
   * @param job - The export in progress.
   * @returns What it wrote, or the question or conflict it stopped at.
   * @throws {@link domain/model/shared/message.model!DomainError} When its tiles overlap another sprite's, or the project has no cart.
   */
  public async tiles(job: ExportJob): Promise<ExportOutcome> {
    const place: Tic80Place | null = Tic80Carts.parsePlace(job.properties['warpengine.tic80.place'])
    if (place === null) return { kind: 'question', question: { kind: 'place' } }
    const cart: string | ExportOutcome = await this.cart(job)
    if (typeof cart !== 'string') return cart
    const overlaps: string[] = await this.carts.overlaps(job.request.folder, { ...job.indexed, properties: job.properties }, job.request.path)
    if (overlaps.length > 0) throw new DomainError(msg('The tiles of this sprite overlap those of {0}: pick another first tile.', overlaps.join(', ')))
    const state: CartState = await this.carts.cartState({ ...job.indexed, properties: job.properties }, place, cart)
    if (state.changed && !job.request.force) return { kind: 'conflict', conflict: { kind: 'cart', place, rows: state.rows } }
    job.properties[TIC80_HASH] = await this.carts.writeTic80(job.indexed, place, cart)
    const spr: SprId = Tic80Carts.sprId(job.indexed, place)
    const size = { width: job.indexed.width / 8, height: job.indexed.height / 8 }
    return { kind: 'done', result: { kind: 'tiles', cart, spr: { ...spr, ...size } }, properties: job.properties, changedPixels: job.changedPixels }
  }

  /**
   * Writes a background: its distinct tiles from its first tile, and the map cells from its map position.
   *
   * @param job - The export in progress.
   * @returns What it wrote, or the question or conflict it stopped at.
   * @throws {@link domain/model/shared/message.model!DomainError} When its tiles overlap another sprite's, or the project has no cart.
   */
  public async map(job: ExportJob): Promise<ExportOutcome> {
    const place: Tic80Place | null = Tic80Carts.parsePlace(job.properties['warpengine.tic80.place'])
    if (place === null) return { kind: 'question', question: { kind: 'place' } }
    const map: MapPlace | null = Tic80Maps.parsePlace(job.properties['warpengine.tic80.map'])
    if (map === null) return { kind: 'question', question: { kind: 'map' } }
    const cart: string | ExportOutcome = await this.cart(job)
    if (typeof cart !== 'string') return cart
    return this.background(job, { ...place, section: 'TILES', map }, cart)
  }

  private async background(job: ExportJob, at: Tic80Place & { readonly map: MapPlace }, cart: string): Promise<ExportOutcome> {
    const plan: BackgroundPlan = await this.carts.backgroundCheck({ ...job.indexed, properties: job.properties }, at, cart)
    const next: Record<string, SpriteProperty> = { 'warpengine.tic80.place': Tic80Carts.formatPlace(at), 'warpengine.tic80.map': `${String(at.map.x)},${String(at.map.y)}`, [Tic80Backgrounds.TILES]: plan.tiles.length }
    const overlaps: string[] = await this.carts.overlaps(job.request.folder, { ...job.indexed, properties: { ...job.properties, ...next } }, job.request.path)
    if (overlaps.length > 0) throw new DomainError(msg('The tiles of this background ({0}–{1}) overlap those of {2}: pick another first tile.', at.tile, at.tile + plan.tiles.length - 1, overlaps.join(', ')))
    if (Tic80ExportService.blocked(plan.check) && !job.request.force) return { kind: 'conflict', conflict: { kind: 'background', check: plan.check } }
    const written: MapWritten = await this.carts.writeTic80Map(job.indexed, at, cart)
    Object.assign(job.properties, next, { [Tic80Backgrounds.TILE_HASH]: written.hash, [Tic80Backgrounds.MAP_AREA]: Tic80Backgrounds.formatArea(written.area), [Tic80Backgrounds.MAP_HASH]: written.mapHash })
    const result = { kind: 'map' as const, cart, tiles: written.tiles, tile: at.tile, area: written.area, leftBehind: plan.check.leftBehind }
    return { kind: 'done', result, properties: job.properties, changedPixels: job.changedPixels }
  }

  private async cart(job: ExportJob): Promise<string | ExportOutcome> {
    const named: SpriteProperty | undefined = job.properties['warpengine.tic80.cart']
    if (typeof named === 'string' && named !== '') return FilePath.join(job.request.folder, named)
    const carts: string[] = await this.carts.carts(job.request.folder)
    const [only] = carts
    if (only === undefined) throw new DomainError(msg('The project has no TIC-80 text cart (a .lua with -- <TILES> or -- <PALETTE>).'))
    if (carts.length > 1) return { kind: 'question', question: { kind: 'cart', carts } }
    job.properties['warpengine.tic80.cart'] = FilePath.relative(job.request.folder, only)
    return only
  }

  private static blocked(check: BackgroundCheck): boolean {
    return check.foreign.length > 0 || check.tilesEdited || check.mapEdited
  }
}
