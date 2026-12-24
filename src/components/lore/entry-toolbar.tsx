import { CheckSquare, FolderSimplePlus, MagnifyingGlass, Plus } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { InfoTip } from '@/components/ui/info-tip'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FilterChip } from '@/components/lore/filter-chip'
import { useT } from '@/hooks/use-t'
import { ENTRY_ICON } from '@/components/lore/lore-kind'
import { shownEntryFilters, type EntryFilter } from '@/lib/lore-filters'
import type { LoreEntry } from '@/lib/types'
import type { ToneName } from '@/components/ui/tone'

/** The tone of each entry filter chip (the status colours; "Needs attention" is red). */
const FILTER_TONE: Partial<Record<EntryFilter, ToneName>> = { constant: 'amber', keyed: 'sky', vector: 'violet', nokeys: 'red' }
const FILTER_ICON = { constant: ENTRY_ICON.constant, keyed: ENTRY_ICON.normal, vector: ENTRY_ICON.vectorized, nokeys: ENTRY_ICON.nokeys } as const
const SORTS = ['order', 'title', 'tokens', 'priority', 'trigger'] as const

/**
 * The Entries tab's toolbar: the search with "Folder" and "Add entry" (the one filled button of the screen), then the
 * filter chips that have something behind them, with the order and "select several" at the end of their row.
 */
export function EntryToolbar({ query, onQuery, sort, onSort, selecting, onToggleSelecting, filter, onFilter, counts, badgesInfo, onNewFolder, onAdd }: {
  query: string
  onQuery: (q: string) => void
  sort: string
  onSort: (s: string) => void
  selecting: boolean
  onToggleSelecting: () => void
  filter: EntryFilter
  onFilter: (f: EntryFilter) => void
  counts: Record<EntryFilter, number>
  badgesInfo: string
  onNewFolder: () => void
  onAdd: () => void
}) {
  const t = useT()
  const sortLabels: Record<string, string> = Object.fromEntries(SORTS.map((k) => [k, t(`lore.sort.${k}` as const)]))
  const filterLabel = (f: EntryFilter): string => t(`lore.filter.${f}` as const)
  return (
    // @container: the toolbar follows the width of its own column, which is narrow when the entry panel sits beside it
    <div className="flex flex-col gap-2 @container">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-36 flex-1 max-md:basis-full">
          <MagnifyingGlass className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={query} onChange={(e) => onQuery(e.target.value)} placeholder={t('lore.entries.search')} className="h-10 pl-9 text-sm" aria-label={t('lore.entries.search')} />
        </div>
        <Button variant="outline" className="h-10 shrink-0" onClick={onNewFolder} data-testid="new-folder" title={t('lore.folder.new')}>
          <FolderSimplePlus className="size-4" aria-hidden="true" />{t('lore.folder.short')}
        </Button>
        <Button className="h-10 shrink-0 font-semibold max-md:flex-1" onClick={onAdd} data-testid="add-entry">
          <Plus className="size-4" weight="bold" aria-hidden="true" />{t('lore.addEntry')}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t('lore.filter.label')} className="flex min-w-0 flex-1 basis-80 gap-1.5 overflow-x-auto [scrollbar-width:none] md:flex-wrap">
          {shownEntryFilters(counts, filter).map((f) => {
            const kind = f in FILTER_ICON ? FILTER_ICON[f as keyof typeof FILTER_ICON] : null
            return (
              <FilterChip
                key={f}
                pressed={filter === f}
                count={counts[f]}
                tone={FILTER_TONE[f]}
                onClick={() => onFilter(f)}
                icon={kind ? <kind.icon className="size-4 shrink-0" weight="fill" aria-hidden="true" /> : undefined}
              >
                {filterLabel(f)}
              </FilterChip>
            )
          })}
        </div>
        <div className="flex items-center gap-1.5 max-md:w-full">
          <Select value={sort} onValueChange={(v) => v && onSort(v)}>
            <SelectTrigger className="h-8 w-36 text-caption max-md:h-10 max-md:flex-1" aria-label={t('lore.sort.label')}>
              <SelectValue>{(v: string) => `${t('lore.sort.label')}: ${sortLabels[v] ?? v}`}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {Object.entries(sortLabels).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant={selecting ? 'secondary' : 'outline'} size="sm" className="text-caption max-md:h-10" aria-pressed={selecting} onClick={onToggleSelecting}>
            <CheckSquare className="size-3.5" aria-hidden="true" />{t('lore.entries.select')}
          </Button>
          <InfoTip label={t('lore.badges.label')}>{badgesInfo}</InfoTip>
        </div>
      </div>
    </div>
  )
}

/** Shown only once something is selected: the bulk actions of the selected entries. */
export function BulkBar({ n, onSelectAllVisible, onBulk, onMove, onCopy, onDelete, onClear }: {
  n: number
  onSelectAllVisible: () => void
  onBulk: (patch: Partial<LoreEntry>) => void
  onMove: () => void
  onCopy: () => void
  onDelete: () => void
  onClear: () => void
}) {
  const t = useT()
  const btn = 'h-7 text-caption max-md:h-10'
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-3 py-2" data-testid="bulk-bar">
      <span className="mr-1 text-body font-medium">{t('lore.bulk.selected', { n })}</span>
      <Button variant="outline" size="sm" className={btn} onClick={onSelectAllVisible}>{t('lore.bulk.selectAll')}</Button>
      <Button variant="outline" size="sm" className={btn} onClick={() => onBulk({ enabled: true })}>{t('lore.bulk.enable')}</Button>
      <Button variant="outline" size="sm" className={btn} onClick={() => onBulk({ enabled: false })}>{t('lore.bulk.disable')}</Button>
      <Button variant="outline" size="sm" className={btn} onClick={() => onBulk({ status: 'constant' })}>{t('lore.bulk.constant')}</Button>
      <Button variant="outline" size="sm" className={btn} onClick={() => onBulk({ status: 'normal' })}>{t('lore.bulk.keyed')}</Button>
      <Button variant="outline" size="sm" className={btn} onClick={() => onBulk({ status: 'vectorized' })}>{t('lore.bulk.vector')}</Button>
      <Button variant="outline" size="sm" className={btn} onClick={onMove}>{t('lore.bulk.move')}</Button>
      <Button variant="outline" size="sm" className={btn} onClick={onCopy}>{t('lore.bulk.copy')}</Button>
      <Button variant="outline" size="sm" className={`${btn} text-destructive`} onClick={onDelete}>{t('lore.bulk.delete')}</Button>
      <Button variant="ghost" size="sm" className={`ml-auto ${btn}`} onClick={onClear}>{t('lore.bulk.clear')}</Button>
    </div>
  )
}
