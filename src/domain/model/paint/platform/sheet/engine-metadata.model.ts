/**
 * The animation data a modern engine reads next to a sprite sheet: Aseprite's JSON (hash form: Phaser's
 * `load.aseprite`, Electron, Ebitengine), a Godot `SpriteFrames` resource (`.tres`, a region per frame, an animation
 * per tag) and a LÖVE Lua module (the quads and the tags).
 *
 * @module
 */
import { Animation } from '@/domain/model/paint/sprite/animation.model'
import type { PixelRect } from '@/domain/model/paint/sprite/pixel-image.model'
import type { Sprite, SpriteTag, TagDirection } from '@/domain/model/paint/sprite/sprite.model'

/** The animation data formats, by the profile's `meta`. */
export type EngineMeta = 'aseprite_json' | 'godot_tres' | 'love_lua'

/** What the writers need. */
export interface MetadataInput {
  /** The sprite. */
  readonly sprite: Sprite
  /** The sprite's name (the file name without its extension). */
  readonly name: string
  /** The sheet as the engine loads it: the file name (JSON, Lua) or the `res://` path (Godot). */
  readonly image: string
  /** Each frame's rectangle on the sheet. */
  readonly frames: readonly PixelRect[]
  /** The sheet's size in pixels. */
  readonly size: SheetSize
}

/** The size of a sheet. */
export interface SheetSize {
  /** The width in pixels. */
  readonly width: number
  /** The height in pixels. */
  readonly height: number
}

const ASEPRITE_DIRECTIONS: Readonly<Record<TagDirection, string>> = { forward: 'forward', reverse: 'reverse', pingPong: 'pingpong', pingPongReverse: 'pingpong_reverse' }

/** Writes the animation data. */
export class EngineMetadata {
  /**
   * The file extension of a format.
   *
   * @param meta - The format.
   * @returns `json`, `tres` or `lua`.
   */
  public static extension(meta: EngineMeta): string {
    return { aseprite_json: 'json', godot_tres: 'tres', love_lua: 'lua' }[meta]
  }

  /**
   * Writes a format.
   *
   * @param meta - The format.
   * @param input - The sprite, its name, the sheet and the frames.
   * @returns The file's text.
   */
  public static write(meta: EngineMeta, input: MetadataInput): string {
    if (meta === 'godot_tres') return EngineMetadata.godot(input)
    return meta === 'love_lua' ? EngineMetadata.love(input) : EngineMetadata.aseprite(input)
  }

  private static aseprite(input: MetadataInput): string {
    const frames = Object.fromEntries(input.frames.map((rect: PixelRect, index: number) => [`${input.name} ${String(index)}.aseprite`, {
      frame: { x: rect.x, y: rect.y, w: rect.width, h: rect.height }, rotated: false, trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: rect.width, h: rect.height }, sourceSize: { w: rect.width, h: rect.height }, duration: input.sprite.frames[index]?.duration ?? 100
    }]))
    const tags = input.sprite.tags.map((tag: SpriteTag) => ({ name: tag.name, from: tag.from, to: tag.to, direction: ASEPRITE_DIRECTIONS[tag.direction], color: `#${tag.color}` }))
    const size = { w: input.size.width, h: input.size.height }
    return `${JSON.stringify({ frames, meta: { app: 'WarpEngine Paint', version: '1', image: input.image, format: 'I8', size, scale: '1', frameTags: tags, layers: [] } }, null, 2)}\n`
  }

  private static godot(input: MetadataInput): string {
    const regions: string[] = input.frames.map((rect: PixelRect, index: number) => `[sub_resource type="AtlasTexture" id="AtlasTexture_${String(index)}"]\natlas = ExtResource("1")\nregion = Rect2(${String(rect.x)}, ${String(rect.y)}, ${String(rect.width)}, ${String(rect.height)})\n`)
    const animations: string[] = EngineMetadata.animations(input.sprite).map((animation: PlayedAnimation) => {
      const base: number = Math.max(1, Math.min(...animation.frames.map((frame: number) => input.sprite.frames[frame]?.duration ?? 100)))
      const frames: string = animation.frames.map((frame: number) => `{\n"duration": ${EngineMetadata.number((input.sprite.frames[frame]?.duration ?? 100) / base)},\n"texture": SubResource("AtlasTexture_${String(frame)}")\n}`).join(', ')
      return `{\n"frames": [${frames}],\n"loop": ${String(animation.loop)},\n"name": &"${animation.name}",\n"speed": ${EngineMetadata.number(1000 / base)}\n}`
    })
    return `[gd_resource type="SpriteFrames" load_steps=${String(input.frames.length + 2)} format=3]\n\n[ext_resource type="Texture2D" path="${input.image}" id="1"]\n\n${regions.join('\n')}\n[resource]\nanimations = [${animations.join(', ')}]\n`
  }

  private static love(input: MetadataInput): string {
    const frames: string = input.frames.map((rect: PixelRect, index: number) => `    { x = ${String(rect.x)}, y = ${String(rect.y)}, w = ${String(rect.width)}, h = ${String(rect.height)}, ms = ${String(input.sprite.frames[index]?.duration ?? 100)} }`).join(',\n')
    const tags: string = input.sprite.tags.map((tag: SpriteTag) => `    [${JSON.stringify(tag.name)}] = { from = ${String(tag.from + 1)}, to = ${String(tag.to + 1)}, dir = ${JSON.stringify(ASEPRITE_DIRECTIONS[tag.direction])}, frames = { ${Animation.order(tag, tag.direction).map((frame: number) => String(frame + 1)).join(', ')} } }`).join(',\n')
    const [width, height] = [input.sprite.width, input.sprite.height]
    return `-- generated by WarpEngine Paint — do not edit, export again instead\nreturn {\n  image = ${JSON.stringify(input.image)},\n  width = ${String(width)},\n  height = ${String(height)},\n  frames = {\n${frames}\n  },\n  tags = {\n${tags}\n  }\n}\n`
  }

  private static animations(sprite: Sprite): PlayedAnimation[] {
    if (sprite.tags.length === 0) return [{ name: 'default', frames: Animation.order({ from: 0, to: sprite.frames.length - 1 }, 'forward'), loop: true }]
    return sprite.tags.map((tag: SpriteTag) => ({ name: tag.name.replace(/["\\]/g, '_'), frames: Animation.order(tag, tag.direction), loop: tag.repeat === 0 }))
  }

  private static number(value: number): string {
    const rounded: number = Math.round(value * 1000) / 1000
    return Number.isInteger(rounded) ? `${String(rounded)}.0` : String(rounded)
  }
}

/** One Godot animation. */
interface PlayedAnimation {
  readonly name: string
  readonly frames: readonly number[]
  readonly loop: boolean
}
