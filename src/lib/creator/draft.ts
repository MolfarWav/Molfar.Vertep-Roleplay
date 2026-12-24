// The unfinished character of the Creator's wizard (#629): everything typed and everything a model was paid for, kept
// until the card is saved or the draft is dropped. Pure: the wizard's store (wizard.ts) runs the calls and the storage.
//
// Two rules hold it together. A paid result is never thrown away by moving around: a new concept is a VERSION beside the
// old one, and a card written again leaves the card before it one press away. And going forward costs a call only when
// something it was written from has changed: `askedFrom` and `card.from` remember what that was.

import type { CrConcept, CrDepth, CrExpansion, CrLoreEntry, CrQuestion } from '@/lib/creator/packs/character.js'
import { crCleanBond, crCleanConcepts, crCleanPeople } from '@/lib/creator/packs/character.js'
import { addPin } from '@/lib/creator/pins'
import { profileOf } from '@/lib/creator/build'
import { compileProfileText, textHash, type Profile } from '@/lib/profile'
import type { ID } from '@/lib/types'

export type CreatorStep = 'idea' | 'concepts' | 'card'
/** What the character is made from: a few words, a text of the user's own, a picture. */
export type CreatorSource = 'idea' | 'notes' | 'picture'
export const SOURCES: readonly CreatorSource[] = ['idea', 'notes', 'picture']

/** The parts of a written card, in the order of the list. */
export type PartId = 'who' | 'summary' | 'bond' | 'people' | 'first' | 'dialogue' | 'lore' | 'portrait' | 'opening'
export const PARTS: readonly PartId[] = ['who', 'summary', 'bond', 'people', 'first', 'dialogue', 'lore', 'portrait', 'opening']
/** The parts a model writes: they can be written again, and kept from it. */
export type WrittenPart = Exclude<PartId, 'portrait'>
/** What one part holds, as a change of a written card. */
interface PartValue { card?: Partial<CrExpansion>; rest?: Partial<Pick<WrittenCard, 'dialogue' | 'dialogueFrom' | 'book' | 'opening'>> }

/** One place on the concepts step: what was proposed for it, oldest first, and which one is shown. */
export interface ConceptSlot { versions: CrConcept[]; at: number }

/** A written card with its layers, and the signature of what it was written from. */
export interface WrittenCard {
  card: CrExpansion
  dialogue: string
  /** a hash of the card the dialogue was written from: another one means the dialogue may be older than the card */
  dialogueFrom: string
  book: { name: string; entries: CrLoreEntry[] } | null
  /** a second first message; '' = none */
  opening: string
  /** the parts the user keeps word for word */
  kept: WrittenPart[]
  /** a part as it was before it was last written again. In memory only */
  prior: Partial<Record<WrittenPart, PartValue>>
  /** the name of the concept it was written from: kept parts go along to a new card of the same one */
  of: string
  from: string
}

export interface CreatorDraft {
  v: 1
  /** the last change */
  at: number
  /** reserved when the draft begins: saving twice writes the same card and the same book */
  ids: { char: ID; book: ID; entries: ID[] }
  step: CreatorStep
  source: CreatorSource
  idea: string
  /** the user's own text */
  notes: string
  /** what the picture shows, as corrected */
  seen: string
  /** a data URL; '' = none. It belongs to the draft: writing the card again keeps it */
  portrait: string
  wish: string
  pins: string[]
  lang: string
  depth: CrDepth
  adult: boolean
  slots: ConceptSlot[]
  picked: number
  questions: CrQuestion[]
  answers: Record<number, string>
  askedFrom: string
  written: WrittenCard | null
  /** the card before the last "Write again" */
  before: WrittenCard | null
  /** calls sent for this draft */
  calls: number
}

export const VERSIONS_MAX = 6
const ANSWER_MAX = 120
export const NOTES_MAX = 12_000

export function newDraft(ids: { char: ID; book: ID }, now: number): CreatorDraft {
  return {
    v: 1, at: now, ids: { ...ids, entries: [] }, step: 'idea', source: 'idea', idea: '', notes: '', seen: '', portrait: '', wish: '', pins: [], lang: '', depth: 'full', adult: false,
    slots: [], picked: 0, questions: [], answers: {}, askedFrom: '', written: null, before: null, calls: 0,
  }
}

/** The concept shown in a place. */
export const conceptIn = (s: ConceptSlot | undefined): CrConcept | undefined => s?.versions[s.at]
export const pickedConcept = (d: CreatorDraft): CrConcept | undefined => conceptIn(d.slots[d.picked])

/** What the concepts are made from. The language is asked for beside them, for the card, so it does not make them old. */
export const ideaFrom = (d: CreatorDraft): string => JSON.stringify([ideaOf(d), d.wish.trim(), d.pins, notesOf(d)])
/** There is something to make concepts from. */
export const canAsk = (d: CreatorDraft): boolean => !!(ideaOf(d) || notesOf(d))
/** What is typed for another way to start stays in the draft, and only what the user sees now is sent. */
export const ideaOf = (d: CreatorDraft): string => (d.source === 'notes' ? '' : d.idea.trim())
/** The longer text as a model reads it: a picture's description says that it is one. */
export function notesOf(d: CreatorDraft): string {
  if (d.source === 'picture') return d.seen.trim() ? `What a picture of the character shows:\n${d.seen.trim()}` : ''
  return d.source === 'notes' ? d.notes.trim() : ''
}
/** What the character is made from, in the user's own words: the line above the concepts. */
export const madeFrom = (d: CreatorDraft): string => ideaOf(d) || (d.source === 'picture' ? d.seen : d.notes).trim()
/** Concepts made from the words as they stand: going forward is free. */
export const conceptsFresh = (d: CreatorDraft): boolean => d.slots.length > 0 && d.askedFrom === ideaFrom(d)

export function answeredQuestions(d: CreatorDraft): { q: string; a: string }[] {
  return d.questions.flatMap((q, i) => { const a = (d.answers[i] ?? '').trim(); return a ? [{ q: q.q, a: a.slice(0, ANSWER_MAX) }] : [] })
}

/** What the card is written from. */
export const cardFrom = (d: CreatorDraft): string => JSON.stringify([ideaFrom(d), pickedConcept(d) ?? null, answeredQuestions(d), d.depth, d.lang.trim(), d.adult])
export const cardFresh = (d: CreatorDraft): boolean => !!d.written && d.written.from === cardFrom(d)

/** The parts the next card takes over word for word: the kept ones, while it is written from the same concept. */
export const carried = (d: CreatorDraft): WrittenPart[] => (d.written && d.written.of === pickedConcept(d)?.name ? d.written.kept : [])
/** What is written after the card itself at a depth, less what is kept. */
export function layersOf(d: CreatorDraft, depth: CrDepth = d.depth): ('dialogue' | 'lore' | 'opening')[] {
  const all = depth === 'quick' ? [] : depth === 'full' ? ['dialogue' as const] : ['dialogue' as const, 'lore' as const, 'opening' as const]
  const kept = carried(d)
  return all.filter((p) => !kept.includes(p))
}
/** The calls "Write the card" sends at a depth. */
export const writeCalls = (d: CreatorDraft, depth: CrDepth = d.depth): number => 1 + layersOf(d, depth).length

/** Concepts come in: into one place (`slot`), or one for every place. Each joins the versions of its place and is shown. */
export function withConcepts(d: CreatorDraft, concepts: CrConcept[], questions: CrQuestion[] | null, slot?: number): CreatorDraft {
  const push = (s: ConceptSlot | undefined, c: CrConcept): ConceptSlot => {
    const versions = [...(s?.versions ?? []), c].slice(-VERSIONS_MAX)
    return { versions, at: versions.length - 1 }
  }
  if (slot !== undefined) {
    const c = concepts[0]
    return c ? { ...d, slots: d.slots.map((s, i) => (i === slot ? push(s, c) : s)) } : d
  }
  const n = Math.max(d.slots.length, concepts.length)
  const slots = Array.from({ length: n }, (_, i) => (concepts[i] ? push(d.slots[i], concepts[i]!) : d.slots[i]!)).filter(Boolean)
  return { ...d, slots, picked: Math.min(d.picked, slots.length - 1), ...(questions ? { questions, answers: {} } : {}) }
}

export function showVersion(d: CreatorDraft, slot: number, by: 1 | -1): CreatorDraft {
  return { ...d, slots: d.slots.map((s, i) => (i === slot ? { ...s, at: Math.max(0, Math.min(s.versions.length - 1, s.at + by)) } : s)) }
}

/** What a new concept must not repeat: the others on screen and, for one place, what stood there last. */
export function avoidFor(d: CreatorDraft, slot?: number): string[] {
  const line = (c: CrConcept) => `${c.angle}: ${c.name}`
  const shown = d.slots.map(conceptIn).filter((c): c is CrConcept => !!c)
  return slot === undefined ? shown.map(line) : [...d.slots.flatMap((s, i) => { const c = conceptIn(s); return c && i !== slot ? [c] : [] }), ...(d.slots[slot]?.versions.slice(-2) ?? [])].map(line)
}

/** A trait tapped on a concept: pinned, or let go. Pins steer the next concept and the card, and the concepts on screen
 *  stay as fresh as they were: the user picked the trait from them. */
export function togglePin(d: CreatorDraft, fact: string): CreatorDraft {
  const has = d.pins.some((p) => p.toLowerCase() === fact.trim().toLowerCase())
  const next = { ...d, pins: has ? d.pins.filter((p) => p.toLowerCase() !== fact.trim().toLowerCase()) : addPin(d.pins, fact) }
  return conceptsFresh(d) ? { ...next, askedFrom: ideaFrom(next) } : next
}

/** A mark of what a layer reads of a card: tells a dialogue written before the last edit apart. */
export const cardMark = (c: CrExpansion): string => textHash(JSON.stringify([c.name, c.profile]), `${c.scenario}\u0000${c.first_mes}`)

/** An expansion as the wizard edits it: the notes go into the Profile, where the form shows them. */
export function asEditable(card: CrExpansion): CrExpansion {
  return { ...card, profile: profileOf(card) as Record<string, unknown>, notes: { personality: '', description: '' } }
}

// ---------- one part ----------

function partValue(w: WrittenCard, id: WrittenPart): PartValue {
  const c = w.card
  switch (id) {
    case 'who': return { card: { name: c.name, tags: c.tags, profile: c.profile } }
    case 'summary': return { card: { summary: c.summary ?? '' } }
    case 'bond': return { card: { bond: c.bond } }
    case 'people': return { card: { people: c.people } }
    case 'first': return { card: { scenario: c.scenario, first_mes: c.first_mes } }
    case 'dialogue': return { rest: { dialogue: w.dialogue, dialogueFrom: w.dialogueFrom } }
    case 'lore': return { rest: { book: w.book } }
    case 'opening': return { rest: { opening: w.opening } }
  }
}
const putPart = (w: WrittenCard, v: PartValue): WrittenCard => ({ ...w, ...v.rest, card: { ...w.card, ...v.card } })

/** Is there anything in the part. */
export function hasPart(w: WrittenCard, id: WrittenPart): boolean {
  const { bond, people, summary, first_mes } = w.card
  switch (id) {
    case 'who': return true
    case 'summary': return !!summary?.trim()
    case 'bond': return !!bond && (!!bond.who.trim() || !!bond.class || bond.knows !== null)
    case 'people': return !!people?.length
    case 'first': return !!first_mes.trim()
    case 'dialogue': return !!w.dialogue.trim()
    case 'lore': return !!w.book?.entries.length
    case 'opening': return !!w.opening.trim()
  }
}

/** The part as a model reads it: to write it again, or to agree with it when it is kept. */
export function partText(w: WrittenCard, id: WrittenPart): string {
  const c = w.card
  const lines = (o: object) => Object.entries(o).filter(([, v]) => v !== '' && v !== null).map(([k, v]) => `${k}: ${v}`).join('\n')
  switch (id) {
    case 'who': return compileProfileText(c.profile as Profile)
    case 'summary': return c.summary ?? ''
    case 'bond': return c.bond ? lines(c.bond) : ''
    case 'people': return (c.people ?? []).map((p) => lines(p)).join('\n\n')
    case 'first': return c.first_mes
    case 'dialogue': return w.dialogue
    case 'lore': return (w.book?.entries ?? []).map((e) => `${e.title}: ${e.content}`).join('\n')
    case 'opening': return w.opening
  }
}
const KEEP_NAME: Partial<Record<WrittenPart, string>> = { who: 'Profile', summary: 'Summary', bond: 'bond', people: 'relationships', first: 'First message' }
/** The kept parts the next card has to agree with. The layers written after it read the whole card anyway. */
export function keepTexts(d: CreatorDraft): { part: string; text: string }[] {
  const w = d.written
  return w ? carried(d).flatMap((id) => { const part = KEEP_NAME[id]; const text = part ? partText(w, id).trim() : ''; return part && text ? [{ part, text }] : [] }) : []
}

export function toggleKept(d: CreatorDraft, id: WrittenPart): CreatorDraft {
  const w = d.written
  return w ? editWritten(d, { kept: w.kept.includes(id) ? w.kept.filter((k) => k !== id) : [...w.kept, id] }) : d
}
/** One part written again: the one before it stays one press away. */
export function withRedone(d: CreatorDraft, id: WrittenPart, value: PartValue): CreatorDraft {
  const w = d.written
  return w ? { ...d, written: { ...putPart(w, value), prior: { ...w.prior, ...(hasPart(w, id) ? { [id]: partValue(w, id) } : {}) } } } : d
}
export function swapPart(d: CreatorDraft, id: WrittenPart): CreatorDraft {
  const w = d.written
  const old = w?.prior[id]
  return w && old ? { ...d, written: { ...putPart(w, old), prior: { ...w.prior, [id]: partValue(w, id) } } } : d
}

/** A new card takes the place of the one on screen, which stays one press away. Its kept parts go over word for word. */
export function withWritten(d: CreatorDraft, card: CrExpansion, from: string): CreatorDraft {
  const kept = carried(d)
  const of = pickedConcept(d)?.name ?? ''
  let written: WrittenCard = { card: asEditable(card), dialogue: '', dialogueFrom: '', book: null, opening: '', kept, prior: {}, of, from }
  for (const id of kept) written = putPart(written, partValue(d.written!, id))
  return { ...d, step: 'card', before: d.written ?? d.before, written }
}
export function swapWritten(d: CreatorDraft): CreatorDraft {
  return d.before ? { ...d, written: d.before, before: d.written } : d
}
export function editWritten(d: CreatorDraft, patch: Partial<Omit<WrittenCard, 'from' | 'of'>>): CreatorDraft {
  return d.written ? { ...d, written: { ...d.written, ...patch } } : d
}
/** Another name: the Profile's first name follows it while it still says the old one. */
export function renameCard(d: CreatorDraft, name: string): CreatorDraft {
  const w = d.written
  if (!w) return d
  const identity = (w.card.profile.identity ?? {}) as { first?: string }
  const follows = (identity.first ?? '') === w.card.name
  return editCard(d, { name, ...(follows ? { profile: { ...w.card.profile, identity: { ...identity, first: name } } } : {}) })
}
export function editCard(d: CreatorDraft, patch: Partial<CrExpansion>): CreatorDraft {
  return d.written ? editWritten(d, { card: { ...d.written.card, ...patch } }) : d
}
/** The dialogue is there, and the card changed after it was written. */
export const dialogueBehind = (w: WrittenCard): boolean => !!w.dialogue.trim() && !!w.dialogueFrom && w.dialogueFrom !== cardMark(w.card)

/** Something in it is worth coming back to. */
export const worthKeeping = (d: CreatorDraft | null): d is CreatorDraft => !!d && !!(d.idea.trim() || d.notes.trim() || d.seen.trim() || d.wish.trim() || d.pins.length || d.portrait || d.slots.length || d.written)
/** Something in it was paid for: dropping it asks first. */
export const wasPaid = (d: CreatorDraft | null): boolean => !!d && (d.slots.length > 0 || !!d.written)
/** What to call it in the strip and the toasts; '' when it has no name yet. */
export const draftName = (d: CreatorDraft): string => d.written?.card.name.trim() || pickedConcept(d)?.name || ''

// ---------- the browser's copy ----------

export const DRAFT_KEY = 'rp.creator.draft'
/** Above this the card before the last one stays in memory only: a write costs the size of the app's whole storage. */
export const DRAFT_STORE_MAX = 150_000

/** A larger picture lives as long as the page: the browser's storage is shared with the whole app. */
export const PORTRAIT_STORE_MAX = 400_000

export function draftToText(d: CreatorDraft): string {
  const lean = (w: WrittenCard | null) => (w ? { ...w, prior: {} } : null)
  const kept = { ...d, portrait: '', written: lean(d.written), before: lean(d.before) }
  const portrait = d.portrait.length > PORTRAIT_STORE_MAX ? '' : d.portrait
  return JSON.stringify({ ...kept, portrait, ...(d.before && JSON.stringify(kept).length > DRAFT_STORE_MAX ? { before: null } : {}) })
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
const strings = (v: unknown, max: number): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x).slice(0, max) : [])

function readWritten(v: unknown): WrittenCard | null {
  if (!isObj(v) || !isObj(v.card) || typeof v.card.name !== 'string' || typeof v.card.first_mes !== 'string' || !isObj(v.card.profile)) return null
  const c = v.card
  const notes = isObj(c.notes) ? c.notes : {}
  const lore = isObj(c.lore) ? c.lore : {}
  const entries = isObj(v.book) && Array.isArray(v.book.entries)
    ? v.book.entries.filter((e): e is CrLoreEntry => isObj(e) && typeof e.title === 'string' && typeof e.content === 'string' && Array.isArray(e.keys)) : []
  return {
    card: {
      name: c.name as string, tags: strings(c.tags, 40), profile: c.profile as Record<string, unknown>, scenario: text(c.scenario, 100_000), first_mes: c.first_mes as string,
      notes: { personality: text(notes.personality, 100_000), description: text(notes.description, 100_000) },
      lore: { needed: lore.needed === true, reason: text(lore.reason, 400) },
      ...(typeof c.summary === 'string' ? { summary: c.summary } : {}),
      ...(isObj(c.bond) ? { bond: crCleanBond(c.bond) } : {}),
      ...(Array.isArray(c.people) ? { people: crCleanPeople(c.people) } : {}),
    },
    opening: text(v.opening, 100_000), kept: strings(v.kept, 20).filter((k): k is WrittenPart => k !== 'portrait' && (PARTS as readonly string[]).includes(k)), prior: {}, of: text(v.of, 100),
    dialogue: text(v.dialogue, 200_000), dialogueFrom: text(v.dialogueFrom, 40), from: text(v.from, 100_000),
    book: entries.length && isObj(v.book) ? { name: text(v.book.name, 200), entries } : null,
  }
}

/** The kept draft, or null when there is none or it cannot be read. A part that does not hold together is left out. */
export function readDraftText(raw: string | null): CreatorDraft | null {
  let d: unknown
  try { d = JSON.parse(raw ?? 'null') } catch { return null }
  if (!isObj(d) || d.v !== 1 || !isObj(d.ids) || typeof d.ids.char !== 'string' || typeof d.ids.book !== 'string' || !d.ids.char || !d.ids.book) return null
  const slots = (Array.isArray(d.slots) ? d.slots : []).flatMap((s): ConceptSlot[] => {
    // the same check a reply goes through, one at a time (it asks for at least one)
    const versions = isObj(s) && Array.isArray(s.versions) ? s.versions.flatMap((c) => { const r = crCleanConcepts({ concepts: [c] }, 1); return 'concepts' in r ? r.concepts : [] }).slice(-VERSIONS_MAX) : []
    const at = isObj(s) && Number.isInteger(s.at) ? (s.at as number) : 0
    return versions.length ? [{ versions, at: Math.max(0, Math.min(versions.length - 1, at)) }] : []
  }).slice(0, 3)
  const questions = (Array.isArray(d.questions) ? d.questions : []).flatMap((q): CrQuestion[] => (isObj(q) && typeof q.q === 'string' ? [{ q: q.q, options: strings(q.options, 4) }] : [])).slice(0, 2)
  const answers: Record<number, string> = {}
  if (isObj(d.answers)) for (const i of questions.keys()) { const a = d.answers[i]; if (typeof a === 'string' && a) answers[i] = a.slice(0, ANSWER_MAX) }
  const written = readWritten(d.written)
  const step: CreatorStep = d.step === 'card' && written ? 'card' : (d.step === 'concepts' || d.step === 'card') && slots.length ? 'concepts' : 'idea'
  return {
    v: 1, at: typeof d.at === 'number' ? d.at : 0, ids: { char: d.ids.char, book: d.ids.book, entries: strings(d.ids.entries, 60) }, step,
    source: SOURCES.includes(d.source as CreatorSource) ? (d.source as CreatorSource) : 'idea', notes: text(d.notes, NOTES_MAX), seen: text(d.seen, NOTES_MAX),
    portrait: typeof d.portrait === 'string' && d.portrait.startsWith('data:image/') ? d.portrait : '',
    idea: text(d.idea, 1500), wish: text(d.wish, 300), pins: strings(d.pins, 12), lang: text(d.lang, 40),
    depth: d.depth === 'quick' || d.depth === 'deep' ? d.depth : 'full', adult: d.adult === true,
    slots, picked: Number.isInteger(d.picked) ? Math.max(0, Math.min(slots.length - 1, d.picked as number)) : 0, questions, answers, askedFrom: text(d.askedFrom, 20_000),
    written, before: readWritten(d.before), calls: Number.isInteger(d.calls) ? (d.calls as number) : 0,
  }
}
