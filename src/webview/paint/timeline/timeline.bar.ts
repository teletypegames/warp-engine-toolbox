/**
 * The button row of the Paint timeline: frames (new, duplicate, delete, link to the previous, unlink, reverse),
 * layers (new, delete, up, down), the loop section, the onion skin, the current frame's duration and the current
 * layer's preview opacity.
 *
 * @module
 */
import { Animation } from '@/domain/model/paint/sprite/animation.model'
import { SpriteStructure } from '@/domain/model/paint/editor/sprite-structure.model'
import type { FrameRange } from '@/domain/model/paint/sprite/animation.model'
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import type { SpriteEdit } from '@/domain/model/paint/sprite/sprite-edit.model'
import { AnimationSettingsRules } from '@/webview/paint/timeline/animation-settings'
import type { AnimationSettings } from '@/webview/paint/timeline/animation-settings'
import { element, icon, iconButton } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'
import type { LayerControls } from '@/webview/paint/panels/layer.controls'
import { tip } from '@/webview/paint/tooltip'

/** Draws the timeline's buttons. */
export class TimelineBar {
  /**
   * Creates the bar.
   *
   * @param state - The editor state.
   * @param layers - The layer controls (the layer buttons, the opacity).
   */
  public constructor(private readonly state: EditorState, private readonly layers: LayerControls) {}

  /**
   * The bar's groups.
   *
   * @param sprite - The sprite.
   * @returns The elements.
   */
  public draw(sprite: Sprite): HTMLElement[] {
    return [this.frames(sprite), this.layers.buttons(sprite), this.loop(), this.onion(), this.values(sprite)]
  }

  private frames(sprite: Sprite): HTMLElement {
    const [at, cel] = [this.state.frame, { layer: this.state.layer, frame: this.state.frame }]
    const range: FrameRange = AnimationSettingsRules.stepRange(this.state.animation, sprite)
    return element('div', { className: 'section' }, [
      this.edit('add', 'New frame', () => SpriteStructure.addFrame(sprite, at + 1, null), () => { this.state.frame = at + 1 }),
      this.edit('duplicate', 'Duplicate frame', () => SpriteStructure.addFrame(sprite, at + 1, at), () => { this.state.frame = at + 1 }),
      this.edit('delete', 'Delete frame', () => SpriteStructure.removeFrame(sprite, at), () => { this.state.frame = at - 1 }),
      this.edit('link', 'Link to previous frame', () => Animation.link(sprite, cel, at - 1)),
      this.edit('unlink', 'Unlink', () => Animation.unlink(sprite, cel)),
      this.edit('reverse', 'Reverse frames', () => Animation.reverse(sprite, range))
    ])
  }

  private loop(): HTMLElement {
    const [at, loop] = [this.state.frame, this.state.animation.loop]
    return element('div', { className: 'section' }, [
      iconButton({ icon: 'loop', title: tip(this.state, 'Loop from here'), active: loop?.from === at, onClick: () => { this.settings({ loop: { from: at, to: Math.max(at, loop?.to ?? at) } }) } }),
      iconButton({ icon: 'step', title: tip(this.state, 'Loop to here'), active: loop?.to === at, onClick: () => { this.settings({ loop: { from: Math.min(at, loop?.from ?? at), to: at } }) } }),
      iconButton({ icon: 'remove', title: tip(this.state, 'No loop'), disabled: loop === null, onClick: () => { this.settings({ loop: null }) } })
    ])
  }

  private onion(): HTMLElement {
    const count = (label: string, key: 'onionBefore' | 'onionAfter'): HTMLSelectElement => {
      const select: HTMLSelectElement = element('select', { title: tip(this.state, label) }, [0, 1, 2, 3].map((value: number) => element('option', { text: String(value), attributes: { value: String(value) } })))
      select.value = String(this.state.animation[key])
      select.addEventListener('change', () => { this.settings({ [key]: Number(select.value) }) })
      return select
    }
    const range: HTMLInputElement = element('input', { title: tip(this.state, 'Onion opacity'), attributes: { type: 'range', min: '5', max: '100', value: String(Math.round(this.state.animation.onionOpacity * 100)) } })
    range.addEventListener('change', () => { this.settings({ onionOpacity: Number(range.value) / 100 }) })
    return element('div', { className: 'section' }, [count('Onion before', 'onionBefore'), icon('onion'), count('Onion after', 'onionAfter'), range])
  }

  private values(sprite: Sprite): HTMLElement {
    const duration: HTMLInputElement = element('input', { title: tip(this.state, 'Duration (ms)'), attributes: { type: 'number', min: '1', value: String(sprite.frames[this.state.frame]?.duration ?? 100) } })
    duration.disabled = !this.state.editable
    duration.addEventListener('change', () => { this.commit(SpriteStructure.frameDuration(sprite, this.state.frame, Number(duration.value))) })
    const opacity: HTMLElement = this.layers.opacity(sprite)
    return element('div', { className: 'section' }, [element('label', { text: 'ms ' }, [duration]), element('label', { title: tip(this.state, 'Opacity') }, [icon('eye'), opacity])])
  }

  private edit(name: string, label: string, edit: () => SpriteEdit | null, select: () => void = (): void => undefined): HTMLButtonElement {
    return iconButton({ icon: name, title: tip(this.state, label), disabled: !this.state.editable, onClick: () => {
      const made: SpriteEdit | null = edit()
      if (made !== null) select()
      this.commit(made)
    } })
  }

  private settings(changes: Partial<AnimationSettings>): void {
    this.state.animation = { ...this.state.animation, ...changes }
    this.state.changed()
  }

  private commit(edit: SpriteEdit | null): void {
    if (edit === null) this.state.changed()
    else this.state.commit(edit, false)
  }
}
