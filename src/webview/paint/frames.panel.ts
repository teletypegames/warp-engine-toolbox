/**
 * The frames of the Paint webview: choose one, add an empty frame, duplicate or delete the current one, set its
 * duration in milliseconds.
 *
 * @module
 */
import { SpriteStructure } from '../../domain/model/paint/sprite-structure.model'
import type { Sprite } from '../../domain/model/paint/sprite.model'
import type { SpriteEdit } from '../../domain/model/paint/sprite-edit.model'
import { element } from './dom'
import type { EditorState } from './editor.state'

/** Draws the frame strip and its buttons. */
export class FramesPanel {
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
    const frames: HTMLElement[] = sprite.frames.map((_frame: { duration: number }, index: number) => element('button', {
      className: index === this.state.frame ? 'frame active' : 'frame', text: String(index + 1),
      onClick: () => { this.state.frame = index; this.state.changed() }
    }))
    this.root.replaceChildren(element('span', { className: 'title', text: this.state.text('Frames') }), ...frames, ...this.buttons(sprite), this.duration(sprite))
  }

  private buttons(sprite: Sprite): HTMLElement[] {
    const at: number = this.state.frame
    const button = (label: string, edit: () => SpriteEdit | null, select: number): HTMLElement => element('button', {
      text: this.state.text(label), onClick: () => { this.state.frame = select; this.commit(edit()) }
    })
    return [
      button('New frame', () => SpriteStructure.addFrame(sprite, at + 1, null), at + 1),
      button('Duplicate frame', () => SpriteStructure.addFrame(sprite, at + 1, at), at + 1),
      button('Delete frame', () => SpriteStructure.removeFrame(sprite, at), at - 1)
    ]
  }

  private duration(sprite: Sprite): HTMLElement {
    const input: HTMLInputElement = element('input', { attributes: { type: 'number', min: '1', value: String(sprite.frames[this.state.frame]?.duration ?? 100) } })
    input.disabled = !this.state.editable
    input.addEventListener('change', () => { this.commit(SpriteStructure.frameDuration(sprite, this.state.frame, Number(input.value))) })
    return element('label', { text: `${this.state.text('Duration (ms)')} ` }, [input])
  }

  private commit(edit: SpriteEdit | null): void {
    if (edit === null) this.state.changed()
    else this.state.commit(edit, false)
  }
}
