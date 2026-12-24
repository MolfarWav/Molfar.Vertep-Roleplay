// The Filter button of the Chats page: order, character, persona and the first folder in one popup, so the page itself
// keeps a single row of controls. The number on the button counts what narrows the shelf right now.

import { FolderPlus, Funnel } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ToggleChip } from '@/components/ui/toggle-chip'
import { ChatFilters } from '@/components/chat/chat-filters'
import { useT } from '@/hooks/use-t'
import { ALL, NO_FILTER, isFiltering, type ChatFilter } from '@/lib/chat-filters'
import type { ChatSort } from '@/lib/chat-list'

const SORTS: { value: ChatSort; label: 'chats.sortRecent' | 'chats.sortMessages' | 'chats.sortName' }[] = [
  { value: 'recent', label: 'chats.sortRecent' },
  { value: 'messages', label: 'chats.sortMessages' },
  { value: 'name', label: 'chats.sortName' },
]

export function ChatsFilter({ sort, onSort, filter, onFilter, onNewFolder }: {
  sort: ChatSort
  onSort: (s: ChatSort) => void
  filter: ChatFilter
  onFilter: (f: ChatFilter) => void
  onNewFolder: () => void
}) {
  const t = useT()
  const active = Number(filter.characterId !== ALL) + Number(filter.personaId !== ALL)
  return (
    <Popover>
      <PopoverTrigger render={
        <Button variant={active ? 'tonal' : 'outline'} className="h-10 gap-1.5" data-testid="chats-filter">
          <Funnel aria-hidden="true" weight={active ? 'fill' : 'regular'} />{t('chats.filter')}
          {active > 0 && <span className="tabular-nums">{active}</span>}
        </Button>
      } />
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-1.5rem)] gap-4 p-4" data-testid="chats-filter-popup">
        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-muted-foreground">{t('chats.sort')}</h3>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('chats.sort')}>
            {SORTS.map((s) => <ToggleChip key={s.value} pressed={sort === s.value} onPressedChange={() => onSort(s.value)}>{t(s.label)}</ToggleChip>)}
          </div>
        </section>
        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-muted-foreground">{t('home.filterBy')}</h3>
          <div className="flex flex-wrap gap-1.5"><ChatFilters value={filter} onChange={onFilter} /></div>
        </section>
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Button variant="outline" className="max-sm:h-10" onClick={onNewFolder}><FolderPlus aria-hidden="true" />{t('chats.folderTitle')}</Button>
          {isFiltering(filter) && <Button variant="ghost" className="max-sm:h-10" onClick={() => onFilter(NO_FILTER)}>{t('chats.filterClear')}</Button>}
        </div>
      </PopoverContent>
    </Popover>
  )
}
