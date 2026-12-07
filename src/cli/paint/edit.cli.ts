/**
 * `warpengine-paint edit`: reads the edit options of the command line into a plan, runs it on the sprite file and
 * reports what changed.
 *
 * @module
 */
import { CliArgsParser } from '@/cli/paint/cli-args'
import { EXIT } from '@/cli/paint/paint.cli'
import type { GraphicsDescription } from '@/domain/model/host/graphics-description.model'
import type { EditOutcome, EditPlan, PaintEditService, SizeSpec } from '@/domain/service/paint/editor/paint-edit.service'
import type { CliArgs } from '@/cli/paint/cli-args'

const ANCHORS: Readonly<Record<string, { readonly x: number, readonly y: number }>> = {
  'top-left': { x: 0, y: 0 }, 'top': { x: 0.5, y: 0 }, 'top-right': { x: 1, y: 0 }, 'left': { x: 0, y: 0.5 }, 'center': { x: 0.5, y: 0.5 },
  'right': { x: 1, y: 0.5 }, 'bottom-left': { x: 0, y: 1 }, 'bottom': { x: 0.5, y: 1 }, 'bottom-right': { x: 1, y: 1 }
}

/** Reads and runs `edit`. */
export class EditCli {
  /**
   * The plan the options ask for: `--remove-background` (with `--tolerance <0-255>`), `--trim`,
   * `--resize <W>x<H>|<n>%` and `--canvas <W>x<H>[:<anchor>]`.
   *
   * @param args - The parsed command line.
   * @param tolerance - The tolerance when `--tolerance` is not given.
   * @returns The plan.
   * @throws Error When a value cannot be read, or no step is asked for.
   */
  public static plan(args: CliArgs, tolerance: number): EditPlan {
    const plan: EditPlan = {
      removeBackground: args.options.has('remove-background') ? EditCli.tolerance(CliArgsParser.option(args, 'tolerance'), tolerance) : null,
      trim: args.options.has('trim'),
      resize: EditCli.size(CliArgsParser.option(args, 'resize')),
      canvas: EditCli.canvas(CliArgsParser.option(args, 'canvas'))
    }
    if (Object.values(plan).every((step: unknown) => step === null || step === false)) throw new Error('edit: give at least one of --remove-background, --trim, --resize, --canvas.')
    return plan
  }

  private static tolerance(given: string | null, fallback: number): number {
    if (given === null) return fallback
    if (!/^\d+$/.test(given) || Number(given) > 255) throw new Error(`--tolerance takes a number from 0 to 255, not "${given}".`)
    return Number(given)
  }

  /**
   * Runs a plan on a sprite file and reports it.
   *
   * @param service - The edit service on the real file system.
   * @param job - The sprite file, the plan and the platform's size limit.
   * @param job.path - The absolute path of the sprite.
   * @param job.name - The sprite's name in the report.
   * @param job.plan - The plan.
   * @param job.limit - The platform's size limit, or `null` when it keeps preset sizes.
   * @param out - Writes one line of the report.
   * @returns 0 (`EXIT.ok`); a failure throws.
   */
  public static async run(service: PaintEditService, job: { readonly path: string, readonly name: string, readonly plan: EditPlan, readonly limit: GraphicsDescription['freeSize'] }, out: (line: string) => void): Promise<number> {
    const done: EditOutcome = await service.edit(job.path, job.plan, job.limit)
    out(done.steps.length === 0 ? `${job.name}: nothing to change` : `${job.name}: ${done.steps.join(', ')} → ${String(done.size.width)}x${String(done.size.height)}`)
    return EXIT.ok
  }

  private static size(text: string | null): SizeSpec | null {
    if (text === null) return null
    const percent: RegExpExecArray | null = /^(\d+(?:\.\d+)?)%$/.exec(text.trim())
    if (percent !== null) return { kind: 'percent', percent: Number(percent[1]) }
    const pixels: RegExpExecArray | null = /^(\d+)[x×](\d+)$/i.exec(text.trim())
    if (pixels === null) throw new Error(`--resize takes <width>x<height> or <n>%, not "${text}".`)
    return { kind: 'pixels', width: Number(pixels[1]), height: Number(pixels[2]) }
  }

  private static canvas(text: string | null): EditPlan['canvas'] {
    if (text === null) return null
    const [size = '', anchor = 'center'] = text.split(':')
    const match: RegExpExecArray | null = /^(\d+)[x×](\d+)$/i.exec(size.trim())
    const at: { readonly x: number, readonly y: number } | undefined = ANCHORS[anchor.trim()]
    if (match === null || at === undefined) throw new Error(`--canvas takes <width>x<height>[:<anchor>], the anchor one of ${Object.keys(ANCHORS).join(', ')}; not "${text}".`)
    return { size: { width: Number(match[1]), height: Number(match[2]) }, anchor: at }
  }
}
