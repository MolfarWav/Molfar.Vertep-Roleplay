// From what the Creator's wizard holds to what the app stores (#629): the character (Profile compiled into its text,
// scenario, first message, tags, example dialogue) and its own lorebook. Pure: the store saves them.

import { blankCharacter } from '@/lib/character-new'
import { applyProfile, compileProfile, type Profile } from '@/lib/profile'
import type { Character, ID, LoreEntry, Lorebook } from '@/lib/types'
import type { CrExpansion, CrLoreEntry } from '@/lib/creator/packs/character.js'

/** The Profile the expansion wrote, with its notes and the name as identity.first when the model left it out. */
export function profileOf(exp: CrExpansion): Profile {
  const p = { ...(exp.profile as Profile) }
  const identity = { ...(p.identity ?? {}) }
  // the family name has a field of its own: "Marta Sey" with Sey there is Marta, not "Marta Sey Sey"
  const family = identity.family?.trim()
  if (!identity.first) identity.first = family && exp.name.endsWith(` ${family}`) ? exp.name.slice(0, -family.length).trim() : exp.name
  p.identity = identity
  const notes = { ...(exp.notes.personality ? { personality: exp.notes.personality } : {}), ...(exp.notes.description ? { description: exp.notes.description } : {}) }
  if (Object.keys(notes).length) p.notes = notes
  return p
}

/** The card text a layer reads: what will be saved. */
export function layerCard(exp: CrExpansion) {
  const { description, personality } = compileProfile(profileOf(exp))
  return { name: exp.name, description, personality, scenario: exp.scenario, first_mes: exp.first_mes }
}

/** A lorebook entry with the editor's defaults. A constant entry is always on; the rest fire on their keys. */
export function loreEntry(e: CrLoreEntry, id: ID, order: number): LoreEntry {
  return {
    id, title: e.title, memo: '', keys: e.keys, keysRegex: false, secondaryKeys: [], logic: 'AND_ANY',
    status: e.constant ? 'constant' : 'normal', content: e.content, position: 'after_char', depth: 4, role: 'system',
    order, probability: 100, useProbability: false, group: '', groupWeight: 100, groupPrioritize: false,
    sticky: 0, cooldown: 0, delay: 0, enabled: true, characterFilter: [], characterFilterExclude: false, tagFilter: [],
    triggerFilters: [], nonRecursable: false, preventFurtherRecursion: false, delayUntilRecursion: false, ignoreBudget: false,
    scanDepthOverride: null, caseSensitiveOverride: null, wholeWordsOverride: null, wordFormsOverride: null,
    groupScoringOverride: null, automationId: '', matchSources: { description: false, personality: false, scenario: false, persona: false },
    ...(e.secret ? { secret: { knownBy: e.secret.knownBy, cover: e.secret.cover, reveal: e.secret.reveal } } : {}),
  }
}

/** The card's own book: embedded, linked to the card, the same settings a new book gets. Ids are reserved by the caller,
 *  so saving the same draft twice writes one book. */
export function buildLorebook(id: ID, name: string, entries: CrLoreEntry[], characterId: ID, entryId: (i: number) => ID): Lorebook {
  return {
    id, name, folderId: null, globalActive: false, linkedCharacterIds: [characterId],
    entries: entries.map((e, i) => loreEntry(e, entryId(i), 100 + i)),
    settings: { scanDepth: 4, contextPercent: 25, budgetCap: 0, minActivations: 0, maxRecursion: 2, insertionStrategy: 'character_first', caseSensitive: false, wholeWords: true, groupScoring: false, recursiveScan: true, includeNames: true, overflowAlert: true },
    vectorized: { embedding: 'all-MiniLM-L6-v2', queryMessages: 2, scoreThreshold: 0.35, topK: 10 }, isEmbedded: true,
    formatTemplate: '',
  }
}

/** The new character: a blank card with the expansion written in, its Profile compiled into description and personality. */
export function buildCharacter(id: ID, now: number, exp: CrExpansion, extras: { exampleDialogue?: string; bookId?: ID | null } = {}): Character {
  const base = blankCharacter(id, now, exp.name)
  const card: Character = {
    ...base,
    scenario: exp.scenario,
    firstMessage: exp.first_mes,
    tags: exp.tags,
    exampleDialogue: extras.exampleDialogue ?? '',
    embeddedLorebookId: extras.bookId ?? null,
  }
  return { ...card, ...applyProfile(card, profileOf(exp), now) }
}
