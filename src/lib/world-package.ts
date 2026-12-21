// The world package (`vertep.world-package` v1, docs/WORLD-PACKAGE.md): one JSON file with a persona, cards, lorebooks,
// a saved World DM world, a group and the chat to open. Pure module: it reads the file, cuts it to the limits and links
// the keys; nothing here touches the network or the store (the import itself is src/lib/world-package-import.ts).

import { compileProfile, compileProfileText, normalizeProfile, textHash, type Profile } from '@/lib/profile'

export const PACKAGE_FORMAT = 'vertep.world-package'
export const PACKAGE_V = 1
export const PACKAGE_MAX_BYTES = 20 * 1024 * 1024

/** What Roleplay keeps of a package. The World DM's own limits (plugins/world) where a part ends up in a saved world. */
export const PACKAGE_LIMITS = {
  sourceApp: 40,
  sourceTitle: 120,
  personaName: 80,
  cards: 24,
  lorebooks: 8,
  entries: 600,
  worldName: 60,
  worldDescription: 300,
  entities: 300,
  entityName: 80,
  aliases: 6,
  entityText: 3000,
  fronts: 8,
  frontName: 80,
  frontGoal: 300,
  deck: 24,
  deckText: 400,
  worldBooks: 8,
  scenario: 4000,
  firstMessage: 6000,
  groupName: 80,
  members: 12,
} as const

const KEY = /^[A-Za-z0-9_-]{1,40}$/
const AVATAR = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/
const ENTITY_KINDS = ['person', 'place', 'group', 'thing'] as const
const LEVELS = ['off', 'chronicler', 'living', 'director', 'antagonist', 'anime', 'fanservice'] as const
const RELATIONS = ['ally', 'family', 'rival', 'enemy', 'neutral'] as const
const SIZES = [4, 6, 8] as const
const MODES = ['narrator', 'swap', 'append'] as const

export type EntityKind = (typeof ENTITY_KINDS)[number]
export type GenerationMode = (typeof MODES)[number]

export interface PackagePersona {
  key: string | null
  name: string
  description: string
  title: string
  pronouns: string
  profile?: Profile
  avatar?: string
}
export interface PackageCard { key: string | null; name: string; card: Record<string, unknown>; avatar?: string }
export interface PackageBook { key: string | null; name: string; book: Record<string, unknown> }
/** A record as the World DM keeps it, before it gets an id: links are the names of the records the keys named. */
export interface PackageEntity {
  kind: EntityKind
  name: string
  aliases: string[]
  text: string
  status: 'active' | 'past'
  pinned?: true
  relation?: string
  members?: string[]
  inside?: string
  size?: 'spot'
  place?: string
  holder?: string
}
export interface PackageFront { name: string; goal: string; clock: number; size: number }
export interface PackageOpening { scenario: string; firstMessage: string }
export interface PackageWorld {
  name: string
  description: string
  level: string
  entities: PackageEntity[]
  fronts: PackageFront[]
  deck: { text: string }[]
  /** keys of the package's books */
  lorebooks: string[]
  opening: PackageOpening | null
}
export interface PackageGroup { name: string; members: string[]; generationMode: GenerationMode }
export interface WorldPackage {
  source: { app: string; title: string; exportedAt: string }
  lang: string
  persona: PackagePersona | null
  cards: PackageCard[]
  lorebooks: PackageBook[]
  world: PackageWorld | null
  group: PackageGroup | null
  chat: { persona: string | null; with: string | null }
  /** what was cut or left out, for the summary */
  notes: string[]
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const cut = (s: string, n: number): string => (s.length > n ? s.slice(0, n) : s)
const keyOf = (v: unknown): string | null => (typeof v === 'string' && KEY.test(v) ? v : null)
const avatarOf = (v: unknown): string | undefined => (typeof v === 'string' && AVATAR.test(v) ? v : undefined)

/** Cut a list to `max`, noting how many were left out. */
function capped<T>(list: T[], max: number, what: string, notes: string[]): T[] {
  if (list.length > max) notes.push(`${what}: ${list.length - max} over the limit of ${max} left out`)
  return list.slice(0, max)
}

/** The nearest clock size (4, 6 or 8; the larger one on a tie). */
export function nearestSize(v: unknown): number {
  const n = Number(v)
  if (!Number.isFinite(n)) return 6
  let best: number = SIZES[0]
  for (const s of SIZES) if (Math.abs(s - n) <= Math.abs(best - n)) best = s
  return best
}

/** The fields of a card, flat V2 or under `data`. */
export function cardData(card: Record<string, unknown>): Record<string, unknown> {
  return isObj(card.data) ? card.data : card
}

function cardName(card: Record<string, unknown>): string {
  return str(cardData(card).name)
}

/** Unique keys: a key seen before is treated as no key (its item stays, it cannot be named). */
function claimKey(seen: Set<string>, v: unknown, what: string, notes: string[]): string | null {
  const k = keyOf(v)
  if (!k) return null
  if (seen.has(k)) {
    notes.push(`${what}: the key "${k}" is used twice; the second one is ignored`)
    return null
  }
  seen.add(k)
  return k
}

function readPersona(raw: unknown): PackagePersona | null {
  if (!isObj(raw)) return null
  const profile = isObj(raw.profile) ? normalizeProfile(raw.profile) : undefined
  const name = cut(str(raw.name) || str(profile?.identity?.first), PACKAGE_LIMITS.personaName)
  if (!name) return null
  const avatar = avatarOf(raw.avatar)
  return {
    key: keyOf(raw.key),
    name,
    description: str(raw.description),
    title: str(raw.title),
    pronouns: str(raw.pronouns),
    ...(profile ? { profile } : {}),
    ...(avatar ? { avatar } : {}),
  }
}

function readBook(raw: unknown, notes: string[], seen: Set<string>): PackageBook | null {
  if (!isObj(raw) || !isObj(raw.book)) return null
  const book = { ...raw.book }
  const entries = Array.isArray(book.entries) ? book.entries : []
  const key = claimKey(seen, raw.key, 'lorebooks', notes)
  const name = str(book.name) || key || 'Lorebook'
  book.entries = capped(entries, PACKAGE_LIMITS.entries, `lorebook "${name}"`, notes)
  if (!isObj(book.settings)) book.settings = {}
  return { key, name, book }
}

function readEntities(raw: unknown, notes: string[]): PackageEntity[] {
  const list = Array.isArray(raw) ? raw.filter(isObj) : []
  let skipped = 0
  const read: { key: string | null; e: PackageEntity; raw: Record<string, unknown> }[] = []
  const seen = new Set<string>()
  for (const r of list) {
    const kind = str(r.kind) as EntityKind
    const name = cut(str(r.name), PACKAGE_LIMITS.entityName)
    if (!ENTITY_KINDS.includes(kind) || !name) {
      skipped++
      continue
    }
    const aliases: string[] = []
    for (const a of Array.isArray(r.aliases) ? r.aliases : []) {
      const s = cut(str(a), PACKAGE_LIMITS.entityName)
      if (s && s.toLowerCase() !== name.toLowerCase() && !aliases.some((x) => x.toLowerCase() === s.toLowerCase())) aliases.push(s)
      if (aliases.length >= PACKAGE_LIMITS.aliases) break
    }
    const relation = str(r.relation)
    const e: PackageEntity = {
      kind,
      name,
      aliases,
      text: cut(str(r.text), PACKAGE_LIMITS.entityText),
      status: r.status === 'gone' ? 'past' : 'active',
      ...(r.pinned === true ? { pinned: true as const } : {}),
      ...((kind === 'person' || kind === 'group') && (RELATIONS as readonly string[]).includes(relation) ? { relation } : {}),
    }
    read.push({ key: claimKey(seen, r.key, 'world records', notes), e, raw: r })
  }
  if (skipped) notes.push(`world records: ${skipped} with no name or an unknown kind skipped`)
  const kept = capped(read, PACKAGE_LIMITS.entities, 'world records', notes)
  // keys link to the records' names: the World DM matches places, holders and members by name
  const byKey = new Map(kept.filter((x) => x.key).map((x) => [x.key as string, x.e]))
  const named = (k: unknown, kind: EntityKind): string | undefined => {
    const hit = typeof k === 'string' ? byKey.get(k) : undefined
    return hit && hit.kind === kind ? hit.name : undefined
  }
  for (const { e, raw: r } of kept) {
    if (e.kind === 'group' || e.kind === 'place') {
      const members = [...new Set((Array.isArray(r.members) ? r.members : []).map((k) => named(k, 'person')).filter((x): x is string => !!x))]
      if (members.length) e.members = members
    }
    if (e.kind === 'place') {
      const inside = named(r.inside, 'place')
      // a place inside another is a spot of it (the Places tab nests spots only)
      if (inside && inside !== e.name) {
        e.inside = inside
        e.size = 'spot'
      }
    } else if (e.kind === 'thing') {
      const holder = named(r.holder, 'person')
      const place = named(r.place, 'place')
      if (holder) e.holder = holder
      else if (place) e.place = place
    }
  }
  return kept.map((x) => x.e)
}

function readWorld(raw: unknown, notes: string[]): PackageWorld | null {
  if (!isObj(raw)) return null
  const settings = isObj(raw.settings) ? raw.settings : {}
  const level = (LEVELS as readonly string[]).includes(str(settings.level)) ? str(settings.level) : 'living'
  const fronts = capped(
    (Array.isArray(raw.fronts) ? raw.fronts : []).filter(isObj).filter((f) => str(f.name)),
    PACKAGE_LIMITS.fronts,
    'fronts',
    notes,
  ).map((f) => {
    const size = nearestSize(f.size)
    const clock = Number.isFinite(Number(f.clock)) ? Math.max(0, Math.min(size, Math.round(Number(f.clock)))) : 0
    return { name: cut(str(f.name), PACKAGE_LIMITS.frontName), goal: cut(str(f.goal), PACKAGE_LIMITS.frontGoal), clock, size }
  })
  const deck = capped(
    (Array.isArray(raw.deck) ? raw.deck : []).map((c) => cut(str(isObj(c) ? c.text : c), PACKAGE_LIMITS.deckText)).filter(Boolean),
    PACKAGE_LIMITS.deck,
    'events deck',
    notes,
  ).map((text) => ({ text }))
  const books = capped([...new Set((Array.isArray(raw.lorebooks) ? raw.lorebooks : []).map(keyOf).filter((k): k is string => !!k))], PACKAGE_LIMITS.worldBooks, "the world's lorebooks", notes)
  const o = isObj(raw.opening) ? raw.opening : null
  const scenario = o ? str(o.scenario) : ''
  const firstMessage = o ? str(o.firstMessage) : ''
  if (scenario.length > PACKAGE_LIMITS.scenario) notes.push(`opening: the scenario was cut to ${PACKAGE_LIMITS.scenario} characters`)
  if (firstMessage.length > PACKAGE_LIMITS.firstMessage) notes.push(`opening: the first message was cut to ${PACKAGE_LIMITS.firstMessage} characters`)
  return {
    name: cut(str(raw.name), PACKAGE_LIMITS.worldName) || 'World',
    description: cut(str(raw.description), PACKAGE_LIMITS.worldDescription),
    level,
    entities: readEntities(raw.entities, notes),
    fronts,
    deck,
    lorebooks: books,
    opening: scenario || firstMessage ? { scenario: cut(scenario, PACKAGE_LIMITS.scenario), firstMessage: cut(firstMessage, PACKAGE_LIMITS.firstMessage) } : null,
  }
}

/** Read a package: refused (with a message) when it is not one, cut to the limits otherwise. */
export function parseWorldPackage(raw: unknown): { ok: true; pkg: WorldPackage } | { ok: false; error: string } {
  if (!isObj(raw) || raw.format !== PACKAGE_FORMAT) return { ok: false, error: `not a world package (format must be "${PACKAGE_FORMAT}")` }
  if (raw.v !== PACKAGE_V) return { ok: false, error: `world package version ${JSON.stringify(raw.v ?? null)} is not supported (this app reads v${PACKAGE_V})` }
  const notes: string[] = []
  const src = isObj(raw.source) ? raw.source : {}
  const cardKeys = new Set<string>()
  const cards: PackageCard[] = []
  let noName = 0
  for (const c of Array.isArray(raw.cards) ? raw.cards : []) {
    if (!isObj(c) || !isObj(c.card) || !cardName(c.card)) {
      noName++
      continue
    }
    const avatar = avatarOf(c.avatar)
    cards.push({ key: claimKey(cardKeys, c.key, 'cards', notes), name: cardName(c.card), card: c.card, ...(avatar ? { avatar } : {}) })
  }
  if (noName) notes.push(`cards: ${noName} with no card or no name skipped`)
  const bookKeys = new Set<string>()
  const books = (Array.isArray(raw.lorebooks) ? raw.lorebooks : []).map((b) => readBook(b, notes, bookKeys)).filter((b): b is PackageBook => !!b)
  const g = isObj(raw.group) ? raw.group : null
  const chat = isObj(raw.chat) ? raw.chat : {}
  return {
    ok: true,
    pkg: {
      source: { app: cut(str(src.app), PACKAGE_LIMITS.sourceApp), title: cut(str(src.title), PACKAGE_LIMITS.sourceTitle), exportedAt: str(src.exportedAt) },
      lang: cut(str(raw.lang), 16),
      persona: readPersona(raw.persona),
      cards: capped(cards, PACKAGE_LIMITS.cards, 'cards', notes),
      lorebooks: capped(books, PACKAGE_LIMITS.lorebooks, 'lorebooks', notes),
      world: readWorld(raw.world, notes),
      group: g
        ? {
            name: cut(str(g.name), PACKAGE_LIMITS.groupName),
            members: capped([...new Set((Array.isArray(g.members) ? g.members : []).map(keyOf).filter((k): k is string => !!k))], PACKAGE_LIMITS.members, 'group members', notes),
            generationMode: (MODES as readonly string[]).includes(str(g.generationMode)) ? (str(g.generationMode) as GenerationMode) : 'narrator',
          }
        : null,
      chat: { persona: keyOf(chat.persona), with: chat.with === 'group' ? 'group' : keyOf(chat.with) },
      notes,
    },
  }
}

/**
 * The card as it goes to the card import: with a profile (`extensions.molfar_profile`) and an empty `description` or
 * `personality`, that field is compiled from the profile. When both were empty the profile is stamped as compiled,
 * as the Profile tab does, so the app does not write them again. The input is not changed.
 */
export function compileCardFromProfile(card: Record<string, unknown>): Record<string, unknown> {
  const nested = isObj(card.data)
  const data: Record<string, unknown> = { ...cardData(card) }
  const ext = isObj(data.extensions) ? { ...data.extensions } : null
  if (!ext || !isObj(ext.molfar_profile)) return card
  const profile = normalizeProfile(ext.molfar_profile)
  if (profile.free) return card
  const desc = str(data.description)
  const pers = str(data.personality)
  if (desc && pers) return card
  const built = compileProfile(profile)
  if (!built.description && !built.personality) return card
  if (!desc) data.description = built.description
  if (!pers) data.personality = built.personality
  if (!desc && !pers) ext.molfar_profile = { ...profile, compiled: { at: Date.now(), hash: textHash(built.description, built.personality) } }
  data.extensions = ext
  return nested ? { ...card, data } : data
}

/** The persona's own fields (everything but the id, the avatar and the switches the store adds). */
export function personaFields(p: PackagePersona): { name: string; title: string; pronouns: string; description: string; profile?: Record<string, unknown> } {
  const description = p.description || (p.profile ? compileProfileText(p.profile) : '')
  return { name: p.name, title: p.title, pronouns: p.pronouns, description, ...(p.profile ? { profile: p.profile as Record<string, unknown> } : {}) }
}

/** The body of POST /world/library/package: the world with the books' new ids. A key with no book is dropped. */
export function worldBody(w: PackageWorld, bookIds: ReadonlyMap<string, string>) {
  return {
    name: w.name,
    description: w.description,
    level: w.level,
    entities: w.entities,
    fronts: w.fronts,
    deck: w.deck,
    lorebookIds: w.lorebooks.map((k) => bookIds.get(k)).filter((x): x is string => !!x),
    ...(w.opening ? { opening: w.opening } : {}),
  }
}

/** The group's members as the cards' new ids (a key with no card is dropped). */
export function groupMemberIds(g: PackageGroup, cardIds: ReadonlyMap<string, string>): string[] {
  return [...new Set(g.members.map((k) => cardIds.get(k)).filter((x): x is string => !!x))]
}

/**
 * Who the new chat is with and as whom: `chat.with` ("group", or a card key) and `chat.persona` (the persona's key),
 * as new ids. With no `chat.with`: the group if there is one, else the only card. With no `chat.persona`: the
 * package's persona, if it has one.
 */
export function chatTarget(
  pkg: Pick<WorldPackage, 'chat' | 'persona'>,
  ids: { groupId: string | null; cardIds: ReadonlyMap<string, string>; allCardIds: readonly string[]; personaId: string | null },
): { charId: string | null; personaId: string | null } {
  const w = pkg.chat.with
  let charId: string | null = null
  if (w === 'group') charId = ids.groupId
  else if (w) charId = ids.cardIds.get(w) ?? null
  if (!w) charId = ids.groupId ?? (ids.allCardIds.length === 1 ? ids.allCardIds[0]! : null)
  const p = pkg.chat.persona
  const personaId = !p || pkg.persona?.key === p ? ids.personaId : null
  return { charId, personaId }
}
