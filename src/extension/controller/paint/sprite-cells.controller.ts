/**
 * The color limits WarpEngine Paint shows while drawing: the cells of a cell-based export (or a hardware sprite's
 * frame) for the red frames, the palette entries the project's sprites or cells share (C64 $D021, $D022/$D023,
 * $D025/$D026, from `.warpengine/paint.json`) and what a multicolor sprite's bit pairs mean.
 *
 * @packageDocumentation
 */
import type * as vscode from 'vscode'
import { C64Encoder } from '../../../domain/model/paint/c64-encoder.model'
import { ExportSpecs } from '../../../domain/model/paint/export-spec.model'
import { NewSprites } from '../../../domain/model/paint/new-sprite.model'
import { PaintAccess } from '../../../domain/model/paint/paint-access.model'
import { PaintSettingsFiles } from '../../../domain/model/paint/paint-settings.model'
import type { GraphicsDescription, GraphicsPresetDescription } from '../../../domain/model/host/graphics-description.model'
import type { C64Colors } from '../../../domain/model/paint/c64-encoder.model'
import type { ExportSpec } from '../../../domain/model/paint/export-spec.model'
import type { CellsMessage } from '../../../domain/model/paint/sprite-message.model'
import type { Sprite, SpriteProperty } from '../../../domain/model/paint/sprite.model'
import type { Project } from '../../../domain/model/project/project.model'
import type { SpriteExportService } from '../../../domain/service/paint/sprite-export.service'
import { t } from '../../ui/shared/l10n'
import type { ProjectRegistry } from '../../workspace/project/project.registry'

/** What the controller works with. */
export interface SpriteCellsDeps {
  /** Reads the project's Paint settings. */
  readonly exports: SpriteExportService
  /** The projects of the workspace. */
  readonly projects: ProjectRegistry
}

/** Serves the color limits of the Paint editor. */
export class SpriteCellsController {
  /**
   * Creates the controller.
   *
   * @param deps - The settings and the projects.
   */
  public constructor(private readonly deps: SpriteCellsDeps) {}

  /**
   * The color limits of a sprite's export for the editor: its preset's cells (or a hardware sprite's frame), the
   * palette entries the project's sprites or cells share, and what the mode's color slots mean.
   *
   * @param sprite - The sprite.
   * @param near - The sprite's file.
   * @returns The message; empty for an RGB sprite, a sprite without a preset or outside a Paint project.
   */
  public async cells(sprite: Sprite, near: vscode.Uri): Promise<CellsMessage> {
    const found: PresetOf | null = sprite.colorMode === 'rgb' ? null : this.presetOf(sprite, near)
    if (found === null) return { kind: 'cells', rule: null, slots: [], hint: null }
    const colors: C64Colors | null = (await this.deps.exports.settings(found.project.folder)).c64[SpriteCellsController.setOf(sprite)] ?? null
    const spec: ExportSpec = ExportSpecs.parse(found.profile.exports[found.preset.export] ?? {})
    const multicolor: boolean = C64Encoder.isSprite(spec) && spec.bpp === 2
    return {
      kind: 'cells', rule: C64Encoder.cellRule(sprite, spec, found.preset.cell, colors), slots: C64Encoder.slots(sprite, spec, colors),
      hint: multicolor ? t('Multicolor sprite: bit pair 01 is $D025, 10 the sprite\'s own color ($D027 + n), 11 $D026, 00 transparent.') : null
    }
  }

  private presetOf(sprite: Sprite, near: vscode.Uri): PresetOf | null {
    const project: Project | null = this.deps.projects.byFile(near)
    const profile: GraphicsDescription | null = PaintAccess.profile(project)
    const preset: GraphicsPresetDescription | undefined = profile?.presets.find((item: GraphicsPresetDescription) => item.key === sprite.properties[NewSprites.PRESET])
    return project === null || profile === null || preset === undefined ? null : { project, profile, preset }
  }

  private static setOf(sprite: Sprite): string {
    const set: SpriteProperty | undefined = sprite.properties[PaintSettingsFiles.SET_PROPERTY]
    return typeof set === 'string' ? set : PaintSettingsFiles.DEFAULT_SET
  }
}

/** A sprite's project, profile and preset. */
interface PresetOf {
  readonly project: Project
  readonly profile: GraphicsDescription
  readonly preset: GraphicsPresetDescription
}
