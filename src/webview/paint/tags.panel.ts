/**
 * The tag editor of the Paint timeline: a new tag on the current frame, and the selected tag's name, range,
 * direction, repeat and color (the tags themselves are bars in the timeline grid).
 *
 * @module
 */
import { Animation } from '@/domain/model/paint/sprite/animation.model'
import type { Sprite, SpriteTag, TagDirection } from '@/domain/model/paint/sprite/sprite.model'
import { element, iconButton } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'
import { tip } from '@/webview/paint/tooltip'

const DIRECTIONS: readonly (readonly [TagDirection, string])[] = [['forward', 'Forward'], ['reverse', 'Reverse'], ['pingPong', 'Ping-pong'], ['pingPongReverse', 'Ping-pong reverse']]

/** Draws the tag editor. */
export class TagsPanel {
  /**
   * Creates the panel.
   *
   * @param state - The editor state.
   * @param root - The panel's element.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement) {}

  /** Draws the panel again: New tag, and the selected tag's fields. */
  public draw(): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) {
      this.root.replaceChildren()
      return
    }
    const selected: SpriteTag | undefined = this.state.animation.tag === null ? undefined : sprite.tags[this.state.animation.tag]
    const add: HTMLButtonElement = iconButton({ icon: 'tag', title: tip(this.state, 'New tag'), disabled: !this.state.editable, onClick: () => { this.add(sprite) } })
    this.root.replaceChildren(add, ...(selected === undefined ? [] : this.editor(sprite, selected)))
  }

  private editor(sprite: Sprite, tag: SpriteTag): HTMLElement[] {
    const field = (label: string, input: HTMLInputElement | HTMLSelectElement): HTMLElement => element('label', { text: `${this.state.text(label)} `, title: tip(this.state, label === 'Color' ? 'Tag color' : label) }, [input])
    const name: HTMLInputElement = this.input('text', tag.name, (value: string) => ({ name: value.trim() || tag.name }))
    const from: HTMLInputElement = this.input('number', String(tag.from + 1), (value: string) => ({ from: Number(value) - 1 }))
    const to: HTMLInputElement = this.input('number', String(tag.to + 1), (value: string) => ({ to: Number(value) - 1 }))
    const repeat: HTMLInputElement = this.input('number', String(tag.repeat), (value: string) => ({ repeat: Number(value) }))
    const color: HTMLInputElement = this.input('color', `#${tag.color}`, (value: string) => ({ color: value.replace('#', '') }))
    const direction: HTMLSelectElement = element('select', {}, DIRECTIONS.map(([key, label]) => element('option', { text: this.state.text(label), attributes: { value: key } })))
    direction.value = tag.direction
    direction.addEventListener('change', () => { this.update({ direction: DIRECTIONS.find(([key]) => key === direction.value)?.[0] ?? 'forward' }) })
    const remove: HTMLElement = element('button', { text: this.state.text('Delete tag'), title: tip(this.state, 'Delete tag'), onClick: () => { this.remove(sprite) } })
    return [field('Name', name), field('From', from), field('To', to), field('Direction', direction), field('Repeat', repeat), field('Color', color), remove]
  }

  private input(type: string, value: string, change: (value: string) => Partial<SpriteTag>): HTMLInputElement {
    const input: HTMLInputElement = element('input', { attributes: { type, value } })
    input.disabled = !this.state.editable
    input.addEventListener('change', () => { this.update(change(input.value)) })
    return input
  }

  private add(sprite: Sprite): void {
    const tag: SpriteTag = { name: `Tag ${String(sprite.tags.length + 1)}`, from: this.state.frame, to: this.state.frame, direction: 'forward', repeat: 0, color: '6a9eff' }
    this.state.animation = { ...this.state.animation, tag: sprite.tags.length }
    this.state.commit(Animation.tags(sprite, [...sprite.tags, tag]), false)
  }

  private update(changes: Partial<SpriteTag>): void {
    const [sprite, index] = [this.state.sprite, this.state.animation.tag]
    if (sprite === null || index === null) return
    this.state.commit(Animation.tags(sprite, sprite.tags.map((tag: SpriteTag, at: number) => (at === index ? { ...tag, ...changes } : tag))), false)
  }

  private remove(sprite: Sprite): void {
    const index: number | null = this.state.animation.tag
    this.state.animation = { ...this.state.animation, tag: null }
    this.state.commit(Animation.tags(sprite, sprite.tags.filter((_tag: SpriteTag, at: number) => at !== index)), false)
  }
}
