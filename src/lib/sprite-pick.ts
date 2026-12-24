import { leadVoiceIn, type DialogueVoice } from '@/lib/dialogue-voices'
import { outfitName, outfitsIn, pickOutfit, pickView, readEmotion, resolveSprite, spritePool, viewsIn, type MoodRead, type SpriteLike, type SpriteView } from '@/lib/expressions'

/** The parts of a card the sprite pick reads. */
export interface SpriteCard {
  expressions: readonly SpriteLike[]
  defaultExpression?: string
  /** the card's default outfit (`studio.outfit`) */
  outfit?: string
}

export interface PickedSprite {
  sprite: SpriteLike & { url: string }
  /** whose sprite: the voice's name, '' = the card itself (or shared sprites) */
  character: string
  /** the outfits this speaker has, and the one shown */
  outfits: string[]
  outfit: string
  /** the views this speaker has in that outfit ('' = sprites that say none), and the one shown */
  views: (SpriteView | '')[]
  view: SpriteView | ''
}

const low = (s: string) => s.trim().toLowerCase()

/**
 * Who speaks in a Narrator card's message, for the sprite: lines are split, a line opening with a voice's label
 * ("Aria: ...") belongs to that voice, and the speaker is the voice that speaks LAST among those that own sprites.
 * Returns the voice's name and what its own lines say, or null when no line is attributable.
 */
export function lastSpeaker(text: string, voices: readonly DialogueVoice[], sprites: readonly SpriteLike[]): { name: string; text: string } | null {
  if (!voices.length) return null
  const owners = new Set(sprites.filter((s) => s.url && s.character?.trim()).map((s) => low(s.character!)))
  const mine = voices.filter((v) => owners.has(low(v.name)))
  if (!mine.length) return null
  const own = new Map<string, string[]>()
  let last: DialogueVoice | null = null
  for (const line of text.split(/\r?\n/)) {
    const v = leadVoiceIn(line, mine)
    if (!v) continue
    last = v
    own.set(v.name, [...(own.get(v.name) ?? []), line])
  }
  return last ? { name: last.name, text: (own.get(last.name) ?? []).join('\n') } : null
}

/**
 * The sprite a message shows. A card without characters or outfits behaves as it always did; a Narrator card
 * with sprites per voice shows the voice that speaks last, and its emotion comes from that voice's own lines
 * (the whole message when they say nothing). `outfits` is the chat's choice per speaker (key: the voice's name,
 * '' for the card itself); a card's `outfit` is the default for everyone who has it. `view` is the view wanted
 * (`placeView`), and `moodOf` gives the mood the Dashboard read for a speaker ('' = the card itself) in this message.
 */
export function pickSprite(
  text: string,
  card: SpriteCard,
  voices: readonly DialogueVoice[] = [],
  outfits?: Record<string, string>,
  view?: string,
  moodOf?: (character: string) => MoodRead | null,
): PickedSprite | null {
  const sprites = card.expressions
  if (!sprites.some((s) => s.url)) return null
  const who = lastSpeaker(text, voices, sprites)
  const character = who?.name ?? ''
  const mood = moodOf?.(character)
  const own = who ? readEmotion(who.text, mood) : []
  const labels = own.length ? own : readEmotion(text, mood)
  return pickSpriteFor(labels, card, character, outfits?.[character], view)
}

/**
 * The sprite of one known speaker (`character`: a voice's name, '' = the card itself), from emotion labels already
 * read. `wanted` is the outfit chosen for this speaker, else the card's `outfit`; `wantedView` the view chosen. `pickSprite` ends here, and so do
 * the sprite windows, which know whom they show before they look at any text.
 */
export function pickSpriteFor(labels: string[], card: SpriteCard, character: string, wanted?: string, wantedView?: string): PickedSprite | null {
  const sprites = card.expressions
  const pool = spritePool(sprites, character)
  if (!pool.length) return null
  const list = outfitsIn(pool)
  const outfit = pickOutfit(list, wanted ?? card.outfit) ?? ''
  const views = viewsIn(pool.filter((s) => outfitName(s).toLowerCase() === outfit.toLowerCase()))
  const view = pickView(views, wantedView) ?? ''
  const sprite = resolveSprite(labels, sprites, { character, outfit, view, defaultExpression: card.defaultExpression })
  return sprite ? { sprite, character, outfits: list, outfit, views, view } : null
}
