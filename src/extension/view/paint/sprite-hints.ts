/**
 * What every control of the WarpEngine Paint editor does, in the editor's language: the second line of its tooltip,
 * keyed `hint:<the control's English name>` among the texts sent to the webview.
 *
 * @packageDocumentation
 */
import { t } from '@/extension/ui/shared/l10n'

/** The tooltips' descriptions, in groups. */
export class SpriteHints {
  /**
   * Every description, and the names only tooltips use.
   *
   * @returns The translations, by `hint:<English name>` (and the names by their English text).
   */
  public static all(): Record<string, string> {
    return {
      'Custom brush': t('Custom brush'), 'Zoom out': t('Zoom out'), 'Zoom in': t('Zoom in'), 'Preview zoom': t('Preview zoom'),
      'Cel': t('Cel'), 'Tag': t('Tag'), 'Tag color': t('Tag color'), 'Animation': t('Animation'),
      ...SpriteHints.tools(), ...SpriteHints.brush(), ...SpriteHints.selection(), ...SpriteHints.view(), ...SpriteHints.colors(), ...SpriteHints.preview(), ...SpriteHints.timeline(), ...SpriteHints.layers(), ...SpriteHints.tags(), ...SpriteHints.info()
    }
  }

  private static tools(): Record<string, string> {
    return {
      'hint:Pencil': t('Draws pixels in the primary color (right button: the secondary).'),
      'hint:Eraser': t('Makes pixels transparent (on the background layer: the background color).'),
      'hint:Fill': t('Fills the connected area of the same color; Shift: every pixel of that color on the layer.'),
      'hint:Eyedropper': t('Picks the color under the pointer as the primary (right button: the secondary); Alt does it with any tool.'),
      'hint:Line': t('Draws a straight line: press, drag, release.'),
      'hint:Rectangle': t('Draws a rectangle by dragging; Filled fills it.'),
      'hint:Ellipse': t('Draws an ellipse by dragging; Filled fills it.'),
      'hint:Curve': t('Draws a curve: drag its two ends, then drag once for each of its two bends.'),
      'hint:Polygon': t('Draws a polygon: click its corners; a click on the first corner closes it.'),
      'hint:Filled contour': t('Draws a freehand outline and fills it when you let go.'),
      'hint:Select': t('Selects a rectangle; Shift adds to the selection, Alt takes from it.'),
      'hint:Lasso': t('Selects a freehand area; Shift adds to the selection, Alt takes from it.'),
      'hint:Magic wand': t('Selects the connected area of the clicked color; Shift adds to the selection, Alt takes from it.'),
      'hint:Move': t('Moves the selected pixels, or the whole cel without a selection.')
    }
  }

  private static brush(): Record<string, string> {
    return {
      'hint:Brush': t('The brush size in pixels ([ and ] change it).'),
      'hint:Square': t('A square brush.'),
      'hint:Round': t('A round brush.'),
      'hint:Custom brush': t('Draws with the brush made from the selection; click to go back to the plain brush.'),
      'hint:Ink': t('How the tool puts down color: plain, dithered, or shading along the palette.'),
      'hint:Dither level': t('How much of the dither pattern is the primary color.'),
      'hint:Pixel-perfect': t('Takes back the L-shaped corner pixels of a 1-pixel freehand line.'),
      'hint:Filled': t('Draws the shape filled, not only its outline.')
    }
  }

  private static selection(): Record<string, string> {
    return {
      'hint:Copy': t('Copies the selected pixels (the whole cel without a selection).'),
      'hint:Cut': t('Copies the selection and clears it.'),
      'hint:Paste': t('Pastes what you copied as a floating selection; Enter drops it.'),
      'hint:Delete': t('Clears the selected pixels.'),
      'hint:Deselect': t('Drops the selection.'),
      'hint:Flip horizontally': t('Mirrors the selection left to right.'),
      'hint:Flip vertically': t('Mirrors the selection top to bottom.'),
      'hint:Rotate 90°': t('Turns the selection a quarter clockwise.'),
      'hint:Scale ×2': t('Doubles the selection, every pixel as 2×2.'),
      'hint:Scale2x': t('Doubles the selection and smooths its diagonals (the Scale2x algorithm).'),
      'hint:Brush from selection': t('Makes the selected pixels the brush.'),
      'hint:Mask by Color': t('Selects every pixel of the primary color.'),
      'hint:Replace Color (Shift: every layer and frame)': t('Replaces the primary color with the secondary: in the selection, or on the whole cel.'),
      'hint:Autocrop': t('Cuts the canvas to what is drawn.'),
      'hint:Crop to selection': t('Cuts the canvas to the selection.'),
      'hint:New sprite from selection': t('Opens the selection as a new sprite.'),
      'hint:Selection as grid': t('Makes the selection\'s size the tile grid.')
    }
  }

  private static view(): Record<string, string> {
    return {
      'hint:Animation': t('The animation layout: the timeline with frames, tags and the onion skin at the bottom. Off, the layout of a still picture, with the layers in the side bar.'),
      'hint:Mirror X': t('Draws mirrored left ↔ right as well.'),
      'hint:Mirror Y': t('Draws mirrored top ↔ bottom as well.'),
      'hint:Tile X': t('Drawing wraps around the left and right edges, and the sprite shows repeated: for seamless tiles.'),
      'hint:Tile Y': t('Drawing wraps around the top and bottom edges, and the sprite shows repeated: for seamless tiles.'),
      'hint:Snap to grid': t('Selections, shapes and moves snap to the tile grid.'),
      'hint:Show grid': t('Shows the pixel grid (from 400%) and the tile grid.'),
      'hint:Show transparency checkerboard': t('Shows transparent pixels as a checkerboard.'),
      'hint:Show the project\'s guides': t('Shows the guides of the project\'s we.paint.json.'),
      'hint:Zoom out': t('Halves the zoom.'),
      'hint:Zoom in': t('Doubles the zoom.')
    }
  }

  private static colors(): Record<string, string> {
    return {
      'hint:Palette color': t('Click: the primary color; right-click: the secondary; drag it to move it in the palette.'),
      'hint:Swap colors': t('Swaps the primary and the secondary color.'),
      'hint:Color': t('Changes the primary color\'s palette entry (in an RGB sprite: picks the primary color).'),
      'hint:Add color': t('Adds the primary color to the end of the palette.'),
      'hint:Remove last color': t('Removes the last color of the palette.'),
      'hint:Ramp': t('Fills the entries between the primary and the secondary color with a gradient.'),
      'hint:Palette': t('Replaces the colors with a palette of the platform or a preset (the built-in palettes of LibreSprite). A hardware palette cannot be replaced.'),
      'hint:Nearest colors of a ramp': t('The palette\'s nearest colors on the way from the primary to the secondary color; click one to pick it.'),
      'hint:Import palette…': t('Loads a palette from a .pal, .gpl or .hex file.'),
      'hint:Export palette…': t('Saves the palette to a file.'),
      'hint:Reference image…': t('Shows an image under the canvas to draw over.'),
      'hint:Clear reference': t('Removes the reference image.'),
      'hint:Convert to indexed…': t('Turns an RGB image into an indexed one with a palette.')
    }
  }

  private static preview(): Record<string, string> {
    return {
      'hint:Play': t('Plays the animation in the preview.'),
      'hint:Pause': t('Stops the animation.'),
      'hint:Step': t('Shows the next frame.'),
      'hint:Preview zoom': t('The size of the preview.'),
      'hint:Save as GIF…': t('Saves the animation as a GIF.')
    }
  }

  private static timeline(): Record<string, string> {
    return {
      'hint:New frame': t('Adds an empty frame after the current one.'),
      'hint:Duplicate frame': t('Copies the current frame after it.'),
      'hint:Delete frame': t('Deletes the current frame.'),
      'hint:Link to previous frame': t('Makes this cel the same image as the previous frame\'s; a change shows in both.'),
      'hint:Unlink': t('Gives this cel its own copy of the image.'),
      'hint:Reverse frames': t('Reverses the order of the frames: of the selected tag, or all of them.')
    }
  }

  private static layers(): Record<string, string> {
    return {
      'hint:New layer': t('Adds a layer above the current one.'),
      'hint:Delete layer': t('Deletes the current layer.'),
      'hint:Move up': t('Moves the layer one up.'),
      'hint:Move down': t('Moves the layer one down.'),
      'hint:Loop from here': t('The preview loop starts at this frame.'),
      'hint:Loop to here': t('The preview loop ends at this frame.'),
      'hint:No loop': t('Drops the loop: the preview plays every frame.'),
      'hint:Onion before': t('How many earlier frames show faintly under the current one.'),
      'hint:Onion after': t('How many later frames show faintly under the current one.'),
      'hint:Onion opacity': t('How strongly the onion-skin frames show.'),
      'hint:Duration (ms)': t('How long the current frame shows, in milliseconds.'),
      'hint:Opacity': t('The opacity of the current layer.'),
      'hint:Frame': t('Goes to this frame (← and → step).'),
      'hint:Cel': t('Edits this layer in this frame.'),
      'hint:Visible': t('Shows or hides the layer.'),
      'hint:Locked': t('Locks the layer so it cannot be drawn on.'),
      'hint:Background': t('Makes the bottom layer the background: the eraser paints the background color there instead of transparency.'),
      'hint:Layer name': t('The layer\'s name: double-click it to rename the layer, Enter keeps the new name. Drag the layer onto another one to move it there.')
    }
  }

  private static tags(): Record<string, string> {
    return {
      'hint:New tag': t('Adds an animation tag on the current frame.'),
      'hint:Tag': t('Click to select the tag (its frames play in the preview), again to drop it.'),
      'hint:Name': t('The tag\'s name, as the game\'s animation data calls it.'),
      'hint:From': t('The tag\'s first frame.'),
      'hint:To': t('The tag\'s last frame.'),
      'hint:Direction': t('The order the tag plays its frames in.'),
      'hint:Repeat': t('How many times the tag plays; 0 is endless, as in Aseprite.'),
      'hint:Tag color': t('The tag\'s color on the timeline.'),
      'hint:Delete tag': t('Deletes the selected tag; the frames stay.')
    }
  }

  private static info(): Record<string, string> {
    return {
      'hint:Export': t('Writes the sprite where its export goes: the TIC-80 cart, the gfx file or the PNG (WarpEngine: Export Sprite).'),
      'hint:Change export…': t('Sets where the export writes and in which form; saved into we.paint.json.'),
      'hint:Canvas Size…': t('Widens or cuts the canvas around an anchor; the pixels keep their size.'),
      'hint:Sprite Size…': t('Resizes every layer and frame by the nearest pixel.'),
      'hint:Remove Background…': t('Makes a plain background transparent: the top-left pixel\'s color, flooded away from the edges.')
    }
  }
}
