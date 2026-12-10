// A card's own starting relations (#615): `extensions.molfar_relations`, the Relations tab of the card editor.
//
// Static on purpose: it says how the card's people stand to each other when a NEW chat begins. A chat's Dashboard seeds it into its own
// pairs (`seedCardPairs` in plugins/relations) and runs on its own from then on; nothing writes back here, and a card edited later
// changes new chats only. One row per direction (like a Dashboard edge): `{ from, to, rung?, feel?, ties?, role? }`.
// Pure module: no React, no store. Contract: docs/DATA-FORMATS.md, "Card relations".

import type { Edge } from '@/lib/dashboard'
import type { Character, LoreEntry, Lorebook } from '@/lib/types'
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
  /** people the owner removed from the graph: they are not shown, their rows are dropped, the Dashboard starts no pair with them */
  hidden?: string[]
  pairs?: RelationRow[]
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
/** A name as a set of words: case, punctuation and word order are ignored, so "Yu Ji-eun" and "Ji-eun Yu" are one person. */
export function personKey(name: string): string {
  const words = name.normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).sort()
  return words.length ? words.join(' ') : name.trim().toLowerCase()
}
const same = (a: string, b: string) => personKey(a) === personKey(b)
export const samePerson = same
/** A name that stands for the player (the card's own `{{user}}`): never a person of the card, the Soul tab is about them. */
export const isUserName = (name: string) => /^(\{\{\s*user\s*\}\}|<\s*user\s*>|user|you)$/i.test(name.trim())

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
export function relationsOf(c: Pick<Character, 'cardExtras'>): Required<Pick<CardRelations, 'people' | 'hidden' | 'pairs'>> {
  const ext = c.cardExtras?.extensions
  const raw = isObj(ext) && isObj(ext.molfar_relations) ? ext.molfar_relations : {}
  return { people: cleanPeople(raw.people), hidden: cleanPeople(raw.hidden), pairs: cleanRows(raw.pairs) }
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
  const hidden = cleanPeople(rel?.hidden)
  const pairs = cleanRows(rel?.pairs)
  if (rel && (people.length || hidden.length || pairs.length)) ext.molfar_relations = { v: RELATIONS_VERSION, ...(people.length ? { people } : {}), ...(hidden.length ? { hidden } : {}), pairs }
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

/** `{{char}}` is the card's own character; `{{user}}` and friends are nobody on the graph. */
function fixName(c: Pick<Character, 'name'>, raw: string): string {
  const n = text(raw, 80)
  if (/^(\{\{\s*char\s*\}\}|<\s*char\s*>)$/i.test(n)) return c.name.trim()
  return isUserName(n) ? '' : n
}

/** How the tab names a person: the spelling met first (the profile's characters, then the tab's rows, the Profile's rows, the people added by hand) stands for every
 *  spelling of the same words; the player and the people the owner removed are null. */
export function nameResolver(c: Character): (name: string) => string | null {
  const rel = relationsOf(c)
  const hidden = new Set(rel.hidden.map(personKey))
  const first = new Map<string, string>()
  const seen = [...profileOwners(c), ...rel.pairs.flatMap((r) => [r.from, r.to]), ...profileRows(c).flatMap((r) => [r.from, r.to]), ...rel.people]
  for (const n of seen) {
    const f = fixName(c, n)
    if (f && !first.has(personKey(f))) first.set(personKey(f), f)
  }
  return (name) => {
    const f = fixName(c, name)
    if (!f) return null
    const k = personKey(f)
    return hidden.has(k) ? null : (first.get(k) ?? f)
  }
}

/** The pairs of the card as the Relations tab shows them: the ones the tab states, then the profile's own that it does not state. Names are the tab's (`nameResolver`);
 *  a row that names the player or a removed person is left out. */
export function effectivePairs(c: Character): { row: RelationRow; source: 'tab' | 'profile' }[] {
  const canon = nameResolver(c)
  const out: { row: RelationRow; source: 'tab' | 'profile' }[] = []
  const add = (row: RelationRow, source: 'tab' | 'profile') => {
    const from = canon(row.from)
    const to = canon(row.to)
    if (!from || !to || same(from, to) || out.some((o) => same(o.row.from, from) && same(o.row.to, to))) return
    out.push({ row: { ...row, from, to }, source })
  }
  for (const row of relationsOf(c).pairs) add(row, 'tab')
  for (const row of profileRows(c)) add(row, 'profile')
  return out
}

/** The rows the tab itself states, under the tab's names: what a save starts from. */
export const statedRows = (c: Character): RelationRow[] => effectivePairs(c).filter((p) => p.source === 'tab').map((p) => p.row)

/** The person's name in an entry's title: "[tag] Name (their rival)" is Name. */
export const loreName = (title: string): string => text(title.replace(/\([^)]*\)|\[[^\]]*\]/g, ' '), 80)

const PLACE_FOLDER = /place|location|countr|локац|місц|мест/i
const PERSON_AGE = /\b(?:age|aged)\b\s*:?\s*\d{2,4}\b|\b\d{2}[- ]years?[- ]old\b/i
const PERSON_FIELD = /^\W*(?:age|gender|sex|appearance|personality|occupation|вік|возраст|зовнішність|внешность)\W*:/imu

/** Whether a lorebook entry reads as a person: it states an age or has a person's fields, and does not sit in a folder of places.
 *  Entries have no kind of their own, and a wrong place on the graph is worse than a missing person (who is one pick from the list away),
 *  so anything unsure is not a person. */
export function readsAsPerson(e: Pick<LoreEntry, 'title' | 'content' | 'folder'>): boolean {
  if (PLACE_FOLDER.test(e.folder ?? '')) return false
  const head = (e.content ?? '').slice(0, 700)
  if (PERSON_AGE.test(head) || PERSON_FIELD.test(head)) return true
  // "Name Surname: 26, ...": the entry opens with its own name and an age
  const title = loreName(e.title ?? '')
  const words = title.match(/\p{L}{3,}/gu)
  if (!words || /\d/.test(title)) return false
  return new RegExp(`^\\W{0,6}[^\\n:]{0,40}(?:${words.join('|')})[^\\n:]{0,60}[:,(\\u2014-]\\s*\\(?\\s*\\d{2,4}\\s*[,;.)]`, 'iu').test(head)
}

/** Entries of the lorebooks linked to the card that read as a person and whose title is a name the card's own text uses, whole-word: people
 *  the story already mentions. A title shorter than 3 characters never counts. Pure: the caller passes the books. */
export function loreNames(c: Pick<Character, 'description' | 'personality' | 'scenario' | 'firstMessage'>, books: readonly Pick<Lorebook, 'entries'>[], profileText = ''): string[] {
  const hay = `${c.description}\n${c.personality}\n${c.scenario}\n${c.firstMessage}\n${profileText}`.toLowerCase()
  const out: string[] = []
  for (const book of books) {
    for (const e of book.entries) {
      const title = loreName(e.title)
      if (title.length < 3 || !readsAsPerson(e) || out.some((n) => same(n, title))) continue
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

const wordsOf = (name: string) => personKey(name).split(' ')
/** One name inside the other ("Mira" and "Mira Koval"): taken for one person. */
const partOf = (a: string, b: string) => {
  const [s, l] = [wordsOf(a), wordsOf(b)].sort((x, y) => x.length - y.length)
  return s!.every((w) => l!.includes(w))
}

/** The people of the card's lorebooks who are not on the graph: Suggest reads them too, so a rival the card never names can be proposed.
 *  Those whose entry names someone on the graph come first (the request takes a limited number). Disabled and secret entries give nobody,
 *  a removed person stays removed. Pure. */
export function lorePeople(c: Character, books: readonly Pick<Lorebook, 'entries'>[], onGraph: readonly string[]): string[] {
  const canon = nameResolver(c)
  const known = [...new Set(onGraph.flatMap(wordsOf))].filter((w) => w.length >= 3)
  const mention = known.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${known.join('|')})(?![\\p{L}\\p{N}])`, 'iu') : null
  const found: { name: string; near: boolean }[] = []
  for (const book of books) {
    for (const e of book.entries) {
      if (e.enabled === false || e.secret || !readsAsPerson(e)) continue
      const name = canon(loreName(e.title))
      if (!name || name.length < 3 || onGraph.some((p) => partOf(p, name)) || found.some((f) => same(f.name, name))) continue
      found.push({ name, near: !!mention?.test(`${e.title}\n${e.content}`) })
    }
  }
  return found.sort((a, b) => Number(b.near) - Number(a.near)).map((f) => f.name)
}

/** Everyone on the graph, in order: the profile's characters, the people the profile and the tab name, the ones added by hand, the lorebook's names that the card uses. */
export function cardPeople(c: Character, lore: readonly string[] = []): string[] {
  const canon = nameResolver(c)
  const all = [
    ...profileOwners(c),
    ...effectivePairs(c).flatMap(({ row }) => [row.from, row.to]),
    ...relationsOf(c).people,
    ...lore,
  ]
  const out: string[] = []
  for (const n of all) {
    const f = canon(n)
    if (f && !out.some((x) => same(x, f))) out.push(f)
  }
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
  change: { rung: number | null; feel: number | null; ties: PairTie[]; role?: string },
): RelationRow[] {
  const cur = shown.find((r) => same(r.from, from) && same(r.to, to))
  const opp = shown.find((r) => same(r.from, to) && same(r.to, from))
  const row: RelationRow = {
    from, to,
    ...(cur?.role || change.role ? { role: cur?.role || change.role } : {}),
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

// ---- Suggest (#615, step 2): a model proposes pairs from the card's text and its lorebook; the owner picks which to keep ----

/** One proposed direction, as plugins/profile files it (`POST /profile/relations`). `why` is the phrase of the text it rests on; `clamp` says the closeness or
 *  feeling was moved to what a new chat would really start with ('cold': held under acquaintance, 'floor': feeling lifted to the rung's floor). */
export interface ProposedRow extends RelationRow {
  why?: string
  clamp?: 'cold' | 'floor'
}

/** The proposal the plugin filed: `GET /profile/relations-draft`. */
export interface RelationsDraft {
  v: number
  at: number
  kind: 'relations'
  model?: string
  note?: string
  pairs: ProposedRow[]
}

/** The most people of a Suggest request (the plugin reads no more). */
export const SUGGEST_PEOPLE_MAX = 40
/** The most lorebook entries (and characters of each) a Suggest request carries; the plugin cuts further to the model's window. */
export const SUGGEST_LORE_ENTRIES = 40
export const SUGGEST_LORE_CHARS = 700

/** Lorebook entries to send with a Suggest request: the ones about the people (a title that is a person's name, first), then the ones whose text names one.
 *  Disabled entries and secret ones are left out: a secret is hidden from the cast on purpose, and a starting pair would give it away. Pure. */
export function loreForPeople(books: readonly Pick<Lorebook, 'entries'>[], people: readonly string[]): { title: string; content: string }[] {
  const names = people.map((p) => p.trim().toLowerCase()).filter((p) => p.length >= 3)
  const scored: { title: string; content: string; rank: number }[] = []
  for (const book of books) {
    for (const e of book.entries) {
      const title = text(e.title, 80)
      const content = text(e.content, SUGGEST_LORE_CHARS)
      if (!title || !content || e.enabled === false || e.secret) continue
      if (scored.some((s) => same(s.title, title))) continue
      // the entries of the people first, in the list's order (the graph's before the lorebook's own), then the ones that name somebody
      const at = people.findIndex((p) => same(p, loreName(e.title)))
      const rank = at >= 0 ? at : names.some((n) => `${title} ${content}`.toLowerCase().includes(n)) ? people.length : -1
      if (rank >= 0) scored.push({ title, content, rank })
    }
  }
  return scored.sort((a, b) => a.rank - b.rank).slice(0, SUGGEST_LORE_ENTRIES).map(({ title, content }) => ({ title, content }))
}

/** The directions the tab states itself: a proposal never touches these (the Profile's own rows may be replaced, the owner is told). */
export function statedDirections(c: Character): { from: string; to: string }[] {
  return statedRows(c).map((r) => ({ from: r.from, to: r.to }))
}

/** The tab's rows after the owner keeps `picked` proposals: each is saved like a hand edit (the role the card already has is kept, a two-sided tie is mirrored). */
export function applyProposal(c: Character, picked: readonly ProposedRow[]): RelationRow[] {
  const profile = effectivePairs(c).filter((p) => p.source === 'profile').map((p) => p.row)
  let stated = statedRows(c)
  const canon = nameResolver(c)
  for (const q of picked) {
    // a name the model spelled another way is written under the tab's own
    const from = canon(q.from)
    const to = canon(q.to)
    if (!from || !to || same(from, to)) continue
    const p = { ...q, from, to }
    const shown = [...stated, ...profile.filter((r) => !stated.some((s) => same(s.from, r.from) && same(s.to, r.to)))]
    stated = saveDirection(stated, shown, p.from, p.to, { rung: p.rung ?? null, feel: p.feel ?? null, ties: p.ties ?? [], ...(p.role ? { role: p.role } : {}) })
  }
  return stated
}
