import { Brain, ChatCenteredText, Globe, Lightning, LinkBreak, WarningCircle, UserCircle, UsersThree, type Icon as PhosphorIcon } from '@phosphor-icons/react'
import { needsKeys } from '@/lib/lore-filters'
import type { BookKind } from '@/lib/lore-usage'
import type { EntryStatus, LoreEntry } from '@/lib/types'

/** Icon and colour per way a book is tied to cards; the words stay next to them (colour is never alone). */
export const KIND_ICON: Record<BookKind | 'global', { icon: PhosphorIcon; cls: string }> = {
  own: { icon: UserCircle, cls: 'text-amber-600 dark:text-amber-300' },
  shared: { icon: UsersThree, cls: 'text-sky-600 dark:text-sky-300' },
  unlinked: { icon: LinkBreak, cls: 'text-muted-foreground' },
  global: { icon: Globe, cls: 'text-emerald-600 dark:text-emerald-300' },
}

/** What makes an entry fire: a lightning (always on), a message (when mentioned), a brain (by meaning), or the red mark of an
 *  entry that cannot fire. The same icon stands on the row and on its filter chip. */
export const ENTRY_ICON: Record<EntryStatus | 'nokeys', { icon: PhosphorIcon; cls: string }> = {
  constant: { icon: Lightning, cls: 'text-amber-600 dark:text-amber-300' },
  normal: { icon: ChatCenteredText, cls: 'text-sky-600 dark:text-sky-300' },
  vectorized: { icon: Brain, cls: 'text-violet-600 dark:text-violet-300' },
  nokeys: { icon: WarningCircle, cls: 'text-red-600 dark:text-red-300' },
}
export const entryIcon = (e: Pick<LoreEntry, 'status' | 'keys'>) => ENTRY_ICON[needsKeys(e) ? 'nokeys' : e.status]
