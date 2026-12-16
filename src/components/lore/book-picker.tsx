// "Add a book": the whole library with the same chips and icons as the Lorebooks page. The box on the side attaches
// or detaches a book; pressing the row shows what is inside it in a second popup.
import { useEffect, useState } from 'react'
import { BookOpenText, CaretRight, MagnifyingGlass } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { FilterChip } from '@/components/lore/filter-chip'
import { KIND_ICON } from '@/components/lore/lore-kind'
import { entriesKey } from '@/components/lore/lore-labels'
import { bookEntryCount } from '@/lib/engine'
import { BOOK_FILTERS, bookFilterCounts, matchesBookFilter, type BookFilter } from '@/lib/lore-filters'
import { bookKind, bookUsageLabel } from '@/lib/lore-usage'
import { useApp } from '@/lib/store'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import type { Lorebook } from '@/lib/types'
import { cn } from '@/lib/utils'

export function BookPicker({ open, onOpenChange, title, books, checked, onCheck }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** what can be chosen */
  books: Lorebook[]
  checked: ReadonlySet<string>
  onCheck: (book: Lorebook, on: boolean) => void
}) {
  const t = useT()
  const characters = useApp((s) => s.characters)
  const focusLorebook = useApp((s) => s.focusLorebook)
  const loadBook = useApp((s) => s.loadBook)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<BookFilter>('all')
  const [peek, setPeek] = useState<string | null>(null)
  const [full, setFull] = useState<Lorebook | null>(null)
  useEffect(() => { if (open) { setQuery(''); setFilter('all') } }, [open])
  useEffect(() => {
    setFull(null)
    if (!peek) return
    let stale = false
    void loadBook(peek).then((b) => { if (!stale) setFull(b) })
    return () => { stale = true }
  }, [peek, loadBook])

  const counts = bookFilterCounts(books, characters)
  const q = query.trim().toLowerCase()
  const shown = books.filter((b) => (!q || b.name.toLowerCase().includes(q)) && matchesBookFilter(b, bookKind(characters, b.id), filter))
  const peeked = books.find((b) => b.id === peek)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="book-picker" className="flex max-h-[92dvh] max-w-[calc(100vw-1rem)] flex-col gap-3 sm:max-w-2xl" aria-describedby={undefined}>
        <DialogTitle className="pr-10">{title}</DialogTitle>
        <div className="relative">
          <MagnifyingGlass className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('lore.books.search')} aria-label={t('lore.books.search')} className="h-10 pl-8" />
        </div>
        <div role="group" aria-label={t('lore.bookFilter.label')} className="flex flex-wrap gap-1.5">
          {BOOK_FILTERS.map((f) => {
            const meta = f === 'all' ? null : KIND_ICON[f]
            return (
              <FilterChip key={f} pressed={filter === f} count={counts[f]} onClick={() => setFilter(f)}
                icon={meta ? <meta.icon className={cn('size-3.5 shrink-0', meta.cls)} aria-hidden="true" /> : <BookOpenText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}>
                {t(`lore.bookFilter.${f}` as MsgKey)}
              </FilterChip>
            )
          })}
        </div>
        <ul className="flex min-h-40 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain">
          {shown.map((b) => {
            const kind = KIND_ICON[bookKind(characters, b.id)]
            const use = bookUsageLabel(characters, b.id)
            const on = checked.has(b.id)
            return (
              <li key={b.id} className={cn('flex shrink-0 items-stretch rounded-lg border', on ? 'border-primary bg-primary/10' : 'border-border')}>
                <label className="flex w-11 shrink-0 cursor-pointer items-center justify-center">
                  <Checkbox checked={on} onCheckedChange={(v) => onCheck(b, v === true)} aria-label={b.name} />
                </label>
                <button type="button" onClick={() => setPeek(b.id)} className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-r-lg py-1.5 pr-2 text-left hover:bg-accent/60">
                  <kind.icon className={cn('size-4.5 shrink-0', kind.cls)} aria-hidden="true" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">{b.name}</span>
                    <span className="truncate text-caption text-muted-foreground">{t(entriesKey(bookEntryCount(b)), { n: bookEntryCount(b) })} · {t(use.key, use.vars)}</span>
                  </span>
                  <CaretRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
              </li>
            )
          })}
          {books.length === 0 && <li className="text-sm text-muted-foreground">{t('lore.cb.noMore')}</li>}
          {books.length > 0 && shown.length === 0 && <li className="text-sm text-muted-foreground">{t('lore.books.noMatch')}</li>}
        </ul>
        <div className="flex justify-end">
          <Button className="max-md:h-11" onClick={() => onOpenChange(false)}>{t('lore.cb.done')}</Button>
        </div>

        <Dialog open={!!peek} onOpenChange={(o) => { if (!o) setPeek(null) }}>
          <DialogContent data-testid="book-peek" className="flex max-h-[85dvh] max-w-[calc(100vw-1rem)] flex-col gap-3 sm:max-w-xl">
            <DialogTitle className="pr-10 break-words">{peeked?.name}</DialogTitle>
            <DialogDescription>{peeked && t(entriesKey(bookEntryCount(peeked)), { n: bookEntryCount(peeked) })}</DialogDescription>
            <ul className="flex min-h-24 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain">
              {full?.entries.map((e) => (
                <li key={e.id} className={cn('shrink-0 rounded-lg border border-border px-3 py-2', !e.enabled && 'opacity-60')}>
                  <p className="truncate text-sm font-medium">{e.title || e.keys.join(', ') || '—'}</p>
                  <p className="line-clamp-2 text-caption break-words text-muted-foreground">{e.content}</p>
                </li>
              ))}
              {!full && <li className="text-sm text-muted-foreground">…</li>}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="outline" className="max-md:h-11" onClick={() => { if (peek) focusLorebook(peek); setPeek(null); onOpenChange(false) }}>{t('lore.open')}</Button>
              {peeked && (
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                  <Checkbox checked={checked.has(peeked.id)} onCheckedChange={(v) => onCheck(peeked, v === true)} />
                  {t('lore.cb.attach')}
                </label>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  )
}
