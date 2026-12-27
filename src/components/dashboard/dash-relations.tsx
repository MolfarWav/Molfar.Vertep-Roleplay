import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowsLeftRight, CaretRight, Fire, LinkSimple, ListBullets, Minus, PencilSimple, Plus, Snowflake, TreeStructure } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useIsMobile } from '@/hooks/use-mobile'
import { useT } from '@/hooks/use-t'
import type { DashView, Edge } from '@/lib/dashboard'
import { ApiError, j } from '@/lib/engine'
import type { MsgKey } from '@/lib/i18n'
import { PAIR_RUNGS, pairRungIndex, type PairTie } from '@/lib/pair-ties.js'
import { cn } from '@/lib/utils'
import { Box, MARK } from './dash-common'
import { dashPairs, edgeWarmth, facePair, involves, mapPeople, pairId, pairPeople, rungKey, tieKey, TIE_TONE, WARMTH_TONE, type DashPair } from './dash-pair-data'
import { PairEditor, pairSelect } from './dash-pair-edit'
import { PairMap } from './dash-pair-map'
import { withKeys } from '@/lib/unique-keys'

const WIDE_ROWS = 4
const FOCUSED_ROWS = 3
const PAIR_EVENTS = new Set(['met', 'helped', 'confided', 'alliance', 'flirt', 'kiss', 'favour_asked', 'distance', 'quarrel', 'threat', 'betrayal', 'broke_up', 'reconciled'])
const ROW = 'min-w-0 border border-border bg-background/50 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring'
type DialogPage = 'map' | 'list' | 'pair' | 'add' | 'edit'
type PairUpdate = { rung: number; ties: PairTie[] } | { auto: true }
type OpenPair = { a: string; b: string }

/** The model writes its own one-word warmth; when it only says what we already show as the tag ("warm" next to "Warm"), it is left out. */
const sameWord = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

const WARMTH_ICON = { warm: Fire, cold: Snowflake, mixed: ArrowsLeftRight, neutral: Minus, unknown: Minus } as const

/** Seven small bars, filled up to the rung: how close, readable at a glance without a number. */
function RungGauge({ rung }: { rung: number }) {
  return (
    <span className="inline-flex shrink-0 items-end gap-px" aria-hidden="true">
      {PAIR_RUNGS.map((level, index) => <span key={level} className={cn('w-[3px] bg-current', index <= rung ? 'opacity-90' : 'opacity-20')} style={{ height: 4 + index }} />)}
    </span>
  )
}

/**
 * One side of a pair as a row of chips: closeness with its gauge, the feeling (colour plus icon plus word), the model's own words in the
 * hue of that feeling, each tie in the hue of its kind. Colour never stands alone: every chip also has a word.
 */
export function RelationSummary({ edge, name }: { edge?: Edge; name?: string }) {
  const t = useT()
  const label = name && <span className="mr-0.5 min-w-0 break-words text-xs font-semibold">{name}</span>
  if (!edge) {
    return <span className="flex min-w-0 flex-wrap items-center gap-1">{label}<PairTag dashed>{t('dash.pair.pending')}</PairTag></span>
  }
  const warmth = edgeWarmth(edge)
  const tone = WARMTH_TONE[warmth]
  const word = warmth !== 'unknown' ? t(`dash.pair.warmth.${warmth}`) : ''
  const rung = pairRungIndex(edge.rung)
  const WarmthIcon = WARMTH_ICON[warmth]
  const words = [edge.role, edge.warmth && !sameWord(edge.warmth, word) ? edge.warmth : ''].filter(Boolean)
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1">
      {label}
      {rung >= 0
        ? <PairTag icon={<RungGauge rung={rung} />}>{t(rungKey(rung))}</PairTag>
        : <PairTag dashed>{t(rungKey(rung))}</PairTag>}
      {warmth !== 'unknown' && <PairTag tone={tone} icon={<WarmthIcon className="size-3" weight="bold" aria-hidden="true" />}>{word}</PairTag>}
      {words.map((text) => <PairTag key={text} tone={tone} soft>{text}</PairTag>)}
      {edge.ties?.map((tie) => <PairTag key={`${tie.type}:${tie.label ?? ''}`} tone={TIE_TONE[tie.type] ?? 'neutral'} icon={<LinkSimple className="size-3" aria-hidden="true" />}>{tie.label || t(tieKey(tie))}</PairTag>)}
      {edge.origin === 'card' && <PairTag dashed>{t('dash.pair.card')}</PairTag>}
      {edge.by === 'player' && <PairTag tone="info" icon={<PencilSimple className="size-3" aria-hidden="true" />}>{t('dash.pair.manual')}</PairTag>}
    </span>
  )
}

export function PairRows({ pairs, onOpen }: { pairs: readonly DashPair[]; onOpen: (pair: DashPair, trigger: HTMLButtonElement) => void }) {
  const t = useT()
  return (
    <ul className="flex min-w-0 flex-col gap-1.5">
      {pairs.map((pair) => (
        <li key={pair.id} className="min-w-0">
          {/* no aria-label: it would replace the content, and a screen reader would hear only the names, not the closeness,
              warmth and ties of each side (#576, screen-reader pass) */}
          <button type="button" data-testid="dash-pair-row"
            onClick={(event) => onOpen(pair, event.currentTarget)}
            className={cn(ROW, 'grid min-h-10 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-2 py-2')}>
            <span className="flex min-w-0 flex-col gap-1.5">
              <span className="sr-only">{t('dash.pair.open', { a: pair.a, b: pair.b })}:</span>
              <span className="block min-w-0 break-words text-sm font-semibold" aria-hidden="true">{pair.a} <span className="text-muted-foreground">↔</span> {pair.b}</span>
              <RelationSummary edge={pair.forward} name={pair.a} />
              <RelationSummary edge={pair.reverse} name={pair.b} />
            </span>
            <CaretRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  )
}

function PairDirection({ from, to, edge, sensor, pending, onEdit, onAutomatic }: {
  from: string
  to: string
  edge?: Edge
  sensor: boolean
  pending: boolean
  onEdit: () => void
  onAutomatic: () => void
}) {
  const t = useT()
  const warmth = edgeWarmth(edge)
  const rung = pairRungIndex(edge?.rung)
  const WarmthIcon = WARMTH_ICON[warmth]
  const event = edge?.ev
  return (
    <section className="flex min-w-0 flex-col gap-2 border border-border bg-card p-3">
      <h3 className="break-words font-heading text-base font-semibold">{t('dash.pair.direction', { from, to })}</h3>
      <p className="break-words text-xs text-muted-foreground">{edge ? [edge.role, sameWord(edge.warmth, warmth === 'unknown' ? '' : t(`dash.pair.warmth.${warmth}`)) ? '' : edge.warmth].filter(Boolean).join(' · ') || t('dash.pair.noWords') : t('dash.pair.pending')}</p>
      {edge && (
        <>
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <strong className="text-sm">{t(rungKey(rung))}</strong>
            {warmth !== 'unknown' && <PairTag tone={WARMTH_TONE[warmth]} icon={<WarmthIcon className="size-3" weight="bold" aria-hidden="true" />}>{t(`dash.pair.warmth.${warmth}`)}</PairTag>}
          </div>
          {rung >= 0 && (
            <div className="grid grid-cols-7 gap-1" aria-hidden="true">
              {PAIR_RUNGS.map((level, index) => <span key={level} className={cn('h-1', index <= rung ? 'bg-cta' : 'bg-muted')} />)}
            </div>
          )}
          <div className="flex min-w-0 flex-wrap gap-1.5 empty:hidden">
            {edge.ties?.map((tie) => <PairTag key={`${tie.type}:${tie.label ?? ''}`} tone={TIE_TONE[tie.type] ?? 'neutral'} icon={<LinkSimple className="size-3" aria-hidden="true" />}>{tie.label || t(tieKey(tie))}</PairTag>)}
            {edge.origin === 'card' && <PairTag dashed>{t('dash.pair.card')}</PairTag>}
            {edge.by === 'player' && <PairTag tone="info">{t('dash.pair.manual')}</PairTag>}
          </div>
          {event && (
            <p className="break-words text-xs text-muted-foreground">
              {t('dash.pair.event', { event: PAIR_EVENTS.has(event.k) ? t(`dash.pair.event.${event.k}` as MsgKey) : event.k.replaceAll('_', ' '), turn: event.turn })}
            </p>
          )}
          {!!edge.marks?.length && (
            <div className="text-xs">
              <h4 className="font-semibold">{t('dash.pair.milestones')}</h4>
              <ul className="mt-1 flex flex-col gap-0.5 text-muted-foreground">
                {withKeys(edge.marks.slice(-4), (mark) => `${mark.turn}:${mark.k}:${mark.v}`).map(({ item: mark, key }) => (
                  <li className="break-words" key={key}>{mark.k === 'rung'
                    ? t(mark.up ? 'dash.pair.milestone.level' : 'dash.pair.milestone.levelDown', { level: t(rungKey(mark.v)), turn: mark.turn })
                    : t('dash.pair.milestone.change', { change: mark.v, turn: mark.turn })}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      <div className="mt-auto flex min-w-0 flex-wrap gap-1.5 pt-1">
        <Button variant="outline" className="rounded-none max-md:min-h-10" disabled={pending} onClick={onEdit}>
          <PencilSimple aria-hidden="true" />{t('dash.note.edit')}
        </Button>
        {edge?.by === 'player' && (
          <Button variant="ghost" className="rounded-none max-md:min-h-10" disabled={pending || !sensor} onClick={onAutomatic}>{t('dash.pair.auto')}</Button>
        )}
      </div>
      {!sensor && edge?.by === 'player' && <p className="text-xs text-muted-foreground">{t('dash.pair.autoOff')}</p>}
    </section>
  )
}

/** A small label: `soft` drops the fill (the model's free words), `dashed` marks something not known yet or not the story's own. */
export function PairTag({ children, tone = 'neutral', icon, soft, dashed }: { children: string; tone?: keyof typeof MARK; icon?: ReactNode; soft?: boolean; dashed?: boolean }) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1 break-words border px-1.5 py-0.5 text-xs', MARK[tone], soft && 'bg-transparent', dashed && 'border-dashed')}>
      {icon}{children}
    </span>
  )
}

export function ChoosePair({ people, focus, onChoose }: { people: readonly string[]; focus: string; onChoose: (from: string, to: string) => void }) {
  const t = useT()
  const [from, setFrom] = useState(people.includes(focus) ? focus : people[0])
  const [to, setTo] = useState(() => people.find((name) => name !== from) ?? '')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (from && to && from !== to) onChoose(from, to)
  }

  return (
    <form onSubmit={submit} className="flex min-w-0 flex-col gap-3">
      <div className="grid min-w-0 gap-1 text-sm">
        {t('dash.pair.from')}
        <Select value={from} onValueChange={(name) => {
          if (!name) return
          setFrom(name)
          if (to === name) setTo(people.find((candidate) => candidate !== name) ?? '')
        }}>
          <SelectTrigger className={cn(pairSelect, 'w-full')} aria-label={t('dash.pair.from')}><SelectValue /></SelectTrigger>
          <SelectContent wide>
            {people.map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="grid min-w-0 gap-1 text-sm">
        {t('dash.pair.to')}
        <Select value={to} onValueChange={(name) => { if (name) setTo(name) }}>
          <SelectTrigger className={cn(pairSelect, 'w-full')} aria-label={t('dash.pair.to')}><SelectValue /></SelectTrigger>
          <SelectContent wide>
            {people.filter((name) => name !== from).map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div><Button size="lg" type="submit" className="rounded-none">{t('dash.pair.choose')}</Button></div>
    </form>
  )
}

export function DashRelations({ view, chatId, focus, compact, fullscreen, avatars, onReload }: {
  view: DashView
  chatId: string
  focus: string
  compact?: boolean
  fullscreen?: boolean
  avatars: Record<string, string | undefined>
  onReload: () => void
}) {
  const t = useT()
  const phone = useIsMobile()
  const [page, setPage] = useState<DialogPage | null>(null)
  const [explorer, setExplorer] = useState<'map' | 'list'>('list')
  const [mapFocus, setMapFocus] = useState(focus)
  const [pair, setPair] = useState<OpenPair | null>(null)
  const [reverseEdit, setReverseEdit] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ base: Edge[]; edges: Edge[] } | null>(null)
  const launch = useRef<HTMLButtonElement | null>(null)
  const title = useRef<HTMLHeadingElement | null>(null)
  const previousPage = useRef<DialogPage | null>(null)
  const fromExplorer = useRef(false)

  const screen = page === 'map' && phone ? 'list' : page
  useLayoutEffect(() => {
    if (screen !== previousPage.current && previousPage.current && screen) {
      title.current?.closest('[data-slot="dialog-content"]')?.scrollTo({ top: 0 })
      title.current?.focus()
    }
    previousPage.current = screen
  }, [screen])

  const edges = result?.base === view.edges ? result.edges : view.edges
  const sensor = view.mode !== 'manual'
  const people = pairPeople(view)
  const pairs = dashPairs(people, edges)
  const focused = pairs.filter((item) => involves(item, focus)).map((item) => facePair(item, focus))
  const ordered = [...focused, ...pairs.filter((item) => !involves(item, focus))]
  // Preserve the direction a player chose, even when a newly added edge was missing before the save.
  const current = pair && pairs.find((item) => item.id === pairId(pair.a, pair.b))
  const shown = current && pair ? facePair(current, pair.a) : null
  const selected = mapPeople(people, view.present, pairs)
  const activeName = selected.includes(mapFocus) ? mapFocus : selected[0]
  const inMap = pairs.filter((item) => involves(item, activeName)).map((item) => facePair(item, activeName))

  function show(next: DialogPage, trigger?: HTMLButtonElement) {
    if (trigger) launch.current = trigger
    setError('')
    setPage(next)
  }

  function openExplorer(next: 'map' | 'list', trigger: HTMLButtonElement) {
    setExplorer(next)
    setMapFocus(focus)
    show(next, trigger)
  }

  function openPair(next: OpenPair, trigger?: HTMLButtonElement) {
    fromExplorer.current = !trigger
    setPair({ a: next.a, b: next.b })
    show('pair', trigger)
  }

  function startAdd(trigger?: HTMLButtonElement) {
    fromExplorer.current = !trigger
    show('add', trigger)
  }

  function back() {
    if (screen === 'edit') show('pair')
    else if (fromExplorer.current) show(explorer)
    else setPage(null)
  }

  async function update(from: string, to: string, change: PairUpdate) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const response = await j<{ ok: boolean; edges?: Edge[]; error?: string }>('/dashboard/pair', {
        method: 'POST',
        body: JSON.stringify({ chatId, from, to, ...change }),
      })
      if (!response.ok) throw new Error(response.error)
      if (response.edges) setResult({ base: view.edges, edges: response.edges })
      onReload()
      if (!('auto' in change)) show('pair')
      toast.success(t('auto' in change ? 'dash.pair.automatic' : 'dash.pair.saved'))
    } catch (cause) {
      setError(cause instanceof ApiError && cause.code === 'pair-tie-limit'
        ? t('dash.pair.reverseTieLimit')
        : t('dash.pair.saveError', { message: cause instanceof Error ? cause.message : String(cause) }))
    } finally {
      setPending(false)
    }
  }

  if (people.length < 2) return null

  const editFrom = reverseEdit && pair ? pair.b : pair?.a
  const editTo = reverseEdit && pair ? pair.a : pair?.b
  const dialogTitle = screen === 'add' ? t('dash.pair.addPair')
    : screen === 'edit' && pair ? `${t('dash.pair.edit')}: ${t('dash.pair.direction', { from: editFrom ?? '', to: editTo ?? '' })}`
    : screen === 'pair' && pair ? `${pair.a} ↔ ${pair.b}`
    : t('dash.pair.title')
  const empty = sensor ? t('dash.pair.empty') : t('dash.pair.sensorOff')
  const withinWideSheet = !compact && !fullscreen
  return (
    <>
      <Box title={t('dash.pair.title')} icon={LinkSimple} tone="people" data-guide="dash.relations"
        right={compact ? (
          <Button variant="ghost" className="rounded-none max-md:min-h-10" onClick={(event) => openExplorer('list', event.currentTarget)}>
            <ListBullets aria-hidden="true" />{t('dash.pair.all')}
          </Button>
        ) : ordered.length ? (
          <Button variant="ghost" className="rounded-none max-md:min-h-10" onClick={(event) => openExplorer('map', event.currentTarget)}>
            <TreeStructure aria-hidden="true" />{t('dash.pair.openMap')}
          </Button>
        ) : undefined}>
        {compact ? (
          focused.length ? (
            <div className="flex min-w-0 flex-wrap gap-1.5">
              {focused.slice(0, FOCUSED_ROWS).map((item) => (
                <button type="button" key={item.id} className={cn(ROW, 'min-h-10 max-w-full px-2 py-1.5')}
                  onClick={(event) => openPair(item, event.currentTarget)}>
                  <span className="sr-only">{t('dash.pair.open', { a: item.a, b: item.b })}:</span>
                  <span className="block break-words text-sm font-semibold" aria-hidden="true">{item.b}</span>
                  <RelationSummary edge={item.forward} />
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-start gap-2">
              <p className="break-words text-sm text-muted-foreground">{pairs.length ? t('dash.pair.emptyFocus', { name: focus }) : empty}</p>
              <Button variant="outline" className="rounded-none max-md:min-h-10" onClick={(event) => startAdd(event.currentTarget)}>
                <Plus aria-hidden="true" />{t('dash.pair.addPair')}
              </Button>
            </div>
          )
        ) : ordered.length ? (
          <div className="flex flex-col gap-1.5">
            <PairRows pairs={ordered.slice(0, WIDE_ROWS)} onOpen={openPair} />
            <div>
              <Button variant="ghost" className="rounded-none max-md:min-h-10" onClick={(event) => openExplorer('list', event.currentTarget)}>
                <ListBullets aria-hidden="true" />{t('dash.pair.allPairs')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-muted-foreground">{empty}</p>
            <Button variant="outline" className="rounded-none max-md:min-h-10" onClick={(event) => startAdd(event.currentTarget)}>
              <Plus aria-hidden="true" />{t('dash.pair.addPair')}
            </Button>
          </div>
        )}
      </Box>
      <Dialog open={page !== null} onOpenChange={(open, details) => {
        if (open) return
        if (pending) { details.cancel(); return }
        // Escape in the editor steps back to the pair instead of closing the dialog with the unsaved choice (#576, screen-reader pass)
        if (details.reason === 'escape-key' && screen === 'edit') { details.cancel(); back(); return }
        setPage(null)
      }}>
        <DialogContent
          data-testid="dash-relations-dialog"
          className={cn(
            'max-h-[calc(100dvh-2rem)] min-w-0 content-start gap-3 overflow-x-hidden rounded-none',
            // anchored near the top on a wide screen: the pages differ in height, and a centred dialog moves its top edge with every one
            'md:top-24 md:max-h-[calc(100dvh-8rem)] md:translate-y-0',
            // the pages differ in height: a floor keeps the dialog from jumping between the map, the list and a pair
            (screen === 'map' || screen === 'list' || screen === 'pair') && 'md:min-h-[min(31rem,calc(100dvh-2rem))]',
            screen === 'map' ? 'sm:max-w-5xl' : 'sm:max-w-2xl',
            'max-md:inset-x-0 max-md:top-auto max-md:bottom-0 max-md:max-h-[90dvh] max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0',
            withinWideSheet && 'md:left-[max(calc(100vw-590px),calc(50vw+24px))] md:w-[calc(100vw-80px)]',
          )}
          overlayClassName={withinWideSheet ? 'md:left-[max(calc(100vw-1180px),48px)]' : undefined}
          initialFocus={title}
          finalFocus={() => launch.current?.isConnected ? launch.current : undefined}
        >
          <header className="flex min-w-0 flex-wrap items-center gap-2 border-b border-border pb-2 pr-10">
            {(screen === 'edit' || (screen === 'pair' || screen === 'add') && fromExplorer.current) && (
              <Button variant="ghost" size="icon" className="rounded-none max-md:size-10" aria-label={t('dash.pair.back')} disabled={pending} onClick={back}>
                <ArrowLeft aria-hidden="true" />
              </Button>
            )}
            <DialogTitle ref={title} tabIndex={-1} className="min-w-0 flex-1 break-words font-semibold outline-none">{dialogTitle}</DialogTitle>
            <DialogDescription className="sr-only">{pair && (screen === 'pair' || screen === 'edit') ? t('dash.pair.open', pair) : t('dash.pair.about')}</DialogDescription>
            {!phone && (screen === 'map' || screen === 'list') && (
              <div className="flex flex-wrap gap-1">
                <Button variant={screen === 'map' ? 'tonal' : 'outline'} className="rounded-none" aria-pressed={screen === 'map'}
                  onClick={() => { setExplorer('map'); show('map') }}><TreeStructure aria-hidden="true" />{t('dash.pair.map')}</Button>
                <Button variant={screen === 'list' ? 'tonal' : 'outline'} className="rounded-none" aria-pressed={screen === 'list'}
                  onClick={() => { setExplorer('list'); show('list') }}><ListBullets aria-hidden="true" />{t('dash.pair.list')}</Button>
              </div>
            )}
          </header>
          {screen === 'list' && (
            <div className="flex min-w-0 flex-col gap-2">
              <div><Button variant="outline" className="rounded-none max-md:min-h-10" onClick={() => startAdd()}><Plus aria-hidden="true" />{t('dash.pair.addPair')}</Button></div>
              {ordered.length ? <PairRows pairs={ordered} onOpen={(item) => openPair(item)} /> : <p className="text-muted-foreground">{empty}</p>}
            </div>
          )}
          {screen === 'map' && (
            <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
              <PairMap people={people} present={view.present} pairs={pairs} selected={activeName} onSelect={setMapFocus} avatars={avatars} />
              <Box title={t('dash.pair.of', { name: activeName })} tone="people" icon={LinkSimple}>
                {inMap.length
                  ? <PairRows pairs={inMap} onOpen={(item) => openPair(item)} />
                  : <p className="break-words text-sm text-muted-foreground">{t('dash.pair.emptyFocus', { name: activeName })}</p>}
              </Box>
            </div>
          )}
          {screen === 'add' && <ChoosePair people={people} focus={focus} onChoose={(a, b) => { setPair({ a, b }); show('pair') }} />}
          {screen === 'pair' && pair && (
            <div className="flex min-w-0 flex-col gap-2">
              {!sensor && <p className="text-xs text-muted-foreground">{t('dash.pair.sensorOff')}</p>}
              <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                <PairDirection from={pair.a} to={pair.b} edge={shown?.forward} sensor={sensor} pending={pending}
                  onEdit={() => { setReverseEdit(false); show('edit') }} onAutomatic={() => void update(pair.a, pair.b, { auto: true })} />
                <PairDirection from={pair.b} to={pair.a} edge={shown?.reverse} sensor={sensor} pending={pending}
                  onEdit={() => { setReverseEdit(true); show('edit') }} onAutomatic={() => void update(pair.b, pair.a, { auto: true })} />
              </div>
              {pending && <p role="status" className="text-xs text-muted-foreground">{t('fg.saving')}</p>}
            </div>
          )}
          {screen === 'edit' && pair && (
            <PairEditor edge={reverseEdit ? shown?.reverse : shown?.forward} other={reverseEdit ? shown?.forward : shown?.reverse} serverError={error}
              from={reverseEdit ? pair.b : pair.a} to={reverseEdit ? pair.a : pair.b} pending={pending} onCancel={back}
              onSave={(rung, ties) => void update(reverseEdit ? pair.b : pair.a, reverseEdit ? pair.a : pair.b, { rung, ties })} />
          )}
          {error && screen !== 'edit' && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
        </DialogContent>
      </Dialog>
    </>
  )
}
