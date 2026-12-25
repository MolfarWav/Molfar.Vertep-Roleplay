// The list of unsaved changes in the save bar of the card and persona editors (Molfar.Vertep#715, RPB-26): which rows it
// has, what stood in a field and what stands there now, and how one row is taken back. Pure: no store, no DOM.

import { sameValue } from '@/lib/card-draft'
import { cleanScenarioPlace } from '@/lib/scenario-place'

type Rec = Record<string, unknown>
const isObj = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v)

export interface DraftChange {
  /** What the row is called: a key under `cd.f.` in i18n. */
  id: string
  /** The draft's own keys this row takes back. */
  keys: string[]
  /** Parts of the card's `extensions` this row takes back (the profile lives there). */
  ext?: string[]
  /** Set for the parts of `cardExtras` that have no row of their own. */
  restExtras?: boolean
  /** Text before and after; none when the value has no short text (a list of voices, sprites). */
  parts: { before: string; after: string }[]
  /** A picture before and after. */
  image?: { before: string; after: string }
}

/** Texts the profile writes, in the order the row shows them. */
const PROFILE_TEXT = ['description', 'personality']
/** A field whose variants are kept beside it: one row for both. */
const VARIANTS: Record<string, string> = { descVariants: 'description', personalityVariants: 'personality', scenarioVariants: 'scenario' }
const EXT_ROWS = ['molfar_profile', 'talkativeness']

const extOf = (extras: unknown): Rec => (isObj(extras) && isObj(extras.extensions) ? extras.extensions : {})

/** A short text for a stored value, or null when it has none. */
export function changeText(key: string, v: unknown): string | null {
  if (v == null) return ''
  if (typeof v === 'string') return v
  if (typeof v === 'number') return String(v)
  if (Array.isArray(v)) return v.every((x) => typeof x === 'string') ? v.join(key === 'tags' ? ', ' : '\n') : null
  if (key === 'depthPrompt' && isObj(v)) return `${String(v.text ?? '')} (${String(v.depth ?? '')}, ${String(v.role ?? '')})`
  if (key === 'scenarioPlace') { const p = cleanScenarioPlace(v); return p ? `${p.position}${p.position === 'in-chat' ? ` (${p.depth}, ${p.role})` : ''}` : '' }
  return null
}

/** `mine` with one extension put back to what `base` has. */
function extBack(base: unknown, mine: unknown, names: readonly string[]): Rec {
  const from = extOf(base)
  const ext = { ...extOf(mine) }
  for (const n of names) { if (n in from) ext[n] = from[n]; else delete ext[n] }
  return { ...(isObj(mine) ? mine : {}), extensions: ext }
}

/** The rows for a draft: `changed` holds only the fields that really differ from `base` (effectivePatch).
 *  `text` names a value the plain rules cannot (character names behind ids). */
export function draftChanges(base: object, changed: object, text: (key: string, v: unknown) => string | null = changeText): DraftChange[] {
  const b = base as Rec
  const c = changed as Rec
  const left = new Set(Object.keys(c))
  const rows: DraftChange[] = []
  const pair = (key: string) => {
    const before = text(key, b[key])
    const after = text(key, c[key])
    return before === null || after === null ? [] : [{ before, after }]
  }
  const take = (keys: string[]) => keys.filter((k) => left.delete(k))

  // a profile edit rewrites the texts chats read: one row, taken back together
  const cardProfile = left.has('cardExtras') && !sameValue(extOf(b.cardExtras).molfar_profile, extOf(c.cardExtras).molfar_profile)
  if (cardProfile || left.has('profile')) {
    const texts = take(PROFILE_TEXT)
    rows.push({ id: 'profile', keys: [...take(['profile']), ...texts], ...(cardProfile ? { ext: ['molfar_profile'] } : {}), parts: texts.flatMap(pair) })
  }
  if (left.delete('cardExtras')) {
    const [was, now] = [extOf(b.cardExtras), extOf(c.cardExtras)]
    if (!sameValue(was.talkativeness, now.talkativeness)) {
      rows.push({ id: 'talkativeness', keys: [], ext: ['talkativeness'], parts: [{ before: String(was.talkativeness ?? ''), after: String(now.talkativeness ?? '') }] })
    }
    if (!sameValue(b.cardExtras ?? {}, extBack(b.cardExtras, c.cardExtras, EXT_ROWS)) && !sameValue(extBack(null, b.cardExtras, EXT_ROWS), extBack(null, c.cardExtras, EXT_ROWS))) {
      rows.push({ id: 'cardExtras', keys: [], restExtras: true, parts: [] })
    }
  }
  for (const key of Object.keys(c)) {
    if (!left.has(key)) continue
    const main = VARIANTS[key] ?? key
    const keys = take([main, ...Object.keys(VARIANTS).filter((v) => VARIANTS[v] === main)])
    if (key === 'avatar') rows.push({ id: key, keys, parts: [], image: { before: String(b[key] ?? ''), after: String(c[key] ?? '') } })
    else rows.push({ id: main, keys, parts: keys.includes(main) ? pair(main) : [] })
  }
  return rows
}

/** The draft without one row's changes. */
export function revertChange(base: object, draft: object, row: DraftChange): Rec {
  const out: Rec = { ...(draft as Rec) }
  for (const k of row.keys) delete out[k]
  const was = (base as Rec).cardExtras
  if (row.ext) out.cardExtras = extBack(was, out.cardExtras, row.ext)
  if (row.restExtras) out.cardExtras = extBack(out.cardExtras, was ?? {}, EXT_ROWS)
  if (row.ext || row.restExtras) {
    // the card had no extras at all: an empty shell is not a change
    if (was === undefined && sameValue(out.cardExtras, { extensions: {} })) delete out.cardExtras
  }
  return out
}

export interface Excerpt { pre: string; mid: string; post: string }

const WORD = /[\p{L}\p{N}]/u
const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max).trimEnd()}…` : s)

/** The changed stretch of two texts with a little of what stands around it, on word borders. */
export function excerpts(before: string, after: string, around = 40, longest = 240): { before: Excerpt; after: Excerpt } {
  const most = Math.min(before.length, after.length)
  let start = 0
  while (start < most && before[start] === after[start]) start++
  let end = 0
  while (end < most - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++
  while (start > 0 && WORD.test(before[start - 1] ?? '')) start--
  while (end > 0 && WORD.test(before[before.length - end] ?? '')) end--
  const one = (s: string): Excerpt => {
    const pre = s.slice(0, start)
    const post = s.slice(s.length - end)
    return {
      pre: pre.length > around ? `…${pre.slice(-around).replace(/^\S*\s/, '')}` : pre,
      mid: cut(s.slice(start, s.length - end), longest),
      post: post.length > around ? `${post.slice(0, around).replace(/\s\S*$/, '')}…` : post,
    }
  }
  return { before: one(before), after: one(after) }
}
