/** Guided character creation (#629), slice 1: the pieces that do not need a model.
 *
 *  A new character starts as a draft in memory with an id reserved up front. Nothing is written until
 *  the user saves, and saving the same draft twice writes one record (the id stays the same, the second
 *  write replaces the first). */
import { DEFAULT_AVATAR } from './utils'
import type { Character, ID } from './types'

/** The blank card "Write it myself" opens: the same defaults the New character button always used. */
export function blankCharacter(id: ID, now: number, name = 'New character'): Character {
  return {
    id, name, avatar: DEFAULT_AVATAR, altAvatars: [],
    description: '', personality: '', scenario: '', firstMessage: '', altGreetings: [], groupGreetings: [],
    exampleDialogue: '', systemPromptOverride: '', postHistoryInstructions: '',
    depthPrompt: { text: '', depth: 4, role: 'system' }, creatorNotes: '', creator: '', version: '1.0',
    tags: [], favorite: false, folderId: null, createdAt: now, lastChatAt: 0, css: '',
    embeddedLorebookId: null, linkedLorebookIds: [], colors: { name: '', dialogue: '', bubble: '' },
    stats: [], isGroup: false, descVariants: [], personalityVariants: [], scenarioVariants: [],
    versions: [], voiceProvider: '', voiceId: '', gallery: [], expressions: [],
    defaultExpression: 'neutral', characterRegexIds: [],
  }
}

/** Put a saved draft into the character list: replace the record with the same id, or add it once.
 *  Pure, so a second save of the same draft can never make a duplicate. */
export function upsertCharacter(list: Character[], char: Character): Character[] {
  const at = list.findIndex((c) => c.id === char.id)
  if (at < 0) return [...list, char]
  const next = list.slice()
  next[at] = char
  return next
}
