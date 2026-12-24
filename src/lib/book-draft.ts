// A lorebook as a flat record, so the editor's draft (use-record-draft.ts) holds every entry as a field of its own: one
// row per changed entry in the save bar, and a change Molfar made to another entry meanwhile is no conflict. Pure.

import { sameValue } from '@/lib/card-draft'
import type { DraftChange } from '@/lib/draft-changes'
import type { Lorebook, LoreEntry } from '@/lib/types'

const PRE = 'entry:'
export const entryKey = (id: string) => `${PRE}${id}`
export type FlatBook = Omit<Lorebook, 'entries'> & { [entry: `entry:${string}`]: LoreEntry | undefined }
const isEntryKey = (k: string) => k.startsWith(PRE)

const seen = new WeakMap<Lorebook, FlatBook>()
/** The same book gives the same record, so the editor does not see a change where there is none. */
export function flatBook(book: Lorebook): FlatBook {
  const had = seen.get(book)
  if (had) return had
  const { entries, ...rest } = book
  const flat = { ...rest, ...Object.fromEntries(entries.map((e) => [entryKey(e.id), e])) } as FlatBook
  seen.set(book, flat)
  return flat
}

/** The book of a record: `base`'s entries in their order, without the removed ones; new ones first, the newest on top. */
export function bookOf(flat: FlatBook, base: FlatBook): Lorebook {
  const rest: Record<string, unknown> = {}
  const old: LoreEntry[] = []
  const added: LoreEntry[] = []
  for (const [k, v] of Object.entries(flat)) {
    if (!isEntryKey(k)) rest[k] = v
    else if (v) (k in base ? old : added).push(v as LoreEntry)
  }
  return { ...rest, entries: [...added.reverse(), ...old] } as unknown as Lorebook
}

/** A change to the book as the editor shows it, as a change to the record: only the entries that are not the same object. */
export function flatPatch(shown: Lorebook, patch: Partial<Lorebook>): Partial<FlatBook> {
  const { entries, ...out } = patch
  if (!entries) return out as Partial<FlatBook>
  const flat = out as Record<string, unknown>
  const left = new Map(shown.entries.map((e) => [e.id, e]))
  // new ones are kept newest last, whatever their order in the list
  const added: LoreEntry[] = []
  for (const e of entries) {
    if (!left.has(e.id)) added.push(e)
    else if (left.get(e.id) !== e) flat[entryKey(e.id)] = e
    left.delete(e.id)
  }
  for (const e of added.reverse()) flat[entryKey(e.id)] = e
  for (const id of left.keys()) flat[entryKey(id)] = undefined
  return flat as Partial<FlatBook>
}

const TEXTS = ['title', 'content'] as const

export type BookChange = DraftChange & { entry?: { title: string; state: 'new' | 'gone' | 'changed' } }

/** The save bar's rows: the book's own fields, then one row per entry. */
export function bookChanges(base: object, changed: object): BookChange[] {
  const b = base as Record<string, unknown>
  const rows: BookChange[] = []
  const folders: string[] = Object.keys(changed).filter((k) => k === 'folders' || k === 'folderTones')
  if (folders.length) rows.push({ id: 'folders', keys: folders, parts: [] })
  for (const [k, now] of Object.entries(changed)) {
    if (folders.includes(k)) continue
    const was = b[k]
    if (!isEntryKey(k)) {
      rows.push({ id: k, keys: [k], parts: typeof (now ?? was) === 'string' ? [{ before: String(was ?? ''), after: String(now ?? '') }] : [] })
      continue
    }
    const [x, y] = [was as LoreEntry | undefined, now as LoreEntry | undefined]
    const parts = TEXTS.filter((f) => (x && y ? x[f] !== y[f] : f === 'content')).map((f) => ({ before: x?.[f] ?? '', after: y?.[f] ?? '' }))
    if (x && y && !sameValue(x.keys, y.keys)) parts.push({ before: x.keys.join(', '), after: y.keys.join(', ') })
    rows.push({ id: k, keys: [k], parts: parts.filter((p) => p.before || p.after), entry: { title: (y ?? x)?.title ?? '', state: !x ? 'new' : !y ? 'gone' : 'changed' } })
  }
  return rows
}
