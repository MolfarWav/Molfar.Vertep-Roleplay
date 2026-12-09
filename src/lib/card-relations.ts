// A card's own starting relations (#615): `extensions.molfar_relations`, the Relations tab of the card editor.
//
// Static on purpose: it says how the card's people stand to each other when a NEW chat begins. A chat's Dashboard seeds it into its own
// pairs (`seedCardPairs` in plugins/relations) and runs on its own from then on; nothing writes back here, and a card edited later
// changes new chats only. One row per direction (like a Dashboard edge): `{ from, to, rung?, feel?, ties?, role? }`.
// Pure module: no React, no store. Contract: docs/DATA-FORMATS.md, "Card relations".

import type { Edge } from '@/lib/dashboard'
import type { Character, Lorebook } from '@/lib/types'
import { PAIR_TIES_MAX, pairCleanTies, pairMirrorOnto, pairRungIndex, pairStartState, type PairTie } from '@/lib/pair-ties.js'
import { castOf, personName, profileOf, type Profile } from '@/lib/profile'

export const RELATIONS_VERSION = 1
/** The most pair rows a card keeps (the plugin reads no more). */
export const RELATIONS_ROWS_MAX = 200
/** The most people the owner may add by hand. */
export const RELATIONS_PEOPLE_MAX = 60

export interface RelationRow {
  from: string
  to: string
  /** closeness, an index into `PAIR_RUNGS` */
  rung?: number
  /** feeling -100..100 */
  feel?: number
  ties?: PairTie[]
  /** the card's own word for how `from` sees `to` ("rival", "older brother") */
  role?: string
}

export interface CardRelations {
  v?: number
  /** people added by hand, besides the ones the profile and the lorebook name */
  people?: string[]
  pairs?: RelationRow[]
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** One row as it may be stored: names trimmed, closeness an index, feeling an integer within ±100, clean ties; null when it names no pair. */
export function cleanRow(raw: unknown): RelationRow | null {
  if (!isObj(raw)) return null
  const from = text(raw.from, 80)
  const to = text(raw.to, 80)
  if (!from || !to || same(from, to)) return null
  const row: RelationRow = { from, to }
  const rung = pairRungIndex(raw.rung)
  if (rung >= 0) row.rung = rung
  if (typeof raw.feel === 'number' && Number.isFinite(raw.feel)) row.feel = Math.max(-100, Math.min(100, Math.round(raw.feel)))
  const ties = pairCleanTies(raw.ties)
  if (ties.length) row.ties = ties.slice(0, PAIR_TIES_MAX)
  const role = text(raw.role, 40)
  if (role) row.role = role
  return row
}

/** Rows as they may be stored: clean, one per direction (the first wins), at most RELATIONS_ROWS_MAX. */
export function cleanRows(raw: unknown): RelationRow[] {
  const out: RelationRow[] = []
  for (const item of Array.isArray(raw) ? raw : []) {
    const row = cleanRow(item)
    if (!row || out.some((r) => same(r.from, row.from) && same(r.to, row.to))) continue
    out.push(row)
    if (out.length >= RELATIONS_ROWS_MAX) break
  }
  return out
}

/** The relations saved on a card, cleaned; empty when it has none. */
export function relationsOf(c: Pick<Character, 'cardExtras'>): Required<Pick<CardRelations, 'people' | 'pairs'>> {
  const ext = c.cardExtras?.extensions
  const raw = isObj(ext) && isObj(ext.molfar_relations) ? ext.molfar_relations : {}
  return { people: cleanPeople(raw.people), pairs: cleanRows(raw.pairs) }
}

/** People added by hand as they may be stored: trimmed, no repeats (case ignored), at most RELATIONS_PEOPLE_MAX. */
export function cleanPeople(raw: unknown): string[] {
  const people: string[] = []
  for (const name of Array.isArray(raw) ? raw : []) {
    const n = text(name, 80)
    if (n && !people.some((p) => same(p, n))) people.push(n)
    if (people.length >= RELATIONS_PEOPLE_MAX) break
  }
  return people
}

/** The card with its Relations written (or removed when there is nothing in them). Other extensions are kept. */
export function withRelations(c: Pick<Character, 'cardExtras'>, rel: CardRelations | null): Pick<Character, 'cardExtras'> {
  const extras: Record<string, unknown> = { ...(c.cardExtras ?? {}) }
  const hadExt = isObj(extras.extensions)
  const ext: Record<string, unknown> = hadExt ? { ...(extras.extensions as Record<string, unknown>) } : {}
  const had = 'molfar_relations' in ext
  const people = cleanPeople(rel?.people)
  const pairs = cleanRows(rel?.pairs)
  if (rel && (people.length || pairs.length)) ext.molfar_relations = { v: RELATIONS_VERSION, ...(people.length ? { people } : {}), pairs }
  else delete ext.molfar_relations
  if (Object.keys(ext).length || had || hadExt) extras.extensions = ext
  return { cardExtras: Object.keys(extras).length ? extras : undefined }
}

/** The name of a cast member: first and family name, else its first nickname; '' when it has none (it cannot be placed on the graph). */
function memberName(m: Profile): string {
  const n = personName(m)
  if (n) return n
  const nick = isObj(m.identity) && Array.isArray(m.identity.nicknames) ? m.identity.nicknames.find((x) => typeof x === 'string' && x.trim()) : ''
  return typeof nick === 'string' ? nick.trim() : ''
}

/** Who the card's profile is about: the card's own character first (on a card with a cast, the profile's identity names the first one: the card's
 *  name is the story's), then each cast member. */
export function profileOwners(c: Character): string[] {
  const p = profileOf(c)
  const cast = p ? castOf(p) : []
  const own = cast.length && p ? personName(p) || c.name : c.name
  return [own, ...cast.map(memberName)].filter((n) => n.trim())
}

/** The pairs the profile's Relationships rows state (the card's own character and each cast member): one direction per row, the card's
 *  relation word as the role, the closeness, feeling and ties a row carries (4.191.0). What the Dashboard reads as a fallback. */
export function profileRows(c: Character): RelationRow[] {
  const p = profileOf(c)
  if (!p) return []
  const cast = castOf(p)
  const owners: { name: string; rows: unknown }[] = [
    { name: profileOwners(c)[0] ?? c.name, rows: p.relationships },
    ...cast.map((m) => ({ name: memberName(m), rows: m.relationships })),
  ]
  const out: RelationRow[] = []
  for (const owner of owners) {
    if (!owner.name || !Array.isArray(owner.rows)) continue
    for (const r of owner.rows.slice(0, 20)) {
      if (!isObj(r)) continue
      const row = cleanRow({ from: owner.name, to: r.name, rung: r.rung, feel: r.feel, ties: r.ties, role: r.relation })
      if (row && !out.some((x) => same(x.from, row.from) && same(x.to, row.to))) out.push(row)
    }
  }
  return out
}

/** The pairs of the card as the Relations tab shows them: the ones the tab states, then the profile's own that it does not state. */
export function effectivePairs(c: Character): { row: RelationRow; source: 'tab' | 'profile' }[] {
  const stated = relationsOf(c).pairs
  const out: { row: RelationRow; source: 'tab' | 'profile' }[] = stated.map((row) => ({ row, source: 'tab' }))
  for (const row of profileRows(c)) if (!stated.some((s) => same(s.from, row.from) && same(s.to, row.to))) out.push({ row, source: 'profile' })
  return out
}

/** Entries of the lorebooks linked to the card whose title is a name the card's own text uses, whole-word: people the story already mentions.
 *  A title shorter than 3 characters never counts. Pure: the caller passes the books. */
export function loreNames(c: Pick<Character, 'description' | 'personality' | 'scenario' | 'firstMessage'>, books: readonly Pick<Lorebook, 'entries'>[], profileText = ''): string[] {
  const hay = `${c.description}\n${c.personality}\n${c.scenario}\n${c.firstMessage}\n${profileText}`.toLowerCase()
  const out: string[] = []
  for (const book of books) {
    for (const e of book.entries) {
      const title = text(e.title, 80)
      if (title.length < 3 || out.some((n) => same(n, title))) continue
      const at = hay.indexOf(title.toLowerCase())
      if (at < 0) continue
      const before = at === 0 ? ' ' : hay[at - 1]!
      const after = hay[at + title.length] ?? ' '
      if (/[\p{L}\p{N}]/u.test(before) || /[\p{L}\p{N}]/u.test(after)) continue
      out.push(title)
    }
  }
  return out
}

/** Everyone on the graph, in order: the profile's characters, the people the profile and the tab name, the ones added by hand, the lorebook's names that the card uses. */
export function cardPeople(c: Character, lore: readonly string[] = []): string[] {
  const rel = relationsOf(c)
  const all = [
    ...profileOwners(c),
    ...effectivePairs(c).flatMap(({ row }) => [row.from, row.to]),
    ...rel.people,
    ...lore,
  ]
  const out: string[] = []
  for (const n of all) if (n.trim() && !out.some((x) => same(x, n))) out.push(n)
  return out
}

/** Rows as Dashboard edges, for the shared Relations components. No `origin` and no `by`: nothing here is "from the card" or "set by you" on a card. */
export function rowsToEdges(rows: readonly RelationRow[]): Edge[] {
  return rows.map((r) => ({
    from: r.from, to: r.to, role: r.role ?? '', warmth: '',
    ...(r.rung !== undefined ? { rung: r.rung } : {}),
    ...(r.feel !== undefined ? { feel: r.feel } : {}),
    ...(r.ties?.length ? { ties: r.ties } : {}),
  }))
}

/** The start a row would really have (the clamp of `pairStartState`), for the editor's hint. */
export function startOf(row: Pick<RelationRow, 'rung' | 'feel'>) {
  return pairStartState(row.rung, row.feel)
}

/** The rows after saving one direction: the new row replaces the old one of that direction; a row with nothing in it is dropped. */
export function upsertRow(rows: readonly RelationRow[], row: RelationRow): RelationRow[] {
  const rest = rows.filter((r) => !(same(r.from, row.from) && same(r.to, row.to)))
  const clean = cleanRow(row)
  const empty = !clean || (clean.rung === undefined && clean.feel === undefined && !clean.ties && !clean.role)
  return empty ? rest : [...rest, clean]
}

/** The rows after removing a person: every row that names them goes. */
export function dropPerson(rows: readonly RelationRow[], name: string): RelationRow[] {
  return rows.filter((r) => !same(r.from, name) && !same(r.to, name))
}

/**
 * The rows after saving one direction of a pair in the tab: the direction gets the closeness, feeling and ties given (the row's role is kept);
 * a two-sided tie is written onto the other direction too (a parent here is a child there; its own one-sided ties stay), as the Dashboard
 * editor does, so the tab shows what a new chat will start with. `stated` are the rows the card stores, `shown` all it shows (the profile's
 * included: their role and ties are read from there, but only what is saved here is written back).
 */
export function saveDirection(
  stated: readonly RelationRow[],
  shown: readonly RelationRow[],
  from: string,
  to: string,
  change: { rung: number | null; feel: number | null; ties: PairTie[] },
): RelationRow[] {
  const cur = shown.find((r) => same(r.from, from) && same(r.to, to))
  const opp = shown.find((r) => same(r.from, to) && same(r.to, from))
  const row: RelationRow = {
    from, to,
    ...(cur?.role ? { role: cur.role } : {}),
    ...(change.rung !== null ? { rung: change.rung } : {}),
    ...(change.feel !== null ? { feel: change.feel } : {}),
    ...(change.ties.length ? { ties: change.ties } : {}),
  }
  let next = upsertRow(stated, row)
  const mirrored = pairMirrorOnto(opp?.ties, change.ties)
  if (opp || mirrored.length) {
    const back: RelationRow = { ...(opp ?? { from: to, to: from }), ties: mirrored.length ? mirrored : undefined }
    if (!back.ties) delete back.ties
    next = upsertRow(next, back)
  }
  return next
}
