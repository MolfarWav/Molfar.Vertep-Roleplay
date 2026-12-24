// Picking a character: search, sort, All / Favourites / Recent, tag chips and a grid of portraits. "New group" ticks several,
// "New chat" takes one tap. Both also need a way out when there is nobody to pick.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, MagnifyingGlass, Plus, Star, UploadSimple, Users } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { ScrollStrip } from '@/components/ui/scroll-strip'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleChip } from '@/components/ui/toggle-chip'
import { useT } from '@/hooks/use-t'
import { useApp } from '@/lib/store'
import { importCardFiles } from '@/lib/card-import'
import { pickCharacters, tagCounts, type PickerScope, type PickerSort } from '@/lib/group-picker'
import type { Character } from '@/lib/types'
import { DEFAULT_AVATAR, cn } from '@/lib/utils'

/** The cards drawn at once; the rest come with "Show more" (a library can hold thousands). */
const PAGE = 60
const SCOPES: PickerScope[] = ['all', 'fav', 'recent']

/** `chosen` = the ids ticked so far, in order; without it a tap on a card is the choice itself. */
export function CharacterPicker({ characters, chosen, onPick }: { characters: Character[]; chosen?: string[]; onPick: (id: string) => void }) {
  const t = useT()
  const chats = useApp((s) => s.chats)
  const wantAvatars = useApp((s) => s.wantAvatars)
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<PickerScope>('all')
  const [tags, setTags] = useState<string[]>([])
  const [sort, setSort] = useState<PickerSort>(chosen ? 'name' : 'recent')
  const [shown, setShown] = useState(PAGE)

  const chatCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of chats) if (c.characterId) m.set(c.characterId, (m.get(c.characterId) ?? 0) + 1)
    return m
  }, [chats])
  const tagChips = useMemo(() => tagCounts(characters).slice(0, 40), [characters])
  const list = useMemo(() => pickCharacters(characters, { query, scope, tags, sort }, chatCounts), [characters, query, scope, tags, sort, chatCounts])
  const page = list.slice(0, shown)
  useEffect(() => { setShown(PAGE) }, [query, scope, tags, sort])
  // the portraits the list left out, for the cards on screen
  useEffect(() => { wantAvatars(page.map((c) => c.id)) }, [page, wantAvatars])
  const clearFilters = () => { setQuery(''); setScope('all'); setTags([]) }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-40 flex-1">
          <MagnifyingGlass className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('grp.new.search')} aria-label={t('grp.new.search')} className="pl-8 max-md:h-10" data-testid="group-picker-search" />
        </div>
        <Select value={sort} onValueChange={(v) => v && setSort(v as PickerSort)}>
          <SelectTrigger className="w-40 max-md:h-10" aria-label={t('grp.new.sort')} data-testid="group-picker-sort">
            <SelectValue>{(v: string) => t(v === 'recent' ? 'grp.new.sortRecent' : v === 'chats' ? 'grp.new.sortChats' : 'grp.new.sortName')}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="name">{t('grp.new.sortName')}</SelectItem>
            <SelectItem value="recent">{t('grp.new.sortRecent')}</SelectItem>
            <SelectItem value="chats">{t('grp.new.sortChats')}</SelectItem>
          </SelectContent>
        </Select>
        <div role="group" aria-label={t('grp.new.show')} className="inline-flex rounded-lg border border-border p-0.5">
          {SCOPES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={scope === s}
              onClick={() => setScope(s)}
              className={cn('min-h-8 rounded-md px-3 text-xs font-medium transition-colors max-md:min-h-10', scope === s ? 'bg-cta text-cta-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground')}
            >
              {t(s === 'all' ? 'grp.new.scopeAll' : s === 'fav' ? 'grp.new.scopeFav' : 'grp.new.scopeRecent')}
            </button>
          ))}
        </div>
      </div>

      {tagChips.length > 0 && (
        <ScrollStrip>
          <div className="flex w-max gap-1.5 py-0.5" data-testid="group-picker-tags">
            {tagChips.map(({ tag, n }) => (
              <ToggleChip key={tag} pressed={tags.includes(tag)} onPressedChange={(on) => setTags((cur) => (on ? [...cur, tag] : cur.filter((x) => x !== tag)))}>
                {tag} <span className="text-muted-foreground tabular-nums">{n}</span>
              </ToggleChip>
            ))}
          </div>
        </ScrollStrip>
      )}

      {list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center" data-testid="group-picker-empty">
          <p className="text-sm text-muted-foreground">{query.trim() ? t('grp.new.noMatchQ', { q: query.trim() }) : t('grp.new.noMatch')}</p>
          <Button variant="outline" size="sm" onClick={clearFilters}>{t('grp.new.clear')}</Button>
        </div>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-5" data-testid="group-picker-grid">
            {page.map((c) => {
              const at = chosen?.indexOf(c.id) ?? -1
              const on = at >= 0
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    aria-pressed={chosen ? on : undefined}
                    onClick={() => onPick(c.id)}
                    data-testid="group-picker-card"
                    className={cn(
                      'relative flex w-full flex-col gap-1.5 rounded-lg border-2 bg-card p-1.5 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                      on ? 'border-cta bg-cta/10' : 'border-border hover:bg-accent/50',
                    )}
                  >
                    <span className="relative block aspect-[4/3] w-full overflow-hidden rounded-md bg-muted">
                      <img src={c.avatar || DEFAULT_AVATAR} alt="" loading="lazy" className="size-full object-cover object-top" onError={(e) => { (e.target as HTMLImageElement).src = DEFAULT_AVATAR }} />
                      {on && (
                        <span className="absolute top-1 left-1 flex h-6 min-w-6 items-center justify-center gap-0.5 rounded-full bg-cta px-1.5 text-xs font-semibold text-cta-foreground tabular-nums">
                          <Check className="size-3" weight="bold" aria-hidden="true" />{at + 1}
                        </span>
                      )}
                      {c.favorite && (
                        <span className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-background/85 text-primary" title={t('group.ed.favorite')}>
                          <Star className="size-3.5" weight="fill" aria-label={t('group.ed.favorite')} />
                        </span>
                      )}
                    </span>
                    <span className="block truncate px-0.5 text-sm font-medium">{c.name}</span>
                    {(c.tags ?? []).length > 0 && <span className="block truncate px-0.5 text-xs text-muted-foreground">{(c.tags ?? []).slice(0, 2).join(' · ')}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
          {list.length > shown && (
            <Button variant="outline" size="sm" className="self-center" onClick={() => setShown((n) => n + PAGE)}>
              {t('grp.new.more', { n: list.length - shown })}
            </Button>
          )}
        </>
      )}
    </>
  )
}

/** Nobody (or not enough) to pick: make a character or bring a card in, without leaving for another screen first. */
export function NoCharacters({ title, hint, onLeave }: { title: string; hint: string; onLeave: () => void }) {
  const t = useT()
  const hydrate = useApp((s) => s.hydrate)
  const file = useRef<HTMLInputElement>(null)
  return (
    <Empty data-testid="picker-no-characters">
      <EmptyHeader>
        <EmptyMedia variant="icon"><Users aria-hidden="true" /></EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{hint}</EmptyDescription>
      </EmptyHeader>
      <div className="flex flex-wrap justify-center gap-2">
        <Button className="h-10" onClick={() => { onLeave(); useApp.setState({ newCharacterOpen: true }) }}>
          <Plus weight="bold" aria-hidden="true" />{t('characters.createCharacter')}
        </Button>
        <Button variant="outline" className="h-10" onClick={() => file.current?.click()}>
          <UploadSimple aria-hidden="true" />{t('characters.import')}
        </Button>
      </div>
      <input ref={file} type="file" accept=".png,.json" multiple className="sr-only" tabIndex={-1} aria-label={t('characters.importFiles')} onChange={(e) => { void importCardFiles(e.target.files, hydrate); e.target.value = '' }} />
    </Empty>
  )
}
