// Persona records from a file or a backup (#629): added to the store one by one, each with its own lorebook adopted.
// Shared by the persona gallery's Import and the New persona popup, which is mounted app-wide.

import { toast } from 'sonner'
import { t as tNow } from '@/lib/i18n'
import { bookUsage } from '@/lib/lore-usage'
import { adoptInlineBook, storeInlineBook } from '@/lib/persona-book'
import { cleanTags } from '@/lib/persona-list'
import { useApp } from '@/lib/store'
import { uid } from '@/lib/tokens'

/** Each record with a name becomes a persona, its tags kept clean. Returns how many were added and the last one's id. */
export async function addPersonaRecords(records: Record<string, unknown>[]): Promise<{ added: number; lastId: string | null }> {
  let added = 0
  let lastId: string | null = null
  for (const rec of records) {
    if (typeof rec.name !== 'string') continue
    // a persona's own book rides inside its file: it becomes a book of the library again, under a new id, and is linked
    // restoring a backup over the same persona (same id) refills that persona's own book instead of making a second one, unless
    // someone else carries the book (a card or another persona): then the file's book becomes a new one
    const { personas: now, lorebooks: library, characters } = useApp.getState()
    const before = now.find((x) => x.id === rec.id)
    const wasOwn = library.find((b) => b.id === before?.ownLorebookId)
    const shared = !!wasOwn && (bookUsage(characters, wasOwn.id).users.length > 0 || now.some((x) => x.id !== rec.id && x.lorebookIds.includes(wasOwn.id)))
    const reuse = wasOwn && !shared && rec.lorebook ? wasOwn : null
    const adopted = adoptInlineBook(rec, reuse?.id ?? uid('book'), library.filter((b) => b.id !== reuse?.id).map((b) => b.name))
    let item = adopted.record
    if (adopted.book) {
      try {
        await storeInlineBook(String(item.ownLorebookId), adopted.book)
      } catch (e) {
        toast.error(`${String(item.name)}: ${(e as Error).message ?? 'the book could not be saved'}`)
        const { ownLorebookId: _own, ...rest } = item
        item = { ...rest, lorebookIds: Array.isArray(rest.lorebookIds) ? rest.lorebookIds.filter((x) => x !== item.ownLorebookId) : [] }
      }
    }
    const have = new Set(useApp.getState().lorebooks.map((b) => b.id))
    const tags = cleanTags(item.tags)
    lastId = useApp.getState().addPersona({ ...item, tags: tags?.length ? tags : undefined } as never)
    added++
    // a persona that names books the library does not have yet (it came before the book files): say so, not silently
    const missing = Array.isArray(item.lorebookIds) ? item.lorebookIds.filter((id): id is string => typeof id === 'string' && !have.has(id) && id !== item.ownLorebookId) : []
    if (missing.length) toast.warning(tNow('personas.import.missingBooks', undefined, { n: missing.length, name: String(item.name), ids: missing.join(', ') }))
  }
  return { added, lastId }
}
