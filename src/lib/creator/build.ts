// From what the Creator's wizard holds to what the app stores (#629): the character (Profile compiled into its text,
// scenario, first message, tags, example dialogue) and its own lorebook. Pure: the store saves them.
//
// The wizard's own parts have no field of their own in a card: they go where the app already keeps such things. People and
// who the user is to the character are the Profile's Relationships (`{{user}}` there is the player), the other direction of a
// tie is the Relations tab, how well the character knows the user and how they meet is the start of the Soul.

import { withRelations } from '@/lib/card-relations'
import { blankCharacter } from '@/lib/character-new'
import { applyProfile, compileProfile, withSummary, type Profile } from '@/lib/profile'
import { withCardType, withSouls, type Pronouns, type Soul } from '@/lib/soul'
import type { Character, ID, LoreEntry, Lorebook } from '@/lib/types'
import type { CrBond, CrExpansion, CrLoreEntry } from '@/lib/creator/packs/character.js'

/** Which of the three the character's own words say; `they` when they say nothing the app knows. */
export function pronounOf(text: string | undefined): Pronouns {
  const s = (text ?? '').toLowerCase()
  if (/(?<!\p{L})(she|her|female|woman|вона|її|жінка|жіноч\p{L}*)(?!\p{L})/u.test(s)) return 'she'
  if (/(?<!\p{L})(he|him|his|male|man|він|його|чоловік|чоловіч\p{L}*)(?!\p{L})/u.test(s)) return 'he'
  return 'they'
}
export const pronounIn = (p: Profile): Pronouns => { const said = pronounOf(p.identity?.pronouns); return said === 'they' && !p.identity?.pronouns?.trim() ? pronounOf(p.identity?.gender) : said }

/** What brings the character closer and what pushes them back, as one note of the player's row. */
const changes = (b: CrBond) => [b.closer.trim() && `Closer: ${b.closer.trim()}`, b.away.trim() && `Further away: ${b.away.trim()}`].filter(Boolean).join(' ')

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

/** The Profile as it is saved: with the Summary, the people and who the player is to the character. */
export function savedProfile(exp: CrExpansion): Profile {
  const p = profileOf(exp)
  const b = exp.bond
  const rows = [
    ...(b && (b.who.trim() || changes(b)) ? [{ name: '{{user}}', relation: b.who.trim(), notes: changes(b) }] : []),
    ...(exp.people ?? []).filter((r) => r.name.trim()).map((r) => ({ name: r.name.trim(), relation: r.relation.trim(), notes: r.notes.trim() })),
  ]
  const whole: Profile = rows.length ? { ...p, relationships: [...rows, ...(p.relationships ?? [])] } : p
  const summary = exp.summary?.trim()
  return summary ? withSummary(whole, { text: summary, on: true }) : whole
}

/** How the Soul starts: the class and how well the user is known. The rest is rated from the card, as for every new one (`begun`). */
export function begunSoul(exp: CrExpansion): Soul | null {
  const b = exp.bond
  if (!b || (!b.class && b.knows === null)) return null
  return { pronouns: pronounIn(profileOf(exp)), ...(b.class ? { class: b.class } : {}), ...(b.knows === null ? {} : { familiarity: b.knows }), ratedBy: 'user', begun: true }
}

/** The card text a layer reads: what will be saved. */
export function layerCard(exp: CrExpansion) {
  const { description, personality } = compileProfile(savedProfile(exp))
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
export function buildCharacter(id: ID, now: number, exp: CrExpansion, extras: { exampleDialogue?: string; bookId?: ID | null; opening?: string; portrait?: string } = {}): Character {
  const base = blankCharacter(id, now, exp.name)
  const card: Character = {
    ...base,
    scenario: exp.scenario,
    firstMessage: exp.first_mes,
    tags: exp.tags,
    exampleDialogue: extras.exampleDialogue ?? '',
    embeddedLorebookId: extras.bookId ?? null,
    ...(extras.portrait ? { avatar: extras.portrait } : {}),
    altGreetings: extras.opening?.trim() ? [extras.opening] : [],
  }
  let whole: Character = { ...card, ...applyProfile(card, savedProfile(exp), now) }
  whole = { ...whole, ...withCardType(whole, 'single') }
  const back = (exp.people ?? []).filter((r) => r.name.trim() && r.back.trim()).map((r) => ({ from: r.name, to: exp.name, role: r.back }))
  if (back.length) whole = { ...whole, ...withRelations(whole, { pairs: back }) }
  const soul = begunSoul(exp)
  return soul ? { ...whole, ...withSouls(whole, { [exp.name.trim()]: soul }) } : whole
}
