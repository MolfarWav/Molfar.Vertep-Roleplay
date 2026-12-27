// The card editor's Relations tab (#615): the graph and the list of the Dashboard, on the card itself. It edits the card's starting relations
// (`extensions.molfar_relations`, src/lib/card-relations.ts): static, copied by a chat's Dashboard when a new chat starts, never written back.
// The Dashboard's own parts are reused (PairMap, PairRows, RelationSummary, PairEditor in card mode); nothing here talks to a chat.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { ArrowLeft, LinkSimple, ListBullets, PencilSimple, Plus, TreeStructure, Trash } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Box } from '@/components/dashboard/dash-common'
import { dashPairs, facePair, involves, mapPeople, pairId } from '@/components/dashboard/dash-pair-data'
import { PairEditor, pairSelect } from '@/components/dashboard/dash-pair-edit'
import { PairMap } from '@/components/dashboard/dash-pair-map'
import { ChoosePair, PairRows, PairTag, RelationSummary } from '@/components/dashboard/dash-relations'
import type { CardTasksState } from '@/components/character/use-card-tasks'
import { SuggestButton, SuggestPanel, useRelationsSuggest } from '@/components/character/relations-suggest'
import { useT } from '@/hooks/use-t'
import {
  applyProposal, cardPeople, dropPerson, effectivePairs, loreName, loreNames, lorePeople, SUGGEST_PEOPLE_MAX, relationsOf, rowsToEdges, samePerson, saveDirection, statedRows, withRelations, type RelationRow,
} from '@/lib/card-relations'
import { useApp } from '@/lib/store'
import type { Character, Lorebook } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { TabBlocks } from '@/components/ui/tab-blocks'
import type { LayoutMode } from '@/components/ui/layout-grid'

type Page = 'overview' | 'pair' | 'edit' | 'add'
const same = samePerson
const NO_AVATARS: Record<string, string | undefined> = {}

/** The lorebooks this card uses: its own, the ones linked to it and the ones that list it. Summaries (stubs) are loaded in the background. */
function useCardBooks(c: Character): Lorebook[] {
  const all = useApp((s) => s.lorebooks)
  const books = all.filter((b) => b.id === c.embeddedLorebookId || c.linkedLorebookIds.includes(b.id) || b.linkedCharacterIds.includes(c.id))
  const missing = books.filter((b) => b.stub).map((b) => b.id).join(',')
  useEffect(() => {
    for (const id of missing.split(',').filter(Boolean)) void useApp.getState().loadBook(id)
  }, [missing])
  return books
}

export function RelationsTab({ c, up, tasks, onOpenProfile, layout }: { layout?: LayoutMode; c: Character; up: (patch: Partial<Character>) => void; tasks: Pick<CardTasksState, 'requestFor'>; onOpenProfile: () => void }) {
  const t = useT()
  const books = useCardBooks(c)
  const rel = relationsOf(c)
  const stated = statedRows(c)
  const shown = effectivePairs(c)
  const rows = shown.map((s) => s.row)
  const lore = loreNames(c, books)
  const people = cardPeople(c, lore)
  const pairs = dashPairs(people, rowsToEdges(rows))
  const asked = [...people, ...lorePeople(c, books, people)].slice(0, SUGGEST_PEOPLE_MAX)
  const suggest = useRelationsSuggest(c, tasks, asked, books)
  const [view, setView] = useState<'map' | 'list'>('map')
  const [page, setPage] = useState<Page>('overview')
  const [pair, setPair] = useState<{ a: string; b: string } | null>(null)
  const [reverse, setReverse] = useState(false)
  const [focus, setFocus] = useState('')
  const title = useRef<HTMLHeadingElement | null>(null)

  const selected = mapPeople(people, people, pairs)
  const active = selected.includes(focus) ? focus : selected[0] ?? ''
  const inMap = pairs.filter((p) => involves(p, active)).map((p) => facePair(p, active))
  const current = pair && pairs.find((p) => p.id === pairId(pair.a, pair.b))
  const open = current && pair ? facePair(current, pair.a) : null

  useEffect(() => { if (page !== 'overview') title.current?.focus() }, [page])

  const write = (next: { people?: string[]; hidden?: string[]; pairs?: RelationRow[] }) => up(withRelations(c, { people: next.people ?? rel.people, hidden: next.hidden ?? rel.hidden, pairs: next.pairs ?? stated }))
  /** Take a person off the graph, whoever named them (the Profile, the lorebook, a row, a hand): their rows go, a new chat starts no pair with them. Reversible below. */
  const hide = (name: string) => { write({ people: rel.people.filter((n) => !same(n, name)), hidden: [...rel.hidden.filter((n) => !same(n, name)), name], pairs: dropPerson(stated, name) }); setFocus('') }
  const restore = (name: string) => write({ hidden: rel.hidden.filter((n) => !same(n, name)) })
  const sourceOf = (from: string, to: string) => shown.find((s) => same(s.row.from, from) && same(s.row.to, to))?.source
  const go = (next: Page, nextPair?: { a: string; b: string }) => { if (nextPair) setPair(nextPair); setPage(next) }
  const back = () => setPage(page === 'edit' ? 'pair' : 'overview')

  function addPerson(name: string) {
    const n = name.trim().slice(0, 80)
    if (!n || people.some((p) => same(p, n))) { setFocus(people.find((p) => same(p, n)) ?? ''); return }
    write({ people: [...rel.people, n], hidden: rel.hidden.filter((h) => !same(h, n)) })
    setFocus(n)
  }

  function save(rung: number | null, ties: Parameters<typeof saveDirection>[4]['ties'], feel: number | null | undefined) {
    if (!pair) return
    const from = reverse ? pair.b : pair.a
    const to = reverse ? pair.a : pair.b
    write({ pairs: saveDirection(stated, rows, from, to, { rung, feel: feel ?? null, ties }) })
    setPage('pair')
  }

  const bookEntries = books.flatMap((b) => b.entries.map((e) => loreName(e.title)).filter(Boolean))
  const loreChoices = [...new Set(bookEntries)].filter((n) => !people.some((p) => same(p, n))).slice(0, 300)

  const pairsBox = people.length >= 2 ? (
            <Box title={t('dash.pair.of', { name: active })} tone="people" icon={LinkSimple}>
              {inMap.length
                ? <PairRows pairs={inMap} onOpen={(p) => go('pair', { a: p.a, b: p.b })} />
                : <p className="break-words text-sm text-muted-foreground">{t('dash.pair.emptyFocus', { name: active })}</p>}
              <Button variant="outline" className="mt-2 h-auto min-h-8 max-w-full whitespace-normal max-md:min-h-10" onClick={() => hide(active)} data-testid="relations-remove"><Trash aria-hidden="true" />{t('ct.rel.removePerson')}</Button>
              <p className="mt-1 text-xs text-muted-foreground">{t('ct.rel.removeNote')}</p>
            </Box>
  ) : null

  return (
    <div className="flex min-w-0 flex-col gap-3" data-testid="relations-tab">
      <p className="text-xs text-muted-foreground">{t('ct.rel.hint')}</p>
      <div>
        <Button variant="link" className="h-auto p-0 text-xs" onClick={onOpenProfile}>{t('ct.rel.profileLink')}</Button>
      </div>

      {page === 'overview' && (
        <TabBlocks mode={layout} items={[
          { id: 'view', label: t('dash.pair.map') + ' / ' + t('dash.pair.list'), content: (<div className="flex min-w-0 flex-col gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="flex gap-1" role="group" aria-label={t('ct.rel.title')}>
              <Button variant={view === 'map' ? 'tonal' : 'outline'} aria-pressed={view === 'map'} onClick={() => setView('map')}><TreeStructure aria-hidden="true" />{t('dash.pair.map')}</Button>
              <Button variant={view === 'list' ? 'tonal' : 'outline'} aria-pressed={view === 'list'} onClick={() => setView('list')}><ListBullets aria-hidden="true" />{t('dash.pair.list')}</Button>
            </div>
            <Button variant="outline" disabled={people.length < 2} onClick={() => go('add')}><Plus aria-hidden="true" />{t('dash.pair.addPair')}</Button>
            <SuggestButton s={suggest} disabled={asked.length < 2} />
          </div>
          {suggest.draft && (
            <SuggestPanel
              c={c} draft={suggest.draft} people={people} onDiscard={suggest.drop}
              onAccept={(kept) => { write({ pairs: applyProposal(c, kept) }); suggest.drop(); toast.success(t('ct.rel.suggestKept', { count: kept.length })) }}
            />
          )}
          </div>) },
          { id: 'people', label: t('ct.rel.addPerson'), content: (<div className="flex min-w-0 flex-col gap-3">
          <PeopleBar loreChoices={loreChoices} onAdd={addPerson} />
          {rel.hidden.length > 0 && (
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs" data-testid="relations-removed">
              <span className="font-semibold">{t('ct.rel.hiddenTitle')}</span>
              {rel.hidden.map((n) => <Button key={n} variant="outline" size="sm" className="max-md:min-h-10" onClick={() => restore(n)}>{t('ct.rel.restore', { name: n })}</Button>)}
            </div>
          )}
          </div>) },
          { id: 'graph', label: t('ct.rel.title'), content: (
          people.length < 2 ? (
            <p className="text-sm text-muted-foreground">{t('ct.rel.fewPeople')}</p>
          ) : view === 'map' ? (
            <div className={cn('grid min-w-0 gap-3', !layout && 'lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]')}>
              <PairMap people={people} present={people} pairs={pairs} selected={active} onSelect={setFocus} avatars={NO_AVATARS} />
              {!layout && pairsBox}
            </div>
          ) : pairs.length ? (
            <PairRows pairs={pairs} onOpen={(p) => go('pair', { a: p.a, b: p.b })} />
          ) : (
            <p className="text-sm text-muted-foreground">{t('ct.rel.empty')}</p>
          )
          ) },
          !!layout && people.length >= 2 && view === 'map' && { id: 'pairs', label: t('dash.pair.of', { name: active }), content: pairsBox },
        ]} />
      )}

      {page !== 'overview' && (
        <header className="flex min-w-0 items-center gap-2 border-b border-border pb-2">
          <Button variant="ghost" size="icon" className="max-md:size-10" aria-label={t('dash.pair.back')} onClick={back}><ArrowLeft aria-hidden="true" /></Button>
          <h3 ref={title} tabIndex={-1} className="min-w-0 flex-1 break-words font-heading text-base font-semibold outline-none">
            {page === 'add' ? t('dash.pair.addPair') : pair ? (page === 'edit' ? t('dash.pair.direction', { from: reverse ? pair.b : pair.a, to: reverse ? pair.a : pair.b }) : `${pair.a} ↔ ${pair.b}`) : ''}
          </h3>
        </header>
      )}
      {page === 'add' && <ChoosePair people={people} focus={active} onChoose={(a, b) => go('pair', { a, b })} />}
      {page === 'pair' && pair && (
        <div className="grid min-w-0 gap-2 sm:grid-cols-2">
          {([[pair.a, pair.b, open?.forward, false], [pair.b, pair.a, open?.reverse, true]] as const).map(([from, to, edge, rev]) => (
            <section key={from} className="flex min-w-0 flex-col gap-2 border border-border bg-card p-3" data-testid="relations-direction">
              <h4 className="break-words font-heading text-base font-semibold">{t('dash.pair.direction', { from, to })}</h4>
              <RelationSummary edge={edge} />
              {sourceOf(from, to) && <div><PairTag dashed>{t(sourceOf(from, to) === 'profile' ? 'ct.rel.sourceProfile' : 'ct.rel.sourceTab')}</PairTag></div>}
              <div className="mt-auto pt-1">
                <Button variant="outline" className="max-md:min-h-10" onClick={() => { setReverse(rev); setPage('edit') }}><PencilSimple aria-hidden="true" />{t('dash.note.edit')}</Button>
              </div>
            </section>
          ))}
        </div>
      )}
      {page === 'edit' && pair && (
        <PairEditor
          card from={reverse ? pair.b : pair.a} to={reverse ? pair.a : pair.b} pending={false} onCancel={back}
          edge={reverse ? open?.reverse : open?.forward} other={reverse ? open?.forward : open?.reverse}
          onSave={(rung, ties, feel) => save(rung as number | null, ties, feel)}
        />
      )}
    </div>
  )
}

/** Adding people: a name typed, or an entry of the card's lorebooks. */
function PeopleBar({ loreChoices, onAdd }: { loreChoices: string[]; onAdd: (name: string) => void }) {
  const t = useT()
  const [name, setName] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    onAdd(name)
    setName('')
  }
  return (
    <div className="flex min-w-0 flex-wrap items-end gap-2" data-testid="relations-people">
      <form onSubmit={submit} className="flex min-w-0 items-end gap-1.5">
        <label className="grid min-w-0 gap-1 text-xs font-semibold">
          {t('ct.rel.personName')}
          <Input value={name} maxLength={80} placeholder={t('ct.rel.personPlaceholder')} className="w-44 max-md:h-10" onChange={(e) => setName(e.target.value)} />
        </label>
        <Button type="submit" variant="outline" disabled={!name.trim()} className={cn('max-md:min-h-10')}><Plus aria-hidden="true" />{t('ct.rel.addPerson')}</Button>
      </form>
      {loreChoices.length > 0 && (
        <div className="grid min-w-0 gap-1 text-xs font-semibold">
          {t('ct.rel.fromLore')}
          <Select value="" onValueChange={(v) => { if (v) onAdd(v) }}>
            <SelectTrigger className={cn(pairSelect, 'rounded-lg')} aria-label={t('ct.rel.fromLore')}><SelectValue /></SelectTrigger>
            <SelectContent wide>
              <SelectItem value="">{t('ct.rel.fromLoreNone')}</SelectItem>
              {loreChoices.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  )
}

