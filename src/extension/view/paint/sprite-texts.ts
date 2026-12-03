/**
 * The texts of the WarpEngine Paint editor in the editor's language, sent to its webview, which looks them up by
 * their English text.
 *
 * @packageDocumentation
 */
import { t } from '@/extension/ui/shared/l10n'
import { SpriteHints } from '@/extension/view/paint/sprite-hints'

/** The editor's texts, in groups. */
export class SpriteTexts {
  /**
   * Every text of the editor.
   *
   * @returns The translations, by their English text.
   */
  public static all(): Record<string, string> {
    return { ...SpriteTexts.tools(), ...SpriteTexts.options(), ...SpriteTexts.actions(), ...SpriteTexts.panels(), ...SpriteTexts.animation(), ...SpriteTexts.palette(), ...SpriteTexts.info(), ...SpriteHints.all() }
  }

  /**
   * The tools and the brush.
   *
   * @returns The translations, by their English text.
   */
  public static tools(): Record<string, string> {
    return {
      'Pencil': t('Pencil'), 'Eraser': t('Eraser'), 'Fill': t('Fill'), 'Eyedropper': t('Eyedropper'),
      'Line': t('Line'), 'Rectangle': t('Rectangle'), 'Ellipse': t('Ellipse'), 'Curve': t('Curve'),
      'Polygon': t('Polygon'), 'Filled contour': t('Filled contour'), 'Select': t('Select'), 'Lasso': t('Lasso'),
      'Magic wand': t('Magic wand'), 'Move': t('Move'), 'Brush': t('Brush'), 'Square': t('Square'),
      'Round': t('Round'), 'Zoom': t('Zoom')
    }
  }

  /**
   * The tool options.
   *
   * @returns The translations, by their English text.
   */
  public static options(): Record<string, string> {
    return {
      'Filled': t('Filled'), 'Ink': t('Ink'), 'Paint': t('Paint'), 'Dither': t('Dither'),
      'Shading': t('Shading'), 'Dither level': t('Dither level'), 'Pixel-perfect': t('Pixel-perfect'), 'Mirror X': t('Mirror X'),
      'Mirror Y': t('Mirror Y'), 'Tile X': t('Tile X'), 'Tile Y': t('Tile Y'), 'Snap to grid': t('Snap to grid'),
      'Show grid': t('Show grid'), 'Show transparency checkerboard': t('Show transparency checkerboard'), 'Show the project\'s guides': t('Show the project\'s guides')
    }
  }

  /**
   * The selection commands.
   *
   * @returns The translations, by their English text.
   */
  public static actions(): Record<string, string> {
    return {
      'Copy': t('Copy'), 'Cut': t('Cut'), 'Paste': t('Paste'), 'Delete': t('Delete'),
      'Deselect': t('Deselect'), 'Flip horizontally': t('Flip horizontally'), 'Flip vertically': t('Flip vertically'), 'Rotate 90°': t('Rotate 90°'),
      'Scale ×2': t('Scale ×2'), 'Scale2x': t('Scale2x'), 'Brush from selection': t('Brush from selection'), 'Mask by Color': t('Mask by Color'),
      'Replace Color': t('Replace Color'), 'Replace Color (Shift: every layer and frame)': t('Replace Color (Shift: every layer and frame)'), 'Autocrop': t('Autocrop'), 'Crop to selection': t('Crop to selection'),
      'New sprite from selection': t('New sprite from selection'), 'Selection as grid': t('Selection as grid')
    }
  }

  /**
   * The panels and the notices.
   *
   * @returns The translations, by their English text.
   */
  public static panels(): Record<string, string> {
    return {
      'Palette': t('Palette'), 'Layers': t('Layers'), 'New layer': t('New layer'), 'Delete layer': t('Delete layer'),
      'Move up': t('Move up'), 'Move down': t('Move down'), 'Rename': t('Rename'), 'Visible': t('Visible'),
      'Locked': t('Locked'), 'Opacity': t('Opacity'), 'Frames': t('Frames'), 'New frame': t('New frame'),
      'Duplicate frame': t('Duplicate frame'), 'Delete frame': t('Delete frame'), 'Duration (ms)': t('Duration (ms)'), 'Layer name': t('Layer name'),
      'Convert to indexed…': t('Convert to indexed…'), 'Not kept when saved:': t('Not kept when saved:'), 'Read only': t('Read only'), shared: t('shared')
    }
  }

  /**
   * The timeline, the tags and the preview.
   *
   * @returns The translations, by their English text.
   */
  public static animation(): Record<string, string> {
    return {
      'Link to previous frame': t('Link to previous frame'), 'Unlink': t('Unlink'), 'Reverse frames': t('Reverse frames'), 'Loop from here': t('Loop from here'),
      'Loop to here': t('Loop to here'), 'No loop': t('No loop'), 'Onion before': t('Onion before'), 'Onion after': t('Onion after'),
      'Onion opacity': t('Onion opacity'), 'Tags': t('Tags'), 'New tag': t('New tag'), 'Delete tag': t('Delete tag'),
      'Name': t('Name'), 'From': t('From'), 'To': t('To'), 'Direction': t('Direction'),
      'Repeat': t('Repeat'), 'Color': t('Color'), 'Forward': t('Forward'), 'Reverse': t('Reverse'),
      'Ping-pong': t('Ping-pong'), 'Ping-pong reverse': t('Ping-pong reverse'), 'Preview': t('Preview'), 'Play': t('Play'),
      'Pause': t('Pause'), 'Step': t('Step')
    }
  }

  /**
   * The palette tools and the reference image.
   *
   * @returns The translations, by their English text.
   */
  public static palette(): Record<string, string> {
    return {
      'Import palette…': t('Import palette…'), 'Export palette…': t('Export palette…'), 'Reference image…': t('Reference image…'), 'Clear reference': t('Clear reference'),
      'Add color': t('Add color'), 'Remove last color': t('Remove last color'), 'Ramp': t('Ramp'), 'Nearest colors of a ramp': t('Nearest colors of a ramp'),
      'Custom palette': t('Custom palette'),
      'Save as GIF…': t('Save as GIF…'),
      'Background': t('Background'),
      'Swap colors': t('Swap colors'), 'Primary': t('Primary'), 'Secondary': t('Secondary'), 'transparent': t('transparent'),
      'Selection': t('Selection'), 'Frame': t('Frame'), 'Layer': t('Layer')
    }
  }

  /**
   * The Info panel.
   *
   * @returns The translations, by their English text.
   */
  public static info(): Record<string, string> {
    return {
      'Info': t('Info'), 'Profile': t('Profile'), 'Preset': t('Preset'), 'Color set': t('Color set'),
      'Export': t('Export'), 'No export yet': t('No export yet'), 'Columns': t('Columns'), 'Padding': t('Padding'),
      'Extrude': t('Extrude'), 'Tiles': t('Tiles'), 'Place': t('Place'), 'spr()': t('spr()'), 'Change export…': t('Change export…'), 'Size': t('Size'), 'Layers': t('Layers'),
      'Canvas Size…': t('Canvas Size…'), 'Sprite Size…': t('Sprite Size…'), 'Remove Background…': t('Remove Background…')
    }
  }
}
