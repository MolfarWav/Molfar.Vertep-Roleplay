// Field-level reads and edits of a card and a lorebook (Molfar.Vertep#623): the one place that knows
// how a named field maps onto the stored JSON. Pure: no files, no store, no network. It works on the
// stored shapes (docs/DATA-FORMATS.md), so whatever it does not name is carried over untouched.
// Two callers: the editor (lib/card-operations.ts) and the `cards` plugin, which carries a built copy
// of this file (`bun scripts/sync-card-ops.ts` after any change here).

import { relationsOf, saveDirection, samePerson, withRelations } from '@/lib/card-relations'
import { cleanMoreKeys, cleanSceneFilter, MORE_KEYS_MAX, SCENE_BANDS } from '@/lib/lore-conditions'
import { applyProfile, normalizeProfile, profileName, profileOutOfDate, summaryFits, summaryOn, summaryText, textHash, LIST_FIELDS, PROFILE_VERSION, SECTION_FIELDS, withProfile, type Profile } from '@/lib/profile'

type Bag = Record<string, unknown>
export type Json = Record<string, unknown>

const MAX_CHANGES = 8
const MAX_READS = 8
/** A lorebook takes more in one go: a whole new book is one card for the user (#643). */
const MAX_BOOK_CHANGES = 100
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
    profile: [...PROFILE_FIELDS.keys(), 'summary', 'intimacy'],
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

/** Stores `next` as the card's Profile and, unless it is Free write, the description and personality it writes. */
function writeProfile(c: Json, next: Profile, now: number): void {
  const root = profileRaw(c)!
  if (root.v !== undefined && root.v !== PROFILE_VERSION) fail('This Profile was written by a newer version of the app.', 422)
  const free = !!normalizeProfile(root).free
  // texts with no stamp and nothing in them are not yet written: there is no hand edit to lose
  const unwritten = !normalizeProfile(root).compiled && !str(c.description).trim() && !str(c.personality).trim()
  if (!free && !unwritten && profileOutOfDate(asExtras(c))) fail('The description or personality was edited by hand since the Profile wrote them. Settle that in the Profile tab first.', 422)
  // the texts are written from the normalized profile; what is stored keeps every unknown key as it was
  const compiled = applyProfile(asExtras(c), normalizeProfile(next), now)
  const stamp = (bagOf(compiled.cardExtras?.extensions).molfar_profile as Profile).compiled
  const stored = withProfile(asExtras(c), free ? next : { ...next, compiled: { ...next.compiled, ...stamp! } })
  c.extensions = stored.cardExtras!.extensions
  if (!free) {
    c.description = compiled.description
    c.personality = compiled.personality
  }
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

  // the free prose that stands in for the lists (or for Closeness and Sexuality) while it is on; writing it does not switch it on
  if (group === 'profile' && (rest === 'summary' || rest === 'intimacy')) {
    const at = (c: Json) => profileSubject(profileRaw(c), ref.subject)
    return {
      get: (c) => bagOf((at(c).profile as unknown as Bag)[rest]).text,
      check: (v) => textValue(v, ref.field),
      put: (c, v, now) => {
        const root = profileRaw(c)!
        const { profile: subject, index } = at(c)
        const stamped = summaryFits(normalizeProfile({ ...subject, [rest]: { ...bagOf((subject as unknown as Bag)[rest]), text: v } }), rest)
        const changed = { ...subject, [rest]: stamped[rest] }
        writeProfile(c, (index < 0 ? changed : { ...root, cast: root.cast!.map((m, i) => (i === index ? changed : m)) }) as Profile, now)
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
        const changed = { ...subject, [key]: { ...bagOf((subject as unknown as Bag)[key]), [field]: v } }
        writeProfile(c, (index < 0 ? changed : { ...root, cast: root.cast!.map((m, i) => (i === index ? changed : m)) }) as Profile, now)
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
  // "sent": the card's text carries the Summary and not the lists, so a change of a list reaches no chat
  const summaryOf = (m: unknown) => {
    const p = normalizeProfile(m)
    return Object.fromEntries((['summary', 'intimacy'] as const).filter((kind) => summaryText(p, kind)).map((kind) => [kind, summaryOn(p, kind) ? 'sent' : 'kept']))
  }
  const subjects = root
    ? [
        { id: 'main', name: profileName(normalizeProfile(root)).slice(0, 96), ...summaryOf(root) },
        ...cast.slice(0, 31).flatMap((m, i) => (isBag(m) ? [{ id: `cast:${i + 1}`, name: profileName(normalizeProfile(m), i + 1).slice(0, 96), ...summaryOf(m) }] : [])),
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
  diff: (FieldRef & { op?: 'add' | 'remove'; before: unknown; after: unknown })[]
  /** Stored texts rewritten because the Profile changed. */
  derived: string[]
}

interface Change extends FieldRef { value: unknown; mode: 'fill' | 'set'; op?: 'add' | 'remove' }

/** What the caller knows beyond the card: the plugin reads the lorebook a link names. */
export interface PlanOptions {
  /** The stored book, or null when there is none. Without it a link is not checked. */
  book?: (id: string) => Json | null
}

function changesOf(changes: unknown, keys: string[], max = MAX_CHANGES): Change[] {
  const list = Array.isArray(changes) && changes.length && changes.length <= max ? changes : fail(`changes is a list of 1 to ${max}`)
  return (list as unknown[]).map((raw) => {
    const c = onlyKeys(raw, keys, 'change')
    if (c.mode !== undefined && c.mode !== 'fill' && c.mode !== 'set') fail('mode is fill or set')
    return { ...c, mode: c.mode ?? 'fill' } as unknown as Change
  })
}

// ---------- lists on a card: links, cast, souls, pictures ----------

const BOOK_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/
/** A picture of the engine's asset store. A card keeps no other picture a plugin may set (#632). */
export const ASSET_URL = /^\/v1\/assets\/[a-f0-9]{64}$/
const validSoulName = (name: string): boolean => name.length > 0 && name.length <= 60 && !UNSAFE.includes(name)
const MAX_CAST = 31
const MAX_GALLERY = 200
const MAX_SPRITES = 400
/** The fields that take `op: "add" | "remove"` instead of a value to write. */
export const LIST_OPS: Record<string, ('add' | 'remove')[]> = {
  'books.linked': ['add', 'remove'],
  'profile.cast': ['add'],
  soul: ['add'],
  gallery: ['add', 'remove'],
  sprite: ['add', 'remove'],
}
const sameName = (a: unknown, b: unknown): boolean => str(a).trim().toLowerCase() === str(b).trim().toLowerCase()
/** A sprite view: "portrait", "bust" or "full". */
const spriteViewOf = (value: unknown): string => {
  const v = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return ['portrait', 'bust', 'full'].includes(v) ? v : fail('sprite view is "portrait", "bust" or "full" (or leave it out)', 422)
}
const oneLine = (value: unknown, field: string, max: number): string => {
  const text = textValue(value, field, max)
  return /[\r\n]/.test(text) ? fail(`${field} is one line`) : text
}

/** One add or remove on a list of the card; writes into `c` (a private copy). */
function listChange(c: Json, change: Change, now: number, n: number, opts: PlanOptions): { subject?: string; before: unknown; after: unknown } {
  const { field, op, value, subject, mode } = change
  const allowed = Object.prototype.hasOwnProperty.call(LIST_OPS, field) ? LIST_OPS[field]! : fail(`${field} takes no op`)
  if (!op || !allowed.includes(op)) fail(`${field} takes op ${allowed.join(' or ')}`)
  const studio = bagOf(c.studio)

  if (field === 'books.linked') {
    const id = typeof value === 'string' && BOOK_ID.test(value) ? value : fail('books.linked takes a lorebook id as value')
    const linked = listOf(studio.linkedLorebookIds).filter((x): x is string => typeof x === 'string')
    if (op === 'add') {
      if (studio.embeddedLorebookId === id) fail("This is the card's own book already.", 422)
      if (linked.includes(id)) fail('This book is linked already.', 422)
      if (opts.book) {
        const book = opts.book(id) ?? fail(`No lorebook ${id}.`, 422)
        if (book!.ownerChatId) fail("A chat's world book is never linked to a card.", 422)
      }
      c.studio = { ...studio, linkedLorebookIds: [...linked, id] }
    } else {
      if (!linked.includes(id)) fail('This book is not linked to the card.', 422)
      c.studio = { ...studio, linkedLorebookIds: linked.filter((x) => x !== id) }
    }
    return { before: op === 'add' ? null : id, after: op === 'add' ? id : null }
  }

  if (field === 'profile.cast') {
    const root = profileRaw(c) ?? fail('This card has no Profile: start one in the editor first.', 422)
    const name = oneLine(value, 'profile.cast', 80)
    const cast = Array.isArray(root!.cast) ? root!.cast : []
    if (cast.length >= MAX_CAST) fail(`A card's Profile holds ${MAX_CAST} more characters at most.`, 422)
    if ([root!, ...cast].some((m, i) => isBag(m) && sameName(profileName(normalizeProfile(m), i), name))) fail(`${name} is in the Profile already.`, 422)
    writeProfile(c, { ...root!, cast: [...cast, { identity: { first: name } }] } as Profile, now)
    return { subject: `cast:${cast.length + 1}`, before: null, after: name }
  }

  if (field === 'soul') {
    const name = str(subject).trim()
    if (!validSoulName(name)) fail('soul takes the new name as subject: 1 to 60 characters')
    const extra = value === undefined ? {} : onlyKeys(value, ['class', 'pronouns'], 'soul')
    if (extra.class !== undefined && !SOUL_CLASSES.includes(extra.class as string)) fail(`soul.class is one of ${SOUL_CLASSES.join(', ')}`)
    if (extra.pronouns !== undefined && !SOUL_PRONOUNS.includes(extra.pronouns as string)) fail(`soul.pronouns is one of ${SOUL_PRONOUNS.join(', ')}`)
    if (Object.keys(soulsOf(c)).some((k) => sameName(k, name))) fail(`${name} has a soul already.`, 422)
    const extensions = clone(extensionsOf(c))
    const soul = bagOf(extensions.molfar_soul)
    // as the Soul tab saves one: locked, signed by who set it
    const fresh = { ...extra, locked: true, ratedBy: 'molfar' }
    extensions.molfar_soul = { ...soul, v: soul.v ?? 1, characters: { ...bagOf(soul.characters), [name]: fresh } }
    c.extensions = extensions
    return { subject: name, before: null, after: fresh }
  }

  if (field === 'gallery') {
    const items = listOf(studio.gallery)
    if (op === 'add') {
      const input = onlyKeys(value, ['url', 'caption'], 'gallery')
      const url = typeof input.url === 'string' && ASSET_URL.test(input.url) ? input.url : fail('gallery takes url "/v1/assets/<id>": a picture of the asset store')
      if (items.some((x) => bagOf(x).url === url)) fail('This picture is in the gallery already.', 422)
      if (items.length >= MAX_GALLERY) fail(`The gallery holds ${MAX_GALLERY} pictures at most.`, 422)
      const item = { id: `gal_${(now + n).toString(36)}`, url, type: 'image', caption: input.caption === undefined ? '' : oneLine(input.caption, 'caption', 200) }
      c.studio = { ...studio, gallery: [...items, item] }
      return { subject: item.id, before: null, after: item }
    }
    const at = items.findIndex((x) => bagOf(x).id === subject)
    if (at < 0) fail('Unknown gallery item: subject is its id from the outline.', 422)
    c.studio = { ...studio, gallery: items.filter((_, i) => i !== at) }
    return { subject, before: items[at], after: null }
  }

  // sprite: one picture per (character, outfit, view, name), compared without case
  const input = onlyKeys(value, op === 'add' ? ['name', 'url', 'character', 'outfit', 'view'] : ['name', 'character', 'outfit', 'view'], 'sprite')
  const key = {
    name: oneLine(input.name, 'sprite name', 40),
    ...(input.character !== undefined ? { character: oneLine(input.character, 'sprite character', 60) } : {}),
    ...(input.outfit !== undefined && !sameName(input.outfit, 'default') ? { outfit: oneLine(input.outfit, 'sprite outfit', 40) } : {}),
    ...(input.view !== undefined && input.view !== '' ? { view: spriteViewOf(input.view) } : {}),
  }
  const sprites = listOf(studio.expressions)
  const at = sprites.findIndex((s) => sameName(bagOf(s).name, key.name) && sameName(bagOf(s).character, key.character) && sameName(bagOf(s).outfit || 'default', key.outfit || 'default') && sameName(bagOf(s).view, key.view))
  if (op === 'remove') {
    if (at < 0) fail('No such sprite on the card.', 422)
    c.studio = { ...studio, expressions: sprites.filter((_, i) => i !== at) }
    return { subject: key.name, before: sprites[at], after: null }
  }
  const url = typeof input.url === 'string' && ASSET_URL.test(input.url) ? input.url : fail('sprite takes url "/v1/assets/<id>": a picture of the asset store')
  if (at >= 0 && mode !== 'set') fail('This sprite is there already. Use mode "set" to replace its picture, after the user agrees.', 422)
  if (at < 0 && sprites.length >= MAX_SPRITES) fail(`A card holds ${MAX_SPRITES} sprites at most.`, 422)
  const sprite = { ...(at >= 0 ? bagOf(sprites[at]) : key), url }
  c.studio = { ...studio, expressions: at >= 0 ? sprites.map((s, i) => (i === at ? sprite : s)) : [...sprites, sprite] }
  return { subject: key.name, before: at >= 0 ? sprites[at] : null, after: sprite }
}

/** Works out a change without making it. `fill` (the default) only writes a field that is empty. */
export function planCard(card: Json, changes: unknown, now = Date.now(), opts: PlanOptions = {}): CardPlan {
  const next = clone(card)
  const diff: CardPlan['diff'] = []
  const seen = new Set<string>()
  changesOf(changes, ['field', 'subject', 'from', 'to', 'value', 'mode', 'op']).forEach((change, n) => {
    const { value, mode, op, ...ref } = change
    if (op !== undefined) {
      const id = [ref.field, op, ref.subject ?? '', JSON.stringify(value ?? null)].join('|')
      if (seen.has(id)) fail(`${ref.field} is changed twice`)
      seen.add(id)
      const { subject, before, after } = listChange(next, change, now, n, opts)
      diff.push({ field: ref.field, op, ...(subject !== undefined ? { subject } : {}), before: clipped(before, SHOWN_DIFF).value, after })
      return
    }
    if (Object.prototype.hasOwnProperty.call(LIST_OPS, ref.field)) fail(`${ref.field} takes op ${LIST_OPS[ref.field]!.join(' or ')}`)
    const id = [ref.field, ref.subject ?? (ref.field.startsWith('profile.') ? 'main' : ''), ref.from ?? '', ref.to ?? ''].join('|')
    if (seen.has(id)) fail(`${ref.field} is changed twice`)
    seen.add(id)
    const access = slot(next, ref)
    const before = access.get(next)
    if (mode === 'fill' && !isEmpty(before)) fail(`${ref.field} is not empty. Use mode "set" to replace it, after the user agrees.`, 422)
    const after = access.check(value)
    if (equal(before, after)) return
    access.put(next, after, now)
    diff.push({ ...ref, before: clipped(before, SHOWN_DIFF).value, after })
  })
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

type EntryKind = 'text' | 'list' | 'bool' | 'secret' | 'moreKeys' | 'sceneFilter' | readonly string[] | { min: number; max: number }
const MESSAGES = { min: 0, max: 9999 }
/** The entry fields an operation may set, with what each takes: a list of words is a choice, a pair a whole number. */
const ENTRY_FIELDS: Record<string, EntryKind> = {
  content: 'text', title: 'text', memo: 'text', folder: 'text', keys: 'list', secondaryKeys: 'list', enabled: 'bool',
  order: { min: -100_000, max: 100_000 }, status: ['normal', 'constant', 'vectorized'],
  keysRegex: 'bool', selectiveLogic: ['AND_ANY', 'AND_ALL', 'NOT_ANY', 'NOT_ALL'], moreKeys: 'moreKeys', sceneFilter: 'sceneFilter',
  position: ['before_char', 'after_char', 'before_em', 'after_em', 'before_an', 'after_an', 'at_depth'], depth: MESSAGES, role: ['system', 'user', 'assistant'],
  probability: { min: 1, max: 100 }, group: 'text', groupWeight: MESSAGES, groupPrioritize: 'bool',
  sticky: MESSAGES, cooldown: MESSAGES, delay: MESSAGES, latch: 'bool', secret: 'secret',
  nonRecursable: 'bool', preventFurtherRecursion: 'bool', delayUntilRecursion: 'bool', ignoreBudget: 'bool',
}
/** Fields a change may clear with `null`, and what an entry without them stores (undefined: the key goes away). */
const CLEARED: Record<string, unknown> = {
  memo: '', folder: undefined, secondaryKeys: [], group: '', probability: undefined, moreKeys: undefined, sceneFilter: undefined, secret: undefined,
}
const has = (bag: object, key: string): boolean => Object.prototype.hasOwnProperty.call(bag, key)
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
  /** The changed and the new entries, whole, by uid. */
  entries: Bag[]
  /** The uids of the entries to delete. */
  removed: unknown[]
  diff: { uid: unknown; field: string; op?: 'add' | 'delete'; before: unknown; after: unknown }[]
}

const entrySummary = (e: Bag) => ({ title: str(e.title).slice(0, 80), keys: listOf(e.keys).slice(0, 8), status: str(e.status) || 'normal', length: str(e.content).length })

/** A list of names or words inside a structured field; absent or empty = none. */
const wordsIn = (bag: Bag, key: string, field: string): string[] => (bag[key] === undefined || (Array.isArray(bag[key]) && !(bag[key] as unknown[]).length) ? [] : listValue(bag[key], `${field}.${key}`))

/** The checked value of one entry field. A structured field with a word out of place is refused, not repaired: the
 *  app would drop that part silently and the entry would fire where nobody meant it to. */
function entryValue(field: string, value: unknown): unknown {
  const kind = has(ENTRY_FIELDS, field) ? ENTRY_FIELDS[field]! : fail(`Unknown entry field "${field}"`)
  if (Array.isArray(kind)) return kind.includes(value as string) ? value : fail(`${field} is one of ${kind.join(', ')}`)
  if (kind === 'list') return listValue(value, field)
  if (kind === 'bool') return typeof value === 'boolean' ? value : fail(`${field} is true or false`)
  if (kind === 'text') return textValue(value, field)
  if (kind === 'secret') {
    const v = onlyKeys(value, ['knownBy', 'cover', 'reveal', 'happens'], field)
    return {
      knownBy: wordsIn(v, 'knownBy', field), cover: v.cover === undefined || v.cover === '' ? '' : textValue(v.cover, `${field}.cover`), reveal: wordsIn(v, 'reveal', field),
      ...(v.happens === undefined ? {} : { happens: textValue(v.happens, `${field}.happens`, 160) }),
    }
  }
  if (kind === 'moreKeys') {
    if (!Array.isArray(value) || !value.length || value.length > MORE_KEYS_MAX) fail(`${field} takes a list of 1 to ${MORE_KEYS_MAX} blocks {logic, keys}`)
    for (const raw of value as unknown[]) {
      const block = onlyKeys(raw, ['logic', 'keys'], field)
      entryValue('selectiveLogic', block.logic)
      listValue(block.keys, `${field}.keys`)
    }
    return cleanMoreKeys(value)
  }
  if (kind === 'sceneFilter') {
    const v = onlyKeys(value, ['places', 'placesExclude', 'present', 'presentExclude', 'times', 'weather', 'weatherExclude'], field)
    for (const key of ['places', 'present', 'weather']) {
      wordsIn(v, key, field)
      if (v[`${key}Exclude`] !== undefined && typeof v[`${key}Exclude`] !== 'boolean') fail(`${field}.${key}Exclude is true or false`)
    }
    const bad = wordsIn(v, 'times', field).find((t) => !(SCENE_BANDS as readonly string[]).includes(t.toLowerCase()))
    if (bad) fail(`${field}.times is a list of ${SCENE_BANDS.join(', ')}`)
    return cleanSceneFilter(v) ?? fail(`${field} needs at least one place, name, time or weather`)
  }
  const range = kind as { min: number; max: number }
  return intValue(value, field, range.min, range.max)
}

/** A new entry in the stored shape, as the editor's New entry makes it, with what the change names. */
function newEntry(uid: number, raw: unknown): Bag {
  const input = onlyKeys(raw, Object.keys(ENTRY_FIELDS), 'entry')
  if (input.content === undefined) fail('A new entry needs content')
  const named = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, entryValue(k, v)]))
  const entry: Bag = {
    uid, title: '', memo: '', keys: [], keysRegex: false, secondaryKeys: [], selectiveLogic: 'AND_ANY', status: 'normal', content: '',
    position: 'after_char', depth: 4, role: 'system', order: 100, enabled: true, ...named,
  }
  const problems = entryProblems(entry)
  if (problems.length) fail(`The new entry would not work: ${problems.join('; ')}`, 422)
  return entry
}

/** Works out entry edits by stable uid, new entries (`{op:"add", entry}`, the next free uid) and deletions
 *  (`{op:"delete", uid}`). A uid is never reused while its entry is in the book. */
export function planBook(book: Json, changes: unknown): BookPlan {
  if (book.ownerChatId) fail("This book belongs to one chat's world; the World tab edits it.", 422)
  const changed = new Map<unknown, Bag>()
  const added: Bag[] = []
  const removed: unknown[] = []
  const diff: BookPlan['diff'] = []
  const seen = new Set<string>()
  let nextUid = entriesOf(book).reduce((n, e) => (typeof e.uid === 'number' && e.uid >= n ? e.uid + 1 : n), 1)
  const existing = (uid: unknown): Bag => entriesOf(book).find((e) => e.uid === uid) ?? fail(`No entry ${String(uid)} in this book.`, 422)
  for (const change of changesOf(changes, ['uid', 'field', 'value', 'mode', 'op', 'entry'], MAX_BOOK_CHANGES) as unknown as (Change & { uid: unknown; op?: string; entry?: unknown })[]) {
    const { uid, field, value, mode } = change
    const op = change.op as string | undefined
    if (op === 'add') {
      onlyKeys(change, ['op', 'entry', 'mode'], 'add')
      const entry = newEntry(nextUid++, change.entry)
      added.push(entry)
      diff.push({ uid: entry.uid, field: 'entry', op: 'add', before: null, after: entrySummary(entry) })
      continue
    }
    if (op === 'delete') {
      onlyKeys(change, ['op', 'uid', 'mode'], 'delete')
      if (removed.includes(uid) || changed.has(uid)) fail(`Entry ${String(uid)} is changed twice`)
      removed.push(uid)
      diff.push({ uid, field: 'entry', op: 'delete', before: entrySummary(existing(uid)), after: null })
      continue
    }
    if (op !== undefined) fail('op is add or delete; an edit names uid and field')
    if (removed.includes(uid)) fail(`Entry ${String(uid)} is deleted and changed`)
    if (seen.has(`${String(uid)}|${field}`)) fail(`${field} of entry ${String(uid)} is changed twice`)
    seen.add(`${String(uid)}|${field}`)
    const entry = changed.get(uid) ?? clone(existing(uid))
    const before = entry[field]
    if (mode === 'fill' && !isEmpty(before) && has(ENTRY_FIELDS, field)) fail(`${field} is not empty. Use mode "set" to replace it, after the user agrees.`, 422)
    const cleared = value === null && has(CLEARED, field)
    const after = cleared ? clone(CLEARED[field]) : entryValue(field, value)
    if (equal(before, after) || (cleared && isEmpty(before))) continue
    if (after === undefined) delete entry[field]
    else entry[field] = after
    changed.set(uid, entry)
    diff.push({ uid, field, before: clipped(before, SHOWN_DIFF).value, after: after ?? null })
  }
  if (!diff.length) fail('Nothing would change.', 422)
  return { entries: [...changed.values(), ...added], removed, diff }
}

/** What a book plan replaced: each entry as it was (null: it was new) with its place, and as the plan left it (null: deleted). */
export interface BookUndo {
  was: { uid: unknown; entry: Bag | null; index: number }[]
  now: { uid: unknown; entry: Bag | null }[]
}

export function applyBook(book: Json, plan: Pick<BookPlan, 'entries' | 'removed'>): { book: Json; undo: BookUndo } {
  const byUid = new Map(plan.entries.map((e) => [e.uid, e]))
  const undo: BookUndo = { was: [], now: [] }
  const entries: unknown[] = []
  listOf(book.entries).forEach((e, index) => {
    const uid = bagOf(e).uid
    if (plan.removed.includes(uid)) {
      undo.was.push({ uid, entry: clone(e as Bag), index })
      undo.now.push({ uid, entry: null })
    } else if (byUid.has(uid)) {
      undo.was.push({ uid, entry: clone(e as Bag), index })
      undo.now.push({ uid, entry: clone(byUid.get(uid)!) })
      entries.push(byUid.get(uid))
      byUid.delete(uid)
    } else entries.push(e)
  })
  for (const [uid, entry] of byUid) {
    undo.was.push({ uid, entry: null, index: -1 })
    undo.now.push({ uid, entry: clone(entry) })
    entries.push(entry)
  }
  return { book: { ...book, entries }, undo }
}

/** Puts back what a book plan changed; refuses when any of those entries was changed again since. */
export function undoBook(book: Json, undo: BookUndo): Json {
  const list = listOf(book.entries)
  for (const { uid, entry } of undo.now) {
    if (!equal(list.find((e) => bagOf(e).uid === uid) ?? null, entry)) fail(`Entry ${String(uid)} was changed again since; undo would lose that.`, 409)
  }
  const back = new Map(undo.was.map((w) => [w.uid, w.entry]))
  const entries = list.flatMap((e) => {
    const uid = bagOf(e).uid
    if (!back.has(uid)) return [e]
    const was = back.get(uid)
    back.delete(uid)
    return was ? [was] : []
  })
  for (const w of undo.was.filter((x) => x.entry && back.has(x.uid)).sort((a, b) => a.index - b.index)) entries.splice(w.index < 0 ? entries.length : Math.min(w.index, entries.length), 0, w.entry)
  return { ...book, entries }
}

/** A new book as the app's New lorebook makes it (without its id), with up to 100 new entries. */
export function planNewBook(name: unknown, changes: unknown): { book: Json; diff: BookPlan['diff'] } {
  const title = oneLine(name, 'name', 120)
  const empty: Json = {
    name: title, folderId: null, globalActive: false, linkedCharacterIds: [], entries: [],
    settings: { scanDepth: 4, contextPercent: 25, budgetCap: 0, minActivations: 0, maxRecursion: 2, insertionStrategy: 'character_first', caseSensitive: false, wholeWords: true, groupScoring: false, recursiveScan: true, includeNames: true, overflowAlert: true },
    vectorized: { embedding: 'all-MiniLM-L6-v2', queryMessages: 2, scoreThreshold: 0.35, topK: 10 }, isEmbedded: false, formatTemplate: '',
  }
  if (changes === undefined || (Array.isArray(changes) && !changes.length)) return { book: empty, diff: [{ uid: null, field: 'book', op: 'add', before: null, after: { name: title, entries: 0 } }] }
  if (Array.isArray(changes) && changes.some((c) => bagOf(c).op !== 'add')) fail('A new book takes only {op:"add", entry} changes')
  const plan = planBook(empty, changes)
  return { book: { ...empty, entries: plan.entries }, diff: [{ uid: null, field: 'book', op: 'add', before: null, after: { name: title, entries: plan.entries.length } }, ...plan.diff] }
}

// ---------- habits: characters/<id>/memory.json ----------
// The same rules as the Litopys plugin's editHabit and normalizeHabit (plugins/litopys/plugin.js): at most 30, ids
// k<n> from the counter nextHabit, a rule of 1 to 6 lines, no second habit with the same rule. Molfar only proposes:
// a habit added here waits in the Memory tab for the user's yes.

export const HABIT_MAX = 30
const DICE_SAME = 0.85
const APOS = /['’ʼ‘`´ʹ′]/g
const trigrams = (text: string): Set<string> => {
  const t = text.normalize('NFD').replace(/́/g, '').normalize('NFC').toLowerCase().replace(APOS, "'").replace(/ё/g, 'е').replace(/\s+/g, ' ').trim()
  const out = new Set<string>()
  if (t.length < 3) {
    if (t) out.add(t)
    return out
  }
  for (let i = 0; i + 3 <= t.length; i++) out.add(t.slice(i, i + 3))
  return out
}
function similar(a: string, b: string): boolean {
  const x = trigrams(a)
  const y = trigrams(b)
  if (!x.size || !y.size) return false
  let hit = 0
  for (const g of x) if (y.has(g)) hit++
  return (2 * hit) / (x.size + y.size) >= DICE_SAME
}

/** The habits of a memory file (the old key `skills` too), as stored. */
export function habitsOf(memory: Json | null): Bag[] {
  const m = bagOf(memory)
  return listOf(m.habits ?? m.skills).filter((k): k is Bag => isBag(k) && !!str(k.id))
}

const habitName = (v: unknown) => textValue(str(v).replace(/\s+/g, ' '), 'name', 80)
function habitRule(v: unknown): string {
  const lines = str(v).split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (!lines.length || lines.length > 6) fail('rule takes 1 to 6 lines')
  return textValue(lines.join('\n'), 'rule', 700)
}
const habitWhen = (v: unknown) => (v === '' ? '' : oneLine(str(v).replace(/\s+/g, ' '), 'when', 160))

export interface HabitsPlan {
  memory: Json
  diff: { id: string; field: string; op?: 'add' | 'remove'; before: unknown; after: unknown }[]
}

/** `{op:"add", name, rule, when?}` (a proposal), `{op:"edit", id, name?, rule?, when?, on?}`, `{op:"remove", id}`.
 *  An accepted habit is the user's: editing or removing one takes mode "set". */
export function planHabits(memory: Json | null, changes: unknown): HabitsPlan {
  const m = bagOf(memory)
  const habits = clone(habitsOf(memory))
  const top = habits.reduce((n, k) => Math.max(n, Number(str(k.id).replace(/\D/g, '')) || 0), 0)
  let counter = Math.max(Number(m.nextHabit ?? m.nextSkill) || 0, top)
  const diff: HabitsPlan['diff'] = []
  const touched = new Set<string>()
  for (const change of changesOf(changes, ['op', 'id', 'name', 'rule', 'when', 'on', 'mode']) as unknown as (Bag & { mode: string })[]) {
    const { op, mode } = change
    if (op === 'add') {
      onlyKeys(change, ['op', 'name', 'rule', 'when', 'mode'], 'add')
      if (habits.length >= HABIT_MAX) fail(`A card holds at most ${HABIT_MAX} habits.`, 422)
      const rule = habitRule(change.rule)
      if (habits.some((k) => similar(str(k.rule), rule))) fail('A habit with this rule is already there.', 422)
      const habit = { id: `k${++counter}`, name: habitName(change.name), rule, when: change.when === undefined ? '' : habitWhen(change.when), on: true, origin: 'molfar', state: 'proposed' }
      habits.push(habit)
      diff.push({ id: habit.id, field: 'habit', op: 'add', before: null, after: habit })
      continue
    }
    if (op !== 'edit' && op !== 'remove') fail('op is add, edit or remove')
    const id = str(change.id)
    if (touched.has(id)) fail(`Habit ${id} is changed twice`)
    touched.add(id)
    const at = habits.findIndex((k) => k.id === id)
    if (at < 0) fail(`No habit ${id} on this card.`, 422)
    const habit = habits[at]!
    if (habit.state !== 'proposed' && mode !== 'set') fail(`Habit ${id} is the user's (accepted). Use mode "set" to change it, after the user agrees.`, 422)
    if (op === 'remove') {
      onlyKeys(change, ['op', 'id', 'mode'], 'remove')
      habits.splice(at, 1)
      diff.push({ id, field: 'habit', op: 'remove', before: habit, after: null })
      continue
    }
    onlyKeys(change, ['op', 'id', 'name', 'rule', 'when', 'on', 'mode'], 'edit')
    const next: Bag = { ...habit }
    if (change.name !== undefined) next.name = habitName(change.name)
    if (change.rule !== undefined) next.rule = habitRule(change.rule)
    if (change.when !== undefined) next.when = habitWhen(change.when)
    if (change.on !== undefined) next.on = typeof change.on === 'boolean' ? change.on : fail('on is true or false')
    if (change.rule !== undefined && habits.some((k, i) => i !== at && similar(str(k.rule), str(next.rule)))) fail('A habit with this rule is already there.', 422)
    for (const field of ['name', 'rule', 'when', 'on']) if (!equal(habit[field], next[field])) diff.push({ id, field, before: clipped(habit[field], SHOWN_DIFF).value, after: next[field] })
    habits[at] = next
  }
  if (!diff.length) fail('Nothing would change.', 422)
  // habits were called skills until 4.67.0: the file is written back with the new keys, as Litopys does
  const { skills: _s, nextSkill: _n, ...rest } = m
  return { memory: { ...rest, v: rest.v ?? 1, habits, nextHabit: counter }, diff }
}
