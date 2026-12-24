// The Filter button of the Characters page: tags (with a search), the card's creator and the order in one popup, so the
// page itself keeps a single row of controls. The number on the button counts what narrows the list right now; the
// chosen ones also stand beside it as chips with a way out (ActiveFilters).

import { useMemo, useState } from 'react'
import { Funnel, MagnifyingGlass, PenNib, Tag as TagIcon, X } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PickerChip } from '@/components/ui/picker-chip'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ToggleChip } from '@/components/ui/toggle-chip'
import { useT } from '@/hooks/use-t'

export const CHARACTER_SORTS = ['recent', 'az', 'newest', 'oldest', 'favorites', 'chats', 'tokens', 'random'] as const
export type CharacterSort = (typeof CHARACTER_SORTS)[number]

/** How many tags the popup shows before it is asked for all of them. */
const OFTEN = 12

/** The tags the popup lists: the chosen ones first, then by how many cards carry them. */
export function tagsToShow(names: readonly string[], counts: ReadonlyMap<string, number>, chosen: readonly string[], query: string, all: boolean): string[] {
  const q = query.trim().toLowerCase()
  const list = names.filter((n) => !q || n.toLowerCase().includes(q)).sort((a, b) =>
    Number(chosen.includes(b)) - Number(chosen.includes(a)) || (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || a.localeCompare(b))
  return q || all ? list : list.slice(0, Math.max(OFTEN, chosen.length))
}

export interface CreatorOption { key: string; name: string; count: number }

export function CharactersFilter({ tags, counts, chosen, onToggleTag, creators, creator, onCreator, sort, onSort, onManage, onClear }: {
  /** the tags in use, without the ones that are folders: those have their own row */
  tags: readonly string[]
  counts: ReadonlyMap<string, number>
  chosen: readonly string[]
  onToggleTag: (name: string) => void
  creators: readonly CreatorOption[]
  creator: string | null
  onCreator: (key: string | null) => void
  sort: CharacterSort
  onSort: (s: CharacterSort) => void
  onManage: () => void
  onClear: () => void
}) {
  const t = useT()
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  // the tags chosen when the popup opened lead the list; one picked now stays under the pointer
  const [lead, setLead] = useState<readonly string[]>([])
  const shown = useMemo(() => tagsToShow(tags, counts, lead, query, all), [tags, counts, lead, query, all])
  const active = chosen.length + Number(creator !== null)
  const heading = 'text-xs font-semibold text-muted-foreground'
  return (
    <Popover onOpenChange={(o) => { if (o) { setQuery(''); setAll(false); setLead(chosen) } }}>
      <PopoverTrigger render={
        <Button variant={active ? 'tonal' : 'outline'} className="h-10 shrink-0 gap-1.5" data-testid="characters-filter">
          <Funnel aria-hidden="true" weight={active ? 'fill' : 'regular'} />{t('chats.filter')}
          {active > 0 && <span className="tabular-nums">{active}</span>}
        </Button>
      } />
      <PopoverContent align="start" className="max-h-[min(36rem,75dvh)] w-96 max-w-[calc(100vw-1.5rem)] gap-4 overflow-y-auto p-4" data-testid="characters-filter-popup">
        {tags.length > 0 && (
          <section className="space-y-2">
            <div className="relative">
              <MagnifyingGlass className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('characters.filter.find', { n: tags.length })} aria-label={t('characters.tagsFind')} className="h-10 pl-9 text-sm" />
            </div>
            <h3 className={heading}>{t(query.trim() || all ? 'characters.filter.tags' : 'characters.filter.often')}</h3>
            <div className="flex flex-wrap gap-1.5" data-testid="all-tags-list">
              {shown.map((name) => (
                <ToggleChip key={name} tone="violet" pressed={chosen.includes(name)} onPressedChange={() => onToggleTag(name)}>
                  <span className="max-w-48 truncate">{name}</span> <span className="tabular-nums">{counts.get(name) ?? 0}</span>
                </ToggleChip>
              ))}
              {shown.length === 0 && <span className="text-xs text-muted-foreground">{t('characters.tagsNoMatch')}</span>}
            </div>
            {!query.trim() && tags.length > OFTEN && (
              <Button variant="ghost" size="sm" className="max-md:h-10" onClick={() => setAll((v) => !v)}>
                {all ? t('characters.filter.fewer') : t('characters.allTags', { n: tags.length })}
              </Button>
            )}
          </section>
        )}
        {creators.length > 0 && (
          <section className="space-y-2">
            <h3 className={heading}>{t('characters.creator')}</h3>
            <PickerChip
              testId="creator-filter"
              label={t('characters.creator')}
              icon={<PenNib className="size-3.5 shrink-0" aria-hidden="true" />}
              allLabel={t('home.all')}
              value={creator}
              options={creators.map((r) => ({ value: r.key, label: r.name, count: r.count }))}
              onChange={onCreator}
            />
          </section>
        )}
        <section className="space-y-2">
          <h3 className={heading}>{t('characters.sort')}</h3>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('characters.sort')}>
            {CHARACTER_SORTS.map((s) => (
              <ToggleChip key={s} tone="emerald" pressed={sort === s} onPressedChange={() => onSort(s)}>{t(`characters.sort.${s}`)}</ToggleChip>
            ))}
          </div>
        </section>
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Button variant="outline" className="max-md:h-10" onClick={onManage}><TagIcon aria-hidden="true" />{t('characters.tagsManage')}</Button>
          {active > 0 && <Button variant="ghost" className="max-md:h-10" onClick={onClear}>{t('chats.filterClear')}</Button>}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** What narrows the list, each with its own way out. */
export function ActiveFilters({ items }: { items: readonly { key: string; label: string; onRemove: () => void }[] }) {
  const t = useT()
  return (
    <>
      {items.map((f) => (
        <button
          key={f.key}
          type="button"
          onClick={f.onRemove}
          aria-label={t('chats.filterRemove', { name: f.label })}
          className="flex h-8 max-w-56 shrink-0 items-center gap-1.5 rounded-full bg-accent px-3 text-xs text-accent-foreground hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-10"
          data-testid="active-filter"
        >
          <span className="truncate">{f.label}</span><X className="size-3 shrink-0" aria-hidden="true" />
        </button>
      ))}
    </>
  )
}
