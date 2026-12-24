import { useCallback, useMemo } from 'react'
import { useRecordDraft, type DraftKind } from '@/components/character/use-record-draft'
import { bookChanges, bookOf, flatBook, flatPatch, type FlatBook } from '@/lib/book-draft'
import { effectivePatch } from '@/lib/card-draft'
import { t, type MsgKey } from '@/lib/i18n'
import { movesFromBooks } from '@/lib/leave-guard'
import { useApp } from '@/lib/store'
import type { Lorebook } from '@/lib/types'

const OWN = ['name', 'globalActive', 'settings', 'folders', 'vectorized', 'formatTemplate']

const BOOK: DraftKind<FlatBook> = {
  stored: (id) => { const b = useApp.getState().lorebooks.find((x) => x.id === id); return b && !b.stub ? flatBook(b) : undefined },
  refresh: (id) => useApp.getState().loadBook(id),
  write: async (id, patch) => {
    const app = useApp.getState()
    const now = await app.loadBook(id)
    if (!now || now.stub) return false
    const base = flatBook(now)
    return app.saveLorebook(id, bookOf({ ...base, ...patch } as FlatBook, base))
  },
  panels: (base, patch) => new Set(Object.keys(effectivePatch(base, patch)).map((k) => (k.startsWith('entry:') || k.startsWith('folder') ? 'entries' : k === 'name' || k === 'globalActive' ? 'head' : 'rules'))),
  window: 'book',
  moves: movesFromBooks,
  changes: (base, patch) => bookChanges(base, patch).map((r) => ({
    ...r,
    label: r.entry
      ? r.entry.state === 'changed' ? r.entry.title : t(r.entry.state === 'new' ? 'lore.change.new' : 'lore.change.gone', undefined, { title: r.entry.title })
      : t((OWN.includes(r.id) ? `lore.change.${r.id}` : 'lore.change.settings') as MsgKey),
  })),
}

/** The lorebook page's working copy: the same draft, bar and questions as the card editor (Molfar.Vertep#715, RPB-26). */
export function useBookDraft(stored: Lorebook) {
  const record = flatBook(stored)
  const draft = useRecordDraft(record, BOOK)
  const { c, up } = draft
  const book = useMemo(() => bookOf(c, record), [c, record])
  const update = useCallback((patch: Partial<Lorebook>) => up(flatPatch(book, patch)), [up, book])
  const changed = useMemo(() => new Set(draft.rows.map((r) => r.id)), [draft.rows])
  return { ...draft, book, update, changed }
}
export type BookDraft = ReturnType<typeof useBookDraft>
