/**
 * `WarpEngine: Export Sprite`: the active Paint sprite into the game's own format, as the platform's graphics
 * profile says — TIC-80 tiles into a text cart, C64 data into a generated include file, an indexed PNG. The export
 * itself is {@link domain/service/paint/paint-export.service!PaintExportService}; this flow asks once for what it
 * needs and keeps the answers in the sprite (undoable) or the project's `we.paint.json` (the shared colors and the export settings).
 *
 * @packageDocumentation
 */
import * as vscode from 'vscode'
import { NewSprites } from '../../../domain/model/paint/new-sprite.model'
import { PaintAccess } from '../../../domain/model/paint/paint-access.model'
import { Tic80Carts } from '../../../domain/model/paint/tic80-cart.model'
import { DomainError, msg } from '../../../domain/model/shared/message.model'
import { FilePath } from '../../../domain/model/shared/path.model'
import type { AsepriteDepth } from '../../../domain/model/paint/aseprite-header.model'
import type { GraphicsDescription } from '../../../domain/model/host/graphics-description.model'
import type { ExportConflict, ExportOutcome, ExportQuestion } from '../../../domain/model/paint/paint-export.model'
import type { Sprite, SpriteProperty } from '../../../domain/model/paint/sprite.model'
import type { Project } from '../../../domain/model/project/project.model'
import type { PaintExportService } from '../../../domain/service/paint/paint-export.service'
import type { SpriteExportService } from '../../../domain/service/paint/sprite-export.service'
import type { SpriteFileService } from '../../../domain/service/paint/sprite-file.service'
import { Dialogs } from '../../ui/shared/dialogs'
import { t } from '../../ui/shared/l10n'
import { ExportDialogs } from '../../ui/paint/export.dialogs'
import { ExportReport } from '../../ui/paint/export.report'
import type { SpriteEditorProvider } from '../../view/paint/sprite-editor.provider'
import type { SpriteDocument } from '../../view/paint/sprite.document'
import type { ProjectRegistry } from '../../workspace/project/project.registry'

/** What {@link SpriteExportController} works with. */
export interface SpriteExportDependencies {
  /** Runs the export. */
  readonly paint: PaintExportService
  /** Keeps the project's shared colors. */
  readonly exports: SpriteExportService
  /** Writes the cart's version of a sprite. */
  readonly files: SpriteFileService
  /** The project of the sprite. */
  readonly projects: ProjectRegistry
}

/** A sprite to export: from an editor, or a file no editor has open. */
export interface ExportTarget {
  /** The sprite. */
  readonly sprite: Sprite
  /** Its file. */
  readonly uri: vscode.Uri
  /** Its editor's document, or `null` when it is not open. */
  readonly document: SpriteDocument | null
  /** The file's color depth, kept when the answers are written into the file. */
  readonly depth: AsepriteDepth
}

/** An answer given: the sprite's properties with it, and whether to overwrite what changed in the target. */
interface Answer {
  readonly properties: Record<string, SpriteProperty>
  readonly force: boolean
}

const ROUNDS = 8

/** Serves `warpengine.sprite.export`. */
export class SpriteExportController {
  private editor: SpriteEditorProvider | null = null

  /**
   * Creates the controller.
   *
   * @param deps - The export services, the sprite files and the project registry.
   */
  public constructor(private readonly deps: SpriteExportDependencies) {}

  /**
   * Tells the controller the Paint editor, whose active sprite it exports.
   *
   * @param editor - The editor provider.
   */
  public attach(editor: SpriteEditorProvider): void {
    this.editor = editor
  }

  /**
   * `warpengine.sprite.export`: exports the active Paint sprite, then says what was written.
   *
   * @throws {@link domain/model/shared/message.model!DomainError} When no Paint sprite is active, Paint is off, or the sprite does not fit the format.
   */
  public async export(): Promise<void> {
    const document: SpriteDocument = this.active()
    const done: string | null = await this.exportSprite({ sprite: document.sprite, uri: document.uri, document, depth: document.depth }, false)
    if (done !== null) Dialogs.info(done)
  }

  /**
   * Exports a sprite; the answers it needs are kept in the sprite (through its editor when it is open, else in its
   * file).
   *
   * @param target - The sprite, its file and its editor's document.
   * @param quiet - `true` asks nothing: a sprite that needs an answer is skipped (Export All, export on save).
   * @returns What was written, or `null` when it was cancelled or skipped.
   * @throws {@link domain/model/shared/message.model!DomainError} When Paint is off for the sprite's project, or the sprite does not fit the format.
   */
  public async exportSprite(target: ExportTarget, quiet: boolean): Promise<string | null> {
    const project: Project | null = this.deps.projects.byFile(target.uri)
    const profile: GraphicsDescription | null = PaintAccess.profile(project)
    if (project === null || profile === null) throw new DomainError(PaintAccess.refusal(project) ?? msg('WarpEngine Paint is not available here.'))
    let answer: Answer = { properties: { ...target.sprite.properties }, force: false }
    for (let round = 0; round < ROUNDS; round++) {
      const outcome: ExportOutcome = await this.deps.paint.export({ sprite: { ...target.sprite, properties: answer.properties }, path: target.uri.fsPath, folder: project.folder, profile, force: answer.force })
      if (outcome.kind === 'done') return this.finish(target, outcome, project.folder)
      const next: Answer | null = quiet ? null : await this.reply(outcome, answer, { target, folder: project.folder })
      if (next === null) return null
      answer = next
    }
    return null
  }

  private async finish(target: ExportTarget, outcome: ExportOutcome & { readonly kind: 'done' }, folder: string): Promise<string> {
    await this.remember(target, { ...outcome.properties })
    return ExportReport.done(outcome.result, folder, outcome.changedPixels)
  }

  private async reply(outcome: ExportOutcome, answer: Answer, at: { readonly target: ExportTarget, readonly folder: string }): Promise<Answer | null> {
    if (outcome.kind === 'question') return this.ask(outcome.question, answer, at.folder)
    if (outcome.kind === 'conflict') return (await this.overwrite(outcome.conflict, at.target)) ? { ...answer, force: true } : null
    return null
  }

  private async ask(question: ExportQuestion, answer: Answer, folder: string): Promise<Answer | null> {
    const set = (key: string, value: SpriteProperty | undefined): Answer | null => (value === undefined ? null : { ...answer, properties: { ...answer.properties, [key]: value } })
    if (question.kind === 'preset') return set(NewSprites.PRESET, (await ExportDialogs.preset(question.presets))?.key)
    if (question.kind === 'wrapper') return set('warpengine.export.wrapper', await ExportDialogs.wrapper(question.wrappers))
    if (question.kind === 'cart') return set('warpengine.tic80.cart', SpriteExportController.relative(folder, await ExportDialogs.cart(folder, question.carts)))
    if (question.kind === 'place') return set('warpengine.tic80.place', SpriteExportController.place(await ExportDialogs.place()))
    if (question.kind !== 'colors') return set('warpengine.tic80.map', SpriteExportController.mapPlace(await ExportDialogs.mapPlace()))
    const colors = await ExportDialogs.colors(question.keys, question.set, question.family)
    if (colors === undefined) return null
    await this.deps.exports.saveColors(folder, question.family, question.set, colors)
    return answer
  }

  private async overwrite(conflict: ExportConflict, target: ExportTarget): Promise<boolean> {
    if (conflict.kind === 'background') return Dialogs.confirm(ExportReport.background(conflict.check), t('Overwrite'))
    const [overwrite, keep] = [t('Overwrite'), t('Save the cart\'s version')]
    const answer: string | undefined = await Dialogs.choose(t('The cart\'s tiles of this sprite changed since the last export (edited in TIC-80?).'), t('Overwrite them, or save the cart\'s version as a new file next to this one to compare.'), overwrite, keep)
    if (answer !== keep) return answer === overwrite
    const path: string = await this.deps.files.saveConverted(target.uri.fsPath.replace(/\.[^.]+$/, '.cart.aseprite'), Tic80Carts.fromCart(target.sprite, conflict.place, conflict.rows))
    await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.file(path), 'warpengine.spriteEditor')
    return false
  }

  private async remember(target: ExportTarget, properties: Record<string, SpriteProperty>): Promise<void> {
    if (JSON.stringify(properties) === JSON.stringify(target.sprite.properties)) return
    if (target.document !== null) this.editor?.applyHostEdit(target.document, { kind: 'properties', before: { ...target.sprite.properties }, after: properties })
    else await this.deps.files.save(target.uri.fsPath, { ...target.sprite, properties }, target.depth)
  }

  private active(): SpriteDocument {
    return this.editor?.activeDocument() ?? this.refuse()
  }

  private refuse(): never {
    throw new DomainError(msg('Open a sprite in WarpEngine Paint first.'))
  }

  private static relative(folder: string, path: string | undefined): string | undefined {
    return path === undefined ? undefined : FilePath.relative(folder, path)
  }

  private static place(place: ReturnType<typeof Tic80Carts.parsePlace> | undefined): string | undefined {
    return place === undefined || place === null ? undefined : Tic80Carts.formatPlace(place)
  }

  private static mapPlace(map: { readonly x: number, readonly y: number } | undefined): string | undefined {
    return map === undefined ? undefined : `${String(map.x)},${String(map.y)}`
  }
}
