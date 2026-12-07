/**
 * The timeline of the Paint webview, at the bottom as in LibreSprite and Pixelorama: the button row, the grid of
 * layers × frames with the tags, and the tag editor.
 *
 * @module
 */
import type { Sprite } from '@/domain/model/paint/sprite/sprite.model'
import { element } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'
import { LayerControls } from '@/webview/paint/panels/layer.controls'
import { TagsPanel } from '@/webview/paint/timeline/tags.panel'
import { TimelineBar } from '@/webview/paint/timeline/timeline.bar'
import { TimelineGrid } from '@/webview/paint/timeline/timeline.grid'

/** Draws the timeline. */
export class TimelinePanel {
  private readonly bar: TimelineBar
  private readonly grid: TimelineGrid
  private readonly tags: TagsPanel
  private readonly tagRoot: HTMLElement

  /**
   * Creates the timeline.
   *
   * @param state - The editor state.
   * @param root - The timeline's element.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement) {
    this.tagRoot = element('div', { className: 'tag-editor' })
    const layers: LayerControls = new LayerControls(state)
    this.bar = new TimelineBar(state, layers)
    this.grid = new TimelineGrid(state, layers)
    this.tags = new TagsPanel(state, this.tagRoot)
  }

  /** Draws the timeline again, keeping the grid's scroll position. */
  public draw(): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null) {
      this.root.replaceChildren()
      return
    }
    const scroll: number = this.root.querySelector('.scroll')?.scrollLeft ?? 0
    const holder: HTMLElement = element('div', { className: 'scroll' }, [this.grid.draw(sprite)])
    this.tags.draw()
    this.root.replaceChildren(element('div', { className: 'bar' }, [...this.bar.draw(sprite), this.tagRoot]), holder)
    holder.scrollLeft = scroll
  }
}
