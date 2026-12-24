// The unfinished character of the Creator's wizard (#629): everything typed and everything a model was paid for, kept
// until the card is saved or the draft is dropped. Pure: the wizard's store (wizard.ts) runs the calls and the storage.
//
// Two rules hold it together. A paid result is never thrown away by moving around: a new concept is a VERSION beside the
// old one, and a card written again leaves the card before it one press away. And going forward costs a call only when
// something it was written from has changed: `askedFrom` and `card.from` remember what that was.

import type { CrConcept, CrDepth, CrExpansion, CrLoreEntry, CrQuestion } from '@/lib/creator/packs/character.js'
import { crCleanConcepts } from '@/lib/creator/packs/character.js'
import { addPin } from '@/lib/creator/pins'
import { profileOf } from '@/lib/creator/build'
import { textHash } from '@/lib/profile'
import type { ID } from '@/lib/types'

export type CreatorStep = 'idea' | 'concepts' | 'card'

/** One place on the concepts step: what was proposed for it, oldest first, and which one is shown. */
export interface ConceptSlot { versions: CrConcept[]; at: number }

/** A written card with its layers, and the signature of what it was written from. */
export interface WrittenCard {
  card: CrExpansion
  dialogue: string
  /** a hash of the card the dialogue was written from: another one means the dialogue may be older than the card */
  dialogueFrom: string
  book: { name: string; entries: CrLoreEntry[] } | null
  from: string
}

export interface CreatorDraft {
  v: 1
  /** the last change */
  at: number
  /** reserved when the draft begins: saving twice writes the same card and the same book */
  ids: { char: ID; book: ID; entries: ID[] }
  step: CreatorStep
  idea: string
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

export function newDraft(ids: { char: ID; book: ID }, now: number): CreatorDraft {
  return {
    v: 1, at: now, ids: { ...ids, entries: [] }, step: 'idea', idea: '', wish: '', pins: [], lang: '', depth: 'full', adult: false,
    slots: [], picked: 0, questions: [], answers: {}, askedFrom: '', written: null, before: null, calls: 0,
  }
}

/** The concept shown in a place. */
export const conceptIn = (s: ConceptSlot | undefined): CrConcept | undefined => s?.versions[s.at]
export const pickedConcept = (d: CreatorDraft): CrConcept | undefined => conceptIn(d.slots[d.picked])

/** What the concepts are made from. The language is asked for beside them, for the card, so it does not make them old. */
export const ideaFrom = (d: CreatorDraft): string => JSON.stringify([d.idea.trim(), d.wish.trim(), d.pins])
/** Concepts made from the words as they stand: going forward is free. */
export const conceptsFresh = (d: CreatorDraft): boolean => d.slots.length > 0 && d.askedFrom === ideaFrom(d)

export function answeredQuestions(d: CreatorDraft): { q: string; a: string }[] {
  return d.questions.flatMap((q, i) => { const a = (d.answers[i] ?? '').trim(); return a ? [{ q: q.q, a: a.slice(0, ANSWER_MAX) }] : [] })
}

/** What the card is written from. */
export const cardFrom = (d: CreatorDraft): string => JSON.stringify([ideaFrom(d), pickedConcept(d) ?? null, answeredQuestions(d), d.depth, d.lang.trim(), d.adult])
export const cardFresh = (d: CreatorDraft): boolean => !!d.written && d.written.from === cardFrom(d)

/** The calls "Write the card" sends at a depth. */
export const writeCalls = (depth: CrDepth): number => (depth === 'quick' ? 1 : 2)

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

/** A new card takes the place of the one on screen, which stays one press away. */
export function withWritten(d: CreatorDraft, card: CrExpansion, from: string): CreatorDraft {
  return { ...d, step: 'card', before: d.written ?? d.before, written: { card: asEditable(card), dialogue: '', dialogueFrom: '', book: null, from } }
}
export function swapWritten(d: CreatorDraft): CreatorDraft {
  return d.before ? { ...d, written: d.before, before: d.written } : d
}
export function editWritten(d: CreatorDraft, patch: Partial<Omit<WrittenCard, 'from'>>): CreatorDraft {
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
export const worthKeeping = (d: CreatorDraft | null): d is CreatorDraft => !!d && !!(d.idea.trim() || d.wish.trim() || d.pins.length || d.slots.length || d.written)
/** Something in it was paid for: dropping it asks first. */
export const wasPaid = (d: CreatorDraft | null): boolean => !!d && (d.slots.length > 0 || !!d.written)
/** What to call it in the strip and the toasts; '' when it has no name yet. */
export const draftName = (d: CreatorDraft): string => d.written?.card.name.trim() || pickedConcept(d)?.name || ''

// ---------- the browser's copy ----------

export const DRAFT_KEY = 'rp.creator.draft'
/** Above this the card before the last one stays in memory only: a write costs the size of the app's whole storage. */
export const DRAFT_STORE_MAX = 150_000

export function draftToText(d: CreatorDraft): string {
  const whole = JSON.stringify(d)
  return whole.length > DRAFT_STORE_MAX && d.before ? JSON.stringify({ ...d, before: null }) : whole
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
    },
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
    idea: text(d.idea, 1500), wish: text(d.wish, 300), pins: strings(d.pins, 12), lang: text(d.lang, 40),
    depth: d.depth === 'quick' || d.depth === 'deep' ? d.depth : 'full', adult: d.adult === true,
    slots, picked: Number.isInteger(d.picked) ? Math.max(0, Math.min(slots.length - 1, d.picked as number)) : 0, questions, answers, askedFrom: text(d.askedFrom, 20_000),
    written, before: readWritten(d.before), calls: Number.isInteger(d.calls) ? (d.calls as number) : 0,
  }
}
