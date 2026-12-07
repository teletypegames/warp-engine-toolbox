/**
 * The Layers panel of the Paint webview's side bar, in the layout of a still picture (no timeline): a row per layer,
 * topmost first, with its visibility, lock, background switch and name, then the layer buttons and the current
 * layer's opacity.
 *
 * @module
 */
import type { Sprite, SpriteLayer } from '@/domain/model/paint/sprite/sprite.model'
import { element, icon } from '@/webview/paint/dom'
import type { EditorState } from '@/webview/paint/editor.state'
import { LayerControls } from '@/webview/paint/panels/layer.controls'
import { tip } from '@/webview/paint/tooltip'

/** Draws the Layers panel. */
export class LayersPanel {
  private readonly controls: LayerControls

  /**
   * Creates the panel.
   *
   * @param state - The editor state.
   * @param root - The panel's element.
   */
  public constructor(private readonly state: EditorState, private readonly root: HTMLElement) {
    this.controls = new LayerControls(state)
  }

  /** Draws the panel again; empty without a sprite or in the animation layout, where the timeline has the layers. */
  public draw(): void {
    const sprite: Sprite | null = this.state.sprite
    if (sprite === null || this.state.animation.timeline) {
      this.root.replaceChildren()
      return
    }
    const rows: HTMLElement[] = sprite.layers.map((layer: SpriteLayer, index: number) => this.controls.head(sprite, layer, index)).reverse()
    const opacity: HTMLElement = element('label', { className: 'opacity', title: tip(this.state, 'Opacity') }, [icon('eye'), this.controls.opacity(sprite)])
    this.root.replaceChildren(element('h2', { text: this.state.text('Layers') }), element('div', { className: 'layer-list' }, rows), element('div', { className: 'buttons' }, [this.controls.buttons(sprite), opacity]))
  }
}
