// Field-level reads and edits of a card and a lorebook (Molfar.Vertep#623): the one place that knows
// how a named field maps onto the stored JSON. Pure: no files, no store, no network. It works on the
// stored shapes (docs/DATA-FORMATS.md), so whatever it does not name is carried over untouched.
// Two callers: the editor (lib/card-operations.ts) and the `cards` plugin, which carries a built copy
// of this file (`bun scripts/sync-card-ops.ts` after any change here).

import { relationsOf, saveDirection, samePerson, withRelations } from '@/lib/card-relations'
import { applyProfile, normalizeProfile, profileName, profileOutOfDate, textHash, LIST_FIELDS, PROFILE_VERSION, SECTION_FIELDS, withProfile, type Profile } from '@/lib/profile'

type Bag = Record<string, unknown>
export type Json = Record<string, unknown>

const MAX_CHANGES = 8
const MAX_READS = 8
const MAX_TEXT = 20_000
const MAX_ITEMS = 40
const MAX_ITEM = 300
const SHOWN_TEXT = 1500
const SHOWN_DIFF = 500
const UNSAFE = ['__proto__', 'constructor', 'prototype']

/** A refused request. `status` is the HTTP status the plugin answers with. */
export class CardOpError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}
const fail = (message: string, status = 400): never => { throw new CardOpError(message, status) }

export function isBag(v: unknown): v is Bag {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}
const bagOf = (v: unknown): Bag => (isBag(v) ? v : {})
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T))
const equal = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/** Opaque mark of one exact state of a file or card. */
export const revisionOf = (text: string): string => `${text.length.toString(36)}-${textHash(text, '')}`

function onlyKeys(v: unknown, keys: string[], what: string): Bag {
  const bag = isBag(v) ? v : fail(`${what} must be an object`)
  const extra = Object.keys(bag).find((k) => !keys.includes(k))
  if (extra !== undefined) fail(`${what}: unknown key "${extra}"`)
  return bag
}

// ---------- values ----------

function textValue(value: unknown, field: string, max = MAX_TEXT): string {
  if (typeof value !== 'string' || !value.trim()) fail(`${field} takes a non-empty text`)
  if ((value as string).length > max) fail(`${field} is over ${max} characters`)
  return (value as string).trim()
}

function listValue(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || !value.length || value.length > MAX_ITEMS) fail(`${field} takes a list of 1 to ${MAX_ITEMS} texts`)
  return (value as unknown[]).map((item) => textValue(item, field, MAX_ITEM))
}

function intValue(value: unknown, field: string, min: number, max: number): number {
  if (!Number.isInteger(value) || (value as number) < min || (value as number) > max) fail(`${field} takes a whole number from ${min} to ${max}`)
  return value as number
}

const isEmpty = (v: unknown): boolean => v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length)

function clipped(value: unknown, max: number): { value: unknown; truncated?: true; length?: number } {
  if (typeof value === 'string') return value.length > max ? { value: `${value.slice(0, max)}…`, truncated: true, length: value.length } : { value }
  if (Array.isArray(value)) {
    const shown = value.slice(0, 20).map((x) => (typeof x === 'string' && x.length > 200 ? `${x.slice(0, 200)}…` : x))
    return equal(shown, value) ? { value } : { value: shown, truncated: true, length: value.length }
  }
  return { value: value === undefined ? null : value }
}

// ---------- the field catalogue ----------

const CORE: Record<string, 'text' | 'list'> = {
  name: 'text', description: 'text', personality: 'text', scenario: 'text', first_mes: 'text', mes_example: 'text',
  system_prompt: 'text', post_history_instructions: 'text', creator_notes: 'text', tags: 'list', alternate_greetings: 'list',
}
const VARIANTS: Record<string, string> = { description: 'descVariants', personality: 'personalityVariants', scenario: 'scenarioVariants' }
const SOUL_CLASSES = ['romantic', 'ally', 'neutral', 'hostile']
const SOUL_PRONOUNS = ['she', 'he', 'they']
const SOUL_GROUPS: Record<string, { keys: string[]; min: number; max: number }> = {
  start: { keys: ['trust', 'comfort', 'attraction', 'respect', 'affection', 'hostility'], min: -20, max: 20 },
  traits: { keys: ['dominance', 'confidence', 'shyness', 'patience', 'curiosity'], min: 0, max: 100 },
  spectra: { keys: ['introvert_extrovert', 'cautious_reckless', 'reserved_emotional', 'lawful_rebellious', 'suspicious_trusting', 'pessimist_optimist'], min: 0, max: 100 },
}

const PROFILE_FIELDS = new Map<string, { key: (typeof SECTION_FIELDS)[keyof typeof SECTION_FIELDS]['key']; field: string }>(Object.values(SECTION_FIELDS).flatMap(({ key, fields }) => fields.map((field) => [`${key}.${field}`, { key, field }] as [string, { key: typeof key; field: string }])))
const isListField = (key: string, field: string): boolean => !!LIST_FIELDS[key]?.includes(field)

/** Every field ID this module accepts, for a caller that has to name them. */
export function fieldCatalogue(): Record<string, string[]> {
  return {
    core: Object.keys(CORE),
    profile: [...PROFILE_FIELDS.keys()],
    soul: ['class', 'pronouns', 'coping', 'aliases', ...Object.entries(SOUL_GROUPS).flatMap(([group, g]) => g.keys.map((k) => `${group}.${k}`))],
    variant: Object.keys(VARIANTS),
    relations: ['pair'],
  }
}

const extensionsOf = (card: Json): Bag => bagOf(card.extensions)
const profileRaw = (card: Json): Profile | undefined => (isBag(extensionsOf(card).molfar_profile) ? (extensionsOf(card).molfar_profile as Profile) : undefined)
const soulsOf = (card: Json): Bag => bagOf(bagOf(extensionsOf(card).molfar_soul).characters)
/** The shape the profile helpers read: their `cardExtras.extensions` is the stored card's `extensions`. */
const asExtras = (card: Json) => ({ cardExtras: { extensions: extensionsOf(card) }, description: str(card.description), personality: str(card.personality) })

/** `main`, or `cast:<n>` (1 = the first member). Members have no stored ids: the number holds within one revision. */
function profileSubject(profile: Profile | undefined, subject: unknown): { profile: Profile; index: number } {
  if (!profile) return fail('This card has no Profile: edit core fields, or start a Profile in the editor first.', 422)
  if (subject === undefined || subject === 'main') return { profile, index: -1 }
  const match = typeof subject === 'string' && /^cast:([1-9]\d{0,3})$/.exec(subject)
  const index = match ? Number(match[1]) - 1 : -1
  const member = index >= 0 && Array.isArray(profile.cast) ? profile.cast[index] : undefined
  if (!isBag(member)) return fail('Unknown profile subject: take it from the outline.', 422)
  return { profile: member as Profile, index }
}

export interface FieldRef { field: string; subject?: string; from?: string; to?: string }

function splitField(field: unknown): { group: string; rest: string } {
  const text = typeof field === 'string' ? field : ''
  const dot = text.indexOf('.')
  const group = text.slice(0, dot)
  const rest = text.slice(dot + 1)
  if (dot < 1 || !rest || text.split('.').some((k) => UNSAFE.includes(k))) fail(`Unknown field "${text}"`)
  return { group, rest }
}

interface Slot {
  /** The value as stored; undefined when absent. */
  get: (card: Json) => unknown
  /** The check of a new value. */
  check: (value: unknown) => unknown
  /** Writes into `card` (a private copy). */
  put: (card: Json, value: unknown, now: number) => void
}

/** The accessor of one field on this card; refuses what is not in the catalogue or not on the card. */
function slot(card: Json, ref: FieldRef): Slot {
  const { group, rest } = splitField(ref.field)

  if (group === 'core') {
    const kind = Object.prototype.hasOwnProperty.call(CORE, rest) ? CORE[rest]! : fail(`Unknown field "${ref.field}"`)
    return {
      get: (c) => c[rest],
      check: (v) => (kind === 'list' ? listValue(v, ref.field) : textValue(v, ref.field)),
      put: (c, v) => {
        const profile = profileRaw(c)
        if ((rest === 'description' || rest === 'personality') && profile && !normalizeProfile(profile).free) {
          fail(`This card's ${rest} is written from its Profile: change profile.* fields instead.`, 422)
        }
        c[rest] = v
      },
    }
  }

  if (group === 'profile') {
    const found = PROFILE_FIELDS.get(rest) ?? fail(`Unknown field "${ref.field}"`)
    const { key, field } = found
    const at = (c: Json) => profileSubject(profileRaw(c), ref.subject)
    return {
      get: (c) => bagOf((at(c).profile as unknown as Bag)[key])[field],
      check: (v) => (isListField(key, field) ? listValue(v, ref.field) : textValue(v, ref.field)),
      put: (c, v, now) => {
        const root = profileRaw(c)!
        const { profile: subject, index } = at(c)
        if (root.v !== undefined && root.v !== PROFILE_VERSION) fail('This Profile was written by a newer version of the app.', 422)
        const free = !!normalizeProfile(root).free
        // texts with no stamp and nothing in them are not yet written: there is no hand edit to lose
        const unwritten = !normalizeProfile(root).compiled && !str(c.description).trim() && !str(c.personality).trim()
        if (!free && !unwritten && profileOutOfDate(asExtras(c))) fail('The description or personality was edited by hand since the Profile wrote them. Settle that in the Profile tab first.', 422)
        const changed = { ...subject, [key]: { ...bagOf((subject as unknown as Bag)[key]), [field]: v } }
        const next = (index < 0 ? changed : { ...root, cast: root.cast!.map((m, i) => (i === index ? changed : m)) }) as Profile
        // the texts are written from the normalized profile; what is stored keeps every unknown key as it was
        const compiled = applyProfile(asExtras(c), normalizeProfile(next), now)
        const stamp = (bagOf(compiled.cardExtras?.extensions).molfar_profile as Profile).compiled
        const stored = withProfile(asExtras(c), free ? next : { ...next, compiled: { ...next.compiled, ...stamp! } })
        c.extensions = stored.cardExtras!.extensions
        if (!free) {
          c.description = compiled.description
          c.personality = compiled.personality
        }
      },
    }
  }

  if (group === 'soul') {
    const name = typeof ref.subject === 'string' ? ref.subject : ''
    const soulAt = (c: Json): Bag => {
      const souls = soulsOf(c)
      if (!Object.prototype.hasOwnProperty.call(souls, name) || !isBag(souls[name])) fail('Unknown soul: subject is a soul name from the outline. A new soul is made in the Soul tab.', 422)
      return souls[name] as Bag
    }
    const [head = '', tail] = rest.split('.')
    let check: (v: unknown) => unknown
    if (tail === undefined && head === 'class') check = (v) => (SOUL_CLASSES.includes(v as string) ? v : fail(`soul.class is one of ${SOUL_CLASSES.join(', ')}`))
    else if (tail === undefined && head === 'pronouns') check = (v) => (SOUL_PRONOUNS.includes(v as string) ? v : fail(`soul.pronouns is one of ${SOUL_PRONOUNS.join(', ')}`))
    else if (tail === undefined && head === 'coping') check = (v) => textValue(v, ref.field, 300)
    else if (tail === undefined && head === 'aliases') check = (v) => (listValue(v, ref.field).length <= 16 ? listValue(v, ref.field) : fail('soul.aliases holds 16 names'))
    else {
      const range = SOUL_GROUPS[head]
      if (!range || tail === undefined || !range.keys.includes(tail)) fail(`Unknown field "${ref.field}"`)
      const [min, max] = tail === 'hostility' ? [0, 100] : [range!.min, range!.max]
      check = (v) => intValue(v, ref.field, min!, max!)
    }
    return {
      get: (c) => (tail === undefined ? soulAt(c)[head] : bagOf(soulAt(c)[head])[tail]),
      check,
      put: (c, v) => {
        soulAt(c)
        const extensions = clone(extensionsOf(c))
        const soul = bagOf(extensions.molfar_soul)
        const characters = soul.characters as Bag
        const one = characters[name] as Bag
        if (tail === undefined) one[head] = v
        else one[head] = { ...bagOf(one[head]), [tail]: v }
        c.extensions = extensions
      },
    }
  }

  if (group === 'variant') {
    const key = Object.prototype.hasOwnProperty.call(VARIANTS, rest) ? VARIANTS[rest]! : fail(`Unknown field "${ref.field}"`)
    const rows = (c: Json) => listOf(bagOf(c.studio)[key])
    const at = (c: Json): number => {
      const i = rows(c).findIndex((r) => bagOf(r).id === ref.subject)
      return i >= 0 ? i : fail('Unknown variant: subject is a variant id from the outline.', 422)
    }
    return {
      get: (c) => bagOf(rows(c)[at(c)]).content,
      check: (v) => textValue(v, ref.field),
      put: (c, v) => {
        const i = at(c)
        c.studio = { ...bagOf(c.studio), [key]: rows(c).map((r, n) => (n === i ? { ...bagOf(r), content: v } : r)) }
      },
    }
  }

  if (group === 'relations' && rest === 'pair') {
    const from = str(ref.from).trim()
    const to = str(ref.to).trim()
    if (!from || !to || samePerson(from, to)) fail('relations.pair needs from and to: two different names')
    const rows = (c: Json) => relationsOf(asExtras(c)).pairs
    const at = (c: Json) => rows(c).find((r) => samePerson(r.from, from) && samePerson(r.to, to))
    return {
      get: (c) => {
        const row = at(c)
        if (!row) return undefined
        const { from: _f, to: _t, ...state } = row
        return state
      },
      check: (v) => {
        const input = onlyKeys(v, ['rung', 'feel', 'ties', 'role'], 'relations.pair')
        const out: Bag = {}
        if (input.rung !== undefined) out.rung = intValue(input.rung, 'rung', 0, 6)
        if (input.feel !== undefined) out.feel = intValue(input.feel, 'feel', -100, 100)
        if (input.ties !== undefined) {
          const ties = listOf(input.ties)
          if (!Array.isArray(input.ties) || ties.length > 4 || ties.some((t) => !isBag(t) || !str(t.type))) fail('ties is a list of up to 4 { type, label? }')
          out.ties = ties
        }
        if (input.role !== undefined) out.role = textValue(input.role, 'role', 40)
        if (!Object.keys(out).length) fail('relations.pair states nothing')
        return out
      },
      put: (c, v) => {
        const current = relationsOf(asExtras(c))
        const state = v as { rung?: number; feel?: number; ties?: never[]; role?: string }
        const had = at(c)
        const change = { rung: state.rung ?? had?.rung ?? null, feel: state.feel ?? had?.feel ?? null, ties: state.ties ?? had?.ties ?? [], ...(state.role ?? had?.role ? { role: state.role ?? had?.role } : {}) }
        // saveDirection keeps a role the row already has, so a new one is set on the row first
        const stated = state.role && had ? current.pairs.map((r) => (r === had ? { ...r, role: state.role } : r)) : current.pairs
        const pairs = saveDirection(stated, stated, had?.from ?? from, had?.to ?? to, change)
        c.extensions = withRelations(asExtras(c), { ...current, pairs }).cardExtras!.extensions
      },
    }
  }

  return fail(`Unknown field "${ref.field}"`)
}

// ---------- reading a card ----------

export function cardOutline(card: Json) {
  const root = profileRaw(card)
  const cast = root && Array.isArray(root.cast) ? root.cast : []
  const subjects = root
    ? [
        { id: 'main', name: profileName(normalizeProfile(root)).slice(0, 96) },
        ...cast.slice(0, 31).flatMap((m, i) => (isBag(m) ? [{ id: `cast:${i + 1}`, name: profileName(normalizeProfile(m), i + 1).slice(0, 96) }] : [])),
      ]
    : []
  const studio = bagOf(card.studio)
  const variants = Object.entries(VARIANTS).flatMap(([kind, key]) =>
    listOf(studio[key]).slice(0, 20).map((v) => ({ field: `variant.${kind}`, subject: str(bagOf(v).id), label: str(bagOf(v).label).slice(0, 60), length: str(bagOf(v).content).length })))
  const sizes = Object.fromEntries(Object.keys(CORE).map((k) => [k, Array.isArray(card[k]) ? (card[k] as unknown[]).length : str(card[k]).length]).filter(([, n]) => n))
  const relations = relationsOf(asExtras(card))
  return {
    name: str(card.name).slice(0, 96),
    type: str(extensionsOf(card).molfar_card_type) || undefined,
    /** characters per text field, items per list; an absent field is empty */
    core: sizes,
    profile: root ? { subjects, writesText: !normalizeProfile(root).free, ...(cast.length > 31 ? { truncated: true } : {}) } : null,
    souls: Object.keys(soulsOf(card)).slice(0, 32),
    variants,
    relations: { pairs: relations.pairs.length, directions: relations.pairs.slice(0, 20).map((r) => ({ from: r.from, to: r.to })) },
  }
}

export function readCardFields(card: Json, refs: unknown) {
  const list = Array.isArray(refs) && refs.length && refs.length <= MAX_READS ? refs : fail(`fields is a list of 1 to ${MAX_READS}`)
  return (list as unknown[]).map((raw) => {
    const ref = onlyKeys(raw, ['field', 'subject', 'from', 'to'], 'field') as unknown as FieldRef
    const value = slot(card, ref).get(card)
    return { ...ref, missing: isEmpty(value), ...clipped(value, SHOWN_TEXT) }
  })
}

// ---------- changing a card ----------

export interface CardPlan {
  /** What changes, in the shape PATCH /characters/:id takes. */
  set: Json
  studio: Json
  diff: (FieldRef & { before: unknown; after: unknown })[]
  /** Stored texts rewritten because the Profile changed. */
  derived: string[]
}

interface Change extends FieldRef { value: unknown; mode: 'fill' | 'set' }

function changesOf(changes: unknown, keys: string[]): Change[] {
  const list = Array.isArray(changes) && changes.length && changes.length <= MAX_CHANGES ? changes : fail(`changes is a list of 1 to ${MAX_CHANGES}`)
  return (list as unknown[]).map((raw) => {
    const c = onlyKeys(raw, keys, 'change')
    if (c.mode !== undefined && c.mode !== 'fill' && c.mode !== 'set') fail('mode is fill or set')
    return { ...c, mode: c.mode ?? 'fill' } as unknown as Change
  })
}

/** Works out a change without making it. `fill` (the default) only writes a field that is empty. */
export function planCard(card: Json, changes: unknown, now = Date.now()): CardPlan {
  const next = clone(card)
  const diff: CardPlan['diff'] = []
  const seen = new Set<string>()
  for (const change of changesOf(changes, ['field', 'subject', 'from', 'to', 'value', 'mode'])) {
    const { value, mode, ...ref } = change
    const id = [ref.field, ref.subject ?? (ref.field.startsWith('profile.') ? 'main' : ''), ref.from ?? '', ref.to ?? ''].join('|')
    if (seen.has(id)) fail(`${ref.field} is changed twice`)
    seen.add(id)
    const access = slot(next, ref)
    const before = access.get(next)
    if (mode === 'fill' && !isEmpty(before)) fail(`${ref.field} is not empty. Use mode "set" to replace it, after the user agrees.`, 422)
    const after = access.check(value)
    if (equal(before, after)) continue
    access.put(next, after, now)
    diff.push({ ...ref, before: clipped(before, SHOWN_DIFF).value, after })
  }
  if (!diff.length) fail('Nothing would change.', 422)
  const set: Json = {}
  const studio: Json = {}
  for (const key of Object.keys(next)) if (key !== 'studio' && !equal(card[key], next[key])) set[key] = next[key]
  for (const key of Object.keys(bagOf(next.studio))) if (!equal(bagOf(card.studio)[key], bagOf(next.studio)[key])) studio[key] = bagOf(next.studio)[key]
  const derived = ['description', 'personality'].filter((k) => k in set && !diff.some((d) => d.field === `core.${k}`))
  return { set, studio, diff, derived }
}

// ---------- applying and undoing a plan ----------

/** What a plan replaced, enough to put it back and to tell whether it is still what stands there. */
export interface Undo {
  set: Json
  unset: string[]
  studio: Json
  studioUnset: string[]
  applied: { set: Json; studio: Json }
}

export function applyPlan(card: Json, plan: Pick<CardPlan, 'set' | 'studio'>): { card: Json; undo: Undo } {
  const studioNow = bagOf(card.studio)
  const undo: Undo = { set: {}, unset: [], studio: {}, studioUnset: [], applied: clone({ set: plan.set, studio: plan.studio }) }
  for (const key of Object.keys(plan.set)) {
    if (key in card) undo.set[key] = clone(card[key])
    else undo.unset.push(key)
  }
  for (const key of Object.keys(plan.studio)) {
    if (key in studioNow) undo.studio[key] = clone(studioNow[key])
    else undo.studioUnset.push(key)
  }
  const next: Json = { ...card, ...plan.set }
  if (Object.keys(plan.studio).length) next.studio = { ...studioNow, ...plan.studio }
  return { card: next, undo }
}

/** Puts back what a plan replaced; refuses when any of those keys was changed again since. */
export function undoPlan(card: Json, undo: Undo): Json {
  const studio = { ...bagOf(card.studio) }
  for (const [key, value] of Object.entries(undo.applied.set)) if (!equal(card[key], value)) fail(`${key} was changed again since; undo would lose that.`, 409)
  for (const [key, value] of Object.entries(undo.applied.studio)) if (!equal(studio[key], value)) fail(`${key} was changed again since; undo would lose that.`, 409)
  const next: Json = { ...card, ...undo.set }
  for (const key of undo.unset) delete next[key]
  if (Object.keys(undo.applied.studio).length) {
    Object.assign(studio, undo.studio)
    for (const key of undo.studioUnset) delete studio[key]
    next.studio = studio
  }
  return next
}

// ---------- lorebooks ----------

const ENTRY_FIELDS: Record<string, 'text' | 'list' | 'bool' | 'order' | 'status'> = {
  content: 'text', title: 'text', memo: 'text', folder: 'text', keys: 'list', secondaryKeys: 'list', enabled: 'bool', order: 'order', status: 'status',
}
const entriesOf = (book: Json): Bag[] => listOf(book.entries).filter(isBag)

const badRegex = (key: string): boolean => {
  const literal = /^\/(.*)\/([a-z]*)$/s.exec(key)
  try {
    new RegExp(literal ? literal[1]! : key, literal ? literal[2] : '')
    return false
  } catch {
    return true
  }
}

/** What would keep an entry from ever firing, or make it fire with nothing. */
export function entryProblems(entry: Bag): string[] {
  const keys = listOf(entry.keys).filter((k): k is string => typeof k === 'string' && !!k.trim())
  const out: string[] = []
  if (!str(entry.content).trim()) out.push('no content')
  const status = str(entry.status) || (entry.constant === true ? 'constant' : 'normal')
  if (status === 'normal' && !keys.length) out.push('no keys and not constant: it never fires')
  if (entry.keysRegex === true) for (const key of keys) if (badRegex(key)) out.push(`bad regular expression: ${key.slice(0, 40)}`)
  return out
}

/** Entries matching a word in their title, keys or content (all entries when the query is empty). */
export function findEntries(book: Json, query: unknown, limit = 8) {
  const needle = str(query).trim().toLowerCase()
  const hits = entriesOf(book).filter((e) => !needle || [e.title, e.memo, e.content, ...listOf(e.keys)].some((v) => str(v).toLowerCase().includes(needle)))
  return {
    matched: hits.length,
    entries: hits.slice(0, Math.min(Math.max(1, limit), 20)).map((e) => ({
      uid: e.uid,
      title: str(e.title).slice(0, 80),
      keys: listOf(e.keys).slice(0, 8),
      enabled: e.enabled !== false,
      status: str(e.status) || 'normal',
      length: str(e.content).length,
      ...(entryProblems(e).length ? { problems: entryProblems(e) } : {}),
    })),
  }
}

/** Trigger validation of a whole book: broken entries, and keys that fire more than one. */
export function checkBook(book: Json) {
  const problems = entriesOf(book).filter((e) => e.enabled !== false).flatMap((e) => {
    const found = entryProblems(e)
    return found.length ? [{ uid: e.uid, title: str(e.title).slice(0, 80), problems: found }] : []
  })
  const byKey = new Map<string, unknown[]>()
  for (const e of entriesOf(book)) {
    if (e.enabled === false) continue
    for (const key of listOf(e.keys)) {
      const id = str(key).trim().toLowerCase()
      if (id) byKey.set(id, [...(byKey.get(id) ?? []), e.uid])
    }
  }
  const shared = [...byKey].filter(([, uids]) => uids.length > 1).map(([key, uids]) => ({ key, uids }))
  return { entries: entriesOf(book).length, problems: problems.slice(0, 20), problemCount: problems.length, sharedKeys: shared.slice(0, 20), sharedKeyCount: shared.length }
}

export function readEntries(book: Json, uids: unknown) {
  const list = Array.isArray(uids) && uids.length && uids.length <= MAX_READS ? uids : fail(`uids is a list of 1 to ${MAX_READS}`)
  return (list as unknown[]).map((uid) => {
    const entry = entriesOf(book).find((e) => e.uid === uid) ?? fail(`No entry ${String(uid)} in this book.`, 422)
    return Object.fromEntries([['uid', uid], ...Object.keys(ENTRY_FIELDS).filter((k) => entry![k] !== undefined).map((k) => [k, clipped(entry![k], SHOWN_TEXT).value])])
  })
}

export interface BookPlan {
  /** The changed entries, whole, by uid. */
  entries: Bag[]
  diff: { uid: unknown; field: string; before: unknown; after: unknown }[]
}

/** Works out entry edits by stable uid. New entries and deletions stay with the editor. */
export function planBook(book: Json, changes: unknown): BookPlan {
  if (book.ownerChatId) fail("This book belongs to one chat's world; the World tab edits it.", 422)
  const changed = new Map<unknown, Bag>()
  const diff: BookPlan['diff'] = []
  const seen = new Set<string>()
  for (const change of changesOf(changes, ['uid', 'field', 'value', 'mode']) as unknown as (Change & { uid: unknown })[]) {
    const { uid, field, value, mode } = change
    const kind = Object.prototype.hasOwnProperty.call(ENTRY_FIELDS, field) ? ENTRY_FIELDS[field]! : fail(`Unknown entry field "${field}"`)
    if (seen.has(`${String(uid)}|${field}`)) fail(`${field} of entry ${String(uid)} is changed twice`)
    seen.add(`${String(uid)}|${field}`)
    const entry = changed.get(uid) ?? clone(entriesOf(book).find((e) => e.uid === uid) ?? fail(`No entry ${String(uid)} in this book.`, 422))
    const before = entry![field]
    if (mode === 'fill' && !isEmpty(before)) fail(`${field} is not empty. Use mode "set" to replace it, after the user agrees.`, 422)
    const after =
      kind === 'list' ? listValue(value, field)
      : kind === 'bool' ? (typeof value === 'boolean' ? value : fail(`${field} is true or false`))
      : kind === 'order' ? intValue(value, field, -100_000, 100_000)
      : kind === 'status' ? (['normal', 'constant', 'vectorized'].includes(value as string) ? value : fail('status is normal, constant or vectorized'))
      : textValue(value, field)
    if (equal(before, after)) continue
    entry![field] = after
    changed.set(uid, entry!)
    diff.push({ uid, field, before: clipped(before, SHOWN_DIFF).value, after })
  }
  if (!diff.length) fail('Nothing would change.', 422)
  return { entries: [...changed.values()], diff }
}

/** The book with these entries in the places of the ones with the same uid. */
export function putEntries(book: Json, entries: Bag[]): Json {
  const byUid = new Map(entries.map((e) => [e.uid, e]))
  return { ...book, entries: listOf(book.entries).map((e) => byUid.get(bagOf(e).uid) ?? e) }
}
