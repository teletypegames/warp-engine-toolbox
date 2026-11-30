/**
 * The tags of the Paint webview: one chip per tag (a click selects it: the frame goes to its start, the arrow keys
 * and the preview stay inside it), a new tag on the current frame, and the selected tag's name, range, direction,
 * repeat and color.
 *
 * @module
 */
import { Animation } from '../../domain/model/paint/animation.model'
import type { Sprite, SpriteTag, TagDirection } from '../../domain/model/paint/sprite.model'
import { element } from './dom'
import type { EditorState } from './editor.state'

const DIRECTIONS: readonly (readonly [TagDirection, string])[] = [['forward', 'Forward'], ['reverse', 'Reverse'], ['pingPong', 'Ping-pong'], ['pingPongReverse', 'Ping-pong reverse']]

/** Draws the tag row. */
export class TagsPanel {
  /**
   * Creates the panel.
   *
   * @param state - The editor state.
   * @param root - The panel's element.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement) {}

  /** Draws the panel again. */
  public draw(): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) {
      this.root.replaceChildren()
      return
    }
    const chips: HTMLElement[] = sprite.tags.map((tag: SpriteTag, index: number) => this.chip(tag, index))
    const selected: SpriteTag | undefined = this.state.animation.tag === null ? undefined : sprite.tags[this.state.animation.tag]
    this.root.replaceChildren(element('span', { className: 'title', text: this.state.text('Tags') }), ...chips,
      element('button', { text: this.state.text('New tag'), onClick: () => { this.add(sprite) } }), ...(selected === undefined ? [] : this.editor(sprite, selected)))
  }

  private chip(tag: SpriteTag, index: number): HTMLElement {
    const chip: HTMLElement = element('button', {
      className: index === this.state.animation.tag ? 'tag active' : 'tag', text: `${tag.name} ${String(tag.from + 1)}–${String(tag.to + 1)}`,
      onClick: () => { this.select(index === this.state.animation.tag ? null : index, tag.from) }
    })
    chip.style.borderLeftColor = `#${tag.color}`
    return chip
  }

  private editor(sprite: Sprite, tag: SpriteTag): HTMLElement[] {
    const field = (label: string, input: HTMLInputElement | HTMLSelectElement): HTMLElement => element('label', { text: `${this.state.text(label)} ` }, [input])
    const name: HTMLInputElement = this.input('text', tag.name, (value: string) => ({ name: value.trim() || tag.name }))
    const from: HTMLInputElement = this.input('number', String(tag.from + 1), (value: string) => ({ from: Number(value) - 1 }))
    const to: HTMLInputElement = this.input('number', String(tag.to + 1), (value: string) => ({ to: Number(value) - 1 }))
    const repeat: HTMLInputElement = this.input('number', String(tag.repeat), (value: string) => ({ repeat: Number(value) }))
    const color: HTMLInputElement = this.input('color', `#${tag.color}`, (value: string) => ({ color: value.replace('#', '') }))
    const direction: HTMLSelectElement = element('select', {}, DIRECTIONS.map(([key, label]) => element('option', { text: this.state.text(label), attributes: { value: key } })))
    direction.value = tag.direction
    direction.addEventListener('change', () => { this.update({ direction: DIRECTIONS.find(([key]) => key === direction.value)?.[0] ?? 'forward' }) })
    const remove: HTMLElement = element('button', { text: this.state.text('Delete tag'), onClick: () => { this.remove(sprite) } })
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

  private select(index: number | null, frame: number): void {
    this.state.animation = { ...this.state.animation, tag: index, loop: null }
    if (index !== null) this.state.frame = frame
    this.state.changed()
  }
}
