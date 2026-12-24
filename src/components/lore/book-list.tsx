import { useMemo, useRef, useState } from 'react'
import { BookOpenText, CaretRight, DotsThreeVertical, DownloadSimple, Funnel, Globe, MagnifyingGlass, Plus, Pulse, Sparkle, UploadSimple } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Pager, clampPage } from '@/components/ui/pager'
import { ScrollArea } from '@/components/ui/scroll-area'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ActionTile } from '@/components/ui/action-tile'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ActiveFilters } from '@/components/views/characters-filter'
import { KIND_ICON } from '@/components/lore/lore-kind'
import { entriesKey } from '@/components/lore/lore-labels'
import { useT } from '@/hooks/use-t'
import { bookEntryCount } from '@/lib/engine'
import { BOOK_FILTERS, bookFilterCounts, matchesBookFilter, type BookFilter } from '@/lib/lore-filters'
import { bookKind, bookUsageLabel } from '@/lib/lore-usage'
import { canAskMolfar } from '@/lib/shell-bridge'
import { cn } from '@/lib/utils'
import type { MsgKey } from '@/lib/i18n'
import type { Character, Lorebook } from '@/lib/types'

const filterIcon = (f: BookFilter) => (f === 'all' ? { icon: BookOpenText, cls: 'text-muted-foreground' } : KIND_ICON[f])

/**
 * The left list of books (340 px on desktop, the whole screen on a phone): one row with the search, the filter, "+" (an empty
 * book, one made with Molfar, an import) and the rare tools, then the books. The filled button of the screen is Add entry.
 */
export function BookList({ books, characters, selectedId, query, onQuery, filter, onFilter, page, onPage, pageSize, onSelect, onNew, onImport, onExportOne, onExportAll, exporting, onMolfar, onActiveChats }: {
  books: Lorebook[]
  characters: Character[]
  selectedId: string | null
  query: string
  onQuery: (q: string) => void
  filter: BookFilter
  onFilter: (f: BookFilter) => void
  page: number
  onPage: (p: number) => void
  pageSize: number
  onSelect: (id: string) => void
  onNew: () => void
  onImport: (files: FileList | null) => void | Promise<void>
  /** the open book as a JSON file; null when no book is open */
  onExportOne: (() => void) | null
  /** every book in one zip */
  onExportAll: () => void
  exporting: boolean
  onMolfar: () => void
  onActiveChats: () => void
}) {
  const t = useT()
  const [addOpen, setAddOpen] = useState(false)
  const importInput = useRef<HTMLInputElement>(null)
  const counts = useMemo(() => bookFilterCounts(books, characters), [books, characters])
  const q = query.trim().toLowerCase()
  const shown = books.filter((b) => (!q || b.name.toLowerCase().includes(q)) && matchesBookFilter(b, bookKind(characters, b.id), filter))
  const safePage = clampPage(page, shown.length, pageSize)
  const paged = shown.slice(safePage * pageSize, (safePage + 1) * pageSize)

  return (
    <aside data-guide="lore.list" className="flex h-full min-h-0 flex-col">
      <h2 className="sr-only">{t('nav.lorebooks')}</h2>
      <div className="flex flex-col gap-2 border-b border-border p-3">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <MagnifyingGlass className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input value={query} onChange={(e) => onQuery(e.target.value)} placeholder={t('lore.books.search')} className="h-10 pl-9 text-sm" aria-label={t('lore.books.search')} />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger render={
              <Button variant={filter === 'all' ? 'outline' : 'tonal'} size="icon" className="size-10 shrink-0" aria-label={t('lore.bookFilter.label')} title={t('lore.bookFilter.label')} data-testid="book-filter">
                <Funnel className="size-4" weight={filter === 'all' ? 'regular' : 'fill'} aria-hidden="true" />
              </Button>
            } />
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuRadioGroup value={filter} onValueChange={(v) => onFilter(v as BookFilter)}>
                {BOOK_FILTERS.map((f) => {
                  const kind = filterIcon(f)
                  return (
                    <DropdownMenuRadioItem key={f} value={f} closeOnClick className="max-md:min-h-10">
                      <kind.icon className={cn('size-4 shrink-0', kind.cls)} weight="fill" aria-hidden="true" />
                      {t(`lore.bookFilter.${f}` as MsgKey)}
                      <span className="ml-auto pr-4 text-muted-foreground tabular-nums">{counts[f]}</span>
                    </DropdownMenuRadioItem>
                  )
                })}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Popover open={addOpen} onOpenChange={setAddOpen}>
            <PopoverTrigger render={
              <Button data-guide="lore.new" variant="tonal" size="icon" className="size-10 shrink-0" aria-label={t('lore.newBook')} title={t('lore.newBook')}>
                <Plus className="size-5" weight="bold" aria-hidden="true" />
              </Button>
            } />
            <PopoverContent align="end" className="w-80 max-w-[calc(100vw-1rem)] gap-1 p-2" data-testid="new-book-popup">
              <ActionTile icon={BookOpenText} tone="amber" label={t('lore.new.blank')} hint={t('lore.new.blankHint')} onClick={() => { setAddOpen(false); onNew() }} />
              {canAskMolfar() && <ActionTile icon={Sparkle} tone="violet" label={t('lore.molfar')} hint={t('lore.new.molfarHint')} onClick={() => { setAddOpen(false); onMolfar() }} />}
              <ActionTile icon={DownloadSimple} tone="sky" label={t('lore.import')} hint={t('lore.new.importHint')} onClick={() => { setAddOpen(false); importInput.current?.click() }} />
            </PopoverContent>
          </Popover>
          <DropdownMenu>
            <DropdownMenuTrigger render={
              <Button variant="ghost" size="icon" className="-mr-1 h-10 w-8 shrink-0" aria-label={t('lore.header.more')} title={t('lore.header.more')} data-testid="lore-export">
                <DotsThreeVertical className="size-5" weight="bold" aria-hidden="true" />
              </Button>
            } />
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuItem disabled={!onExportOne || exporting} onClick={() => onExportOne?.()}>
                <UploadSimple className="size-4" aria-hidden="true" />
                <span className="flex flex-col">
                  {t('lore.exportOpen')}
                  {!onExportOne && <span className="text-xs text-muted-foreground">{t('lore.export.pick')}</span>}
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem disabled={exporting || books.length === 0} onClick={onExportAll}>
                <UploadSimple className="size-4" aria-hidden="true" />{t('lore.exportAll', { n: books.length })}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onActiveChats}>
                <Pulse className="mt-0.5 size-4 self-start" aria-hidden="true" />
                <span className="flex flex-col">
                  {t('lore.active.menu')}
                  <span className="text-xs text-muted-foreground">{t('lore.active.info')}</span>
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {filter !== 'all' && <div className="flex"><ActiveFilters items={[{ key: filter, label: t(`lore.bookFilter.${filter}` as MsgKey), onRemove: () => onFilter('all') }]} /></div>}
      </div>
      <input ref={importInput} type="file" accept="application/json" multiple className="hidden" onChange={(e) => { void onImport(e.target.files); e.target.value = '' }} />
      <ScrollArea className="min-h-0 flex-1">
        <ul className="flex flex-col p-1.5">
          {paged.map((b) => {
            const use = bookUsageLabel(characters, b.id)
            const kind = KIND_ICON[bookKind(characters, b.id)]
            const entries = bookEntryCount(b)
            return (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => onSelect(b.id)}
                  aria-current={b.id === selectedId ? 'true' : undefined}
                  className={cn('relative flex min-h-12 w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left max-md:pr-8', b.id === selectedId ? 'bg-cta/15' : 'hover:bg-accent/50')}
                >
                  <kind.icon className={cn('mt-0.5 size-5 shrink-0', kind.cls)} weight="fill" aria-hidden="true" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex min-w-0 items-start gap-1.5 text-body font-medium">
                      <span className="line-clamp-2 min-w-0 flex-1 break-words">{b.name}</span>
                      {b.globalActive && (
                        <span role="img" aria-label={t('lore.global.tip')} title={t('lore.global.tip')} className="mt-0.5 shrink-0">
                          <Globe className={cn('size-3.5', KIND_ICON.global.cls)} aria-hidden="true" />
                        </span>
                      )}
                    </span>
                    <span className="flex min-w-0 flex-wrap gap-x-1.5 text-caption text-muted-foreground">
                      <span className="shrink-0">{t(entriesKey(entries), { n: entries })}</span>
                      <span aria-hidden="true">·</span>
                      <span className={cn('min-w-0', use.muted && 'opacity-70')}>{t(use.key, use.vars)}</span>
                    </span>
                  </span>
                  <CaretRight className="absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground md:hidden" aria-hidden="true" />
                </button>
              </li>
            )
          })}
          {shown.length === 0 && <li className="px-2 py-3 text-caption text-muted-foreground">{t('lore.books.noMatch')}</li>}
        </ul>
        <Pager total={shown.length} page={safePage} pageSize={pageSize} onPage={onPage} />
      </ScrollArea>
    </aside>
  )
}
