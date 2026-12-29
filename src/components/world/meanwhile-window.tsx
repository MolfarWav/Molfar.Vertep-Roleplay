// "Meanwhile" (#449) as one place: the news on its way into the scene, what happened off screen, rumours, the settings and the log.
// The same panel opens as a window from the chat's Tools, the Dashboard and the mark under a reply, and sits in the World DM sheet and
// the World page. The switch and the settings are one for all chats; the news and the events belong to this chat.
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ArrowBendUpLeft, ArrowCounterClockwise, CaretRight, Check, Hourglass, Trash } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { InfoTip } from '@/components/ui/info-tip'
import { Chip, Section } from '@/components/ui/section'
import { Segmented, SettingRow } from '@/components/ui/setting-row'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { TONES, type ToneName } from '@/components/ui/tone'
import { SoulModelPicker } from '@/components/dashboard/soul-model-picker'
import { useRelativeTime, useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import {
  actMeanwhile,
  newsComing,
  newsDue,
  refreshMeanwhile,
  runMeanwhile,
  saveMeanwhileConfig,
  showMeanwhileConfig,
  useMeanwhile,
  type MeanwhileAct,
  type MeanwhileConfig,
  type MeanwhileEvent,
  type MeanwhileNews,
  type MeanwhilePace,
  type MeanwhileRumour,
  type MeanwhileSpoilers,
  type MeanwhileState,
  type NewsStatus,
} from '@/lib/meanwhile'
import { cn } from '@/lib/utils'
import { WorldTask } from './world-task'
import { carrierLine, comingText, dueText, effectLine, logLine, newsLogLine, newsTitle, rumourLine, talkLine, wayText } from './meanwhile-text'

export type MeanwhileTab = 'now' | 'rumours' | 'settings' | 'log'

const FROM_KEY = { meanwhile: 'world.mw.from.meanwhile', helper: 'world.mw.from.helper', world: 'world.mw.from.world', sensor: 'world.mw.from.sensor', litopys: 'world.mw.from.litopys', chat: 'world.mw.from.chat', default: 'world.mw.from.default', none: 'world.mw.from.none' } as const
const STATUS_TONE: Record<NewsStatus, ToneName | undefined> = { way: 'pink', wait: 'amber', told: 'emerald', secret: 'sky', draft: undefined, gone: undefined }
const TRUTH_TONE = { true: 'emerald', twisted: 'amber', false: 'orange' } as const
const TOUCH = 'max-md:min-h-11'

/** Send the player's say, tell how it went, and offer the way back after an event left the story. */
function useAct(chatId: string) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const act = async (kind: MeanwhileAct, what: { ref?: string; id?: string }, undo = false) => {
    setBusy(true)
    try {
      if (!(await actMeanwhile(chatId, kind, what))) toast.error(t('mw.act.gone'))
      else if (kind === 'drop') toast(t('mw.toast.drop'), undo ? { action: { label: t('mw.act.undo'), onClick: () => void act('restore', what) } } : undefined)
      else toast(t(`mw.toast.${kind}` as MsgKey))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return { act, busy }
}

/** What the player can do with one piece of news. `event`: a dropped event can come back, a dropped rumour only fades. */
function NewsActions({ chatId, id, news, event }: { chatId: string; id: string; news: MeanwhileNews; event: boolean }) {
  const t = useT()
  const { act, busy } = useAct(chatId)
  if (!news.news || news.news === 'told') return null
  const button = (kind: MeanwhileAct, icon: ReactNode, look: 'default' | 'outline' | 'ghost' | 'tonal') => (
    <Button size="sm" variant={look} className={cn(TOUCH, 'max-md:flex-1')} disabled={busy} title={t(`mw.act.${kind}.hint` as MsgKey)} onClick={() => void act(kind, { ref: id }, event)} data-testid={`mw-act-${kind}`}>
      {icon}{t(`mw.act.${kind}` as MsgKey)}
    </Button>
  )
  return (
    <div className="flex flex-wrap gap-2">
      {news.mark
        ? button('back', <ArrowCounterClockwise aria-hidden="true" />, 'outline')
        : (
          <>
            {news.news === 'wait' ? button('yes', <Check aria-hidden="true" />, 'default') : button('pull', <ArrowBendUpLeft aria-hidden="true" />, 'tonal')}
            {(news.news === 'way' || news.news === 'wait' || news.news === 'draft') && button('fade', null, 'outline')}
          </>
        )}
      {button('drop', <Trash aria-hidden="true" />, 'ghost')}
    </div>
  )
}

/** The news the next replies carry: what it is, how far it got, what it waits for, and the player's say. */
export function NewsNow({ chatId, state }: { chatId: string; state: MeanwhileState }) {
  const t = useT()
  const coming = state.coming
  if (!coming) return null
  const item = newsComing(state)
  if (!item) return <p className="text-body text-muted-foreground" data-testid="mw-coming">{comingText(t, coming)}</p>
  const steps = ['made', 'way', 'told'] as const
  const of = [...state.events, ...(state.rumours ?? [])].find((x) => x.id === item.ref)
  return (
    <div className="flex flex-col gap-2" data-testid="mw-coming">
      <p className="text-body font-medium break-words">{newsTitle(t, item)}</p>
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-muted-foreground">
        {steps.map((s, i) => (
          <li key={s} aria-current={i === 1 ? 'step' : undefined} className={cn('flex items-center gap-1.5', i === 1 && ['font-medium', TONES.pink.ink])}>
            {i > 0 && <span className="h-px w-4 bg-border" aria-hidden="true" />}
            <span className={cn('size-2 rounded-full border', i < 1 ? 'border-pink-500 bg-pink-500' : i === 1 ? 'border-2 border-pink-500' : 'border-muted-foreground')} aria-hidden="true" />
            {t(i === 1 && coming.hold ? 'mw.step.waits' : `mw.step.${s}`)}
          </li>
        ))}
      </ol>
      <p className="text-caption text-muted-foreground" aria-live="polite">{comingText(t, coming)}</p>
      <NewsActions chatId={chatId} id={item.ref} news={of ?? { news: coming.hold === 'ask' ? 'wait' : 'way' }} event={item.kind === 'event'} />
    </div>
  )
}

/** A row that opens: the title and its marks closed, the facts and the actions open. */
function Row({ title, chips, faded, children, testid }: { title: string; chips: ReactNode; faded?: boolean; children: ReactNode; testid: string }) {
  return (
    <li data-testid={testid}>
      <Collapsible>
        <CollapsibleTrigger className="group flex min-h-12 w-full items-start gap-2 px-4 py-2.5 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset">
          <CaretRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-data-panel-open:rotate-90" aria-hidden="true" />
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className={cn('text-body break-words', faded && 'text-muted-foreground')}>{title}</span>
            <span className="flex flex-wrap gap-1.5">{chips}</span>
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent className="flex flex-col gap-2 px-4 pt-1 pb-3 pl-10 text-caption text-muted-foreground max-md:pl-4">{children}</CollapsibleContent>
      </Collapsible>
    </li>
  )
}

function StatusChip({ news }: { news?: NewsStatus }) {
  const t = useT()
  return news ? <Chip tone={STATUS_TONE[news]}>{t(`mw.st.${news}`)}</Chip> : null
}

export function EventRow({ chatId, e }: { chatId: string; e: MeanwhileEvent }) {
  const t = useT()
  const place = [...(e.who ?? []), e.where].filter(Boolean).join(' · ')
  const title = e.what ?? (e.who ? [e.who.join(', '), e.where].filter(Boolean).join(': ') : t('mw.event.some'))
  const facts = [e.what ? place : '', e.witnesses?.length ? t('mw.event.seen', { who: e.witnesses.join(', ') }) : '', t(`mw.vis.${e.visibility}`)].filter(Boolean)
  return (
    <Row title={title} testid="mw-event" faded={e.news === 'gone'} chips={(
      <>
        <StatusChip news={e.news} />
        {e.step && e.steps ? <Chip>{t(`mw.stage.${Math.min(3, e.step)}` as MsgKey, { n: e.step, of: e.steps })}</Chip> : null}
        {e.when ? <Chip>{e.when}</Chip> : null}
      </>
    )}>
      <p className="break-words">{facts.join(' · ')}</p>
      {(e.effects ?? []).map((f) => effectLine(t, f)).filter(Boolean).map((line) => <p key={line} className="break-words" data-testid="mw-effect">→ {line}</p>)}
      {e.told && <p>{t('mw.told', { way: wayText(t, e.told) })}</p>}
      <NewsActions chatId={chatId} id={e.id} news={e} event />
    </Row>
  )
}

function RumourRow({ chatId, r }: { chatId: string; r: MeanwhileRumour }) {
  const t = useT()
  const faded = r.status === 'faded'
  // those who heard it in a group or at a place stand on that line
  const hops = r.carriers?.slice(1).filter((c) => !c.via)
  return (
    <Row title={rumourLine(t, r)} testid="mw-rumour" faded={faded} chips={(
      <>
        {faded ? <Chip>{t('world.mw.rumour.faded')}</Chip> : <StatusChip news={r.news} />}
        {r.truth && <Chip tone={TRUTH_TONE[r.truth]}>{t(`world.mw.rumour.truth.${r.truth}` as MsgKey)}</Chip>}
        <Chip>{t('mw.heard', { n: r.heard })}</Chip>
      </>
    )}>
      {r.source && <p>{t('world.mw.rumour.from', { who: r.source })}</p>}
      {!!r.circles?.length && !r.talk && <p data-testid="mw-talk">{t('mw.talk.in', { names: r.circles.join(', ') })}</p>}
      {!!r.talk?.length && (
        <ul className="flex flex-col gap-1.5" data-testid="mw-talk">
          {r.talk.map((x) => <li key={x.name} className="border-l-2 border-violet-500/50 pl-2 break-words">{talkLine(t, x, r.text)}</li>)}
        </ul>
      )}
      {!!hops?.length && (
        <ul className="flex flex-col gap-1.5" data-testid="mw-carriers">
          {/* the teller is the "from" line above: the chain starts at the first hop */}
          {hops.map((c, i) => <li key={i} className="border-l-2 border-pink-500/40 pl-2 break-words">{carrierLine(t, c, r.text)}</li>)}
        </ul>
      )}
      {r.told && <p>{t('mw.told', { way: wayText(t, r.told) })}</p>}
      {!faded && <NewsActions chatId={chatId} id={r.id} news={r} event={false} />}
    </Row>
  )
}

const Rows = ({ children }: { children: ReactNode }) => <ul className="divide-y divide-border">{children}</ul>
const Empty = ({ children }: { children: ReactNode }) => <p className="px-4 py-3 text-body text-muted-foreground">{children}</p>

/** A list that starts short: a long story has dozens of events. */
function Long<X>({ items, first = 12, row }: { items: X[]; first?: number; row: (x: X) => ReactNode }) {
  const t = useT()
  const [n, setN] = useState(first)
  return (
    <>
      <Rows>{items.slice(0, n).map(row)}</Rows>
      {items.length > n && <Button variant="ghost" className={cn('m-2 self-start', TOUCH)} onClick={() => setN(n + 30)}>{t('mw.more', { n: items.length - n })}</Button>}
    </>
  )
}

function NowTab({ chatId, state }: { chatId: string; state: MeanwhileState }) {
  const t = useT()
  return (
    <>
      {state.coming && (
        <Section variant="tinted" tone="pink" icon={Hourglass} id="mw-coming" title={t('mw.coming')}>
          <div className="px-4 py-3"><NewsNow chatId={chatId} state={state} /></div>
        </Section>
      )}
      <Section title={t('world.mw.events')} aside={t('world.mw.events.count', { n: state.events.length })}>
        <Card className="gap-0 py-0" data-testid="mw-events">
          {state.events.length ? <Long items={state.events} row={(e) => <EventRow key={e.id} chatId={chatId} e={e} />} /> : <Empty>{t('world.mw.events.empty')} {dueText(t, state.due, state.config.clockHours)}</Empty>}
        </Card>
      </Section>
      {!!state.where?.length && (
        <Section title={t('mw.where')}>
          <Card className="gap-1.5 px-4 py-3" data-testid="mw-where">
            {state.where.map((w) => <p key={w.who} className="text-body break-words"><span className="font-medium">{w.who}</span> · {w.place}</p>)}
          </Card>
        </Section>
      )}
    </>
  )
}

function RumoursTab({ chatId, state, onSettings }: { chatId: string; state: MeanwhileState; onSettings: () => void }) {
  const t = useT()
  const rumours = state.rumours ?? []
  const on = state.config.rumours !== false
  return (
    <Card className="gap-0 py-0" data-testid="mw-rumours">
      {!on && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3 last:border-b-0">
          <p className="min-w-0 flex-1 text-body text-muted-foreground">{t('mw.rumours.off')}</p>
          <Button variant="outline" size="sm" className={TOUCH} onClick={onSettings}>{t('mw.rumours.toSettings')}</Button>
        </div>
      )}
      {state.config.spoilers === 'none' ? <Empty>{t('mw.rumours.hidden')}</Empty>
        : rumours.length ? <Long items={rumours} row={(r) => <RumourRow key={r.id} chatId={chatId} r={r} />} />
        : on ? <Empty>{t('world.mw.rumours.empty')}</Empty> : null}
    </Card>
  )
}

function SettingsTab({ chatId, state, save }: { chatId: string; state: MeanwhileState; save: (patch: Partial<MeanwhileConfig>) => void }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const cfg = state.config
  const now = async () => {
    setBusy(true)
    try {
      const r = await runMeanwhile(chatId, true)
      if (r.ok) toast(r.kept ? t('world.mw.done', { n: r.kept }) : t('world.mw.doneNone'))
      else toast.error(t('world.mw.notRun', { why: t(`world.mw.why.${r.reason ?? 'error'}` as MsgKey) }))
      await refreshMeanwhile(chatId, true)
    } finally {
      setBusy(false)
    }
  }
  // an older plugin has no such field: no row
  const flag = (key: 'effects' | 'plans' | 'meetings' | 'agreements' | 'rumours' | 'rumourCircles' | 'newsAsk', label: MsgKey, info: MsgKey, more: { status?: string; off?: boolean } = {}) => cfg[key] !== undefined && (
    <SettingRow label={t(label)} info={t(info)} {...more}>
      <Switch checked={cfg[key]} disabled={more.off} onCheckedChange={(v) => save({ [key]: v })} aria-label={t(label)} data-testid={`mw-${key}-switch`} />
    </SettingRow>
  )
  return (
    <>
      <Section title={t('mw.set.happens')}>
        <Card variant="rows">
          {flag('effects', 'world.mw.effects.switch', 'world.mw.effects.switch.hint')}
          {flag('plans', 'world.mw.plans.switch', 'world.mw.plans.switch.hint', { status: cfg.plans && state.ownPlans === false ? t('world.mw.plans.needs') : undefined })}
          {flag('meetings', 'world.mw.meet.switch', 'world.mw.meet.switch.hint')}
          {flag('agreements', 'world.mw.agree.switch', 'world.mw.agree.switch.hint', { status: cfg.agreements && state.agreements ? t('world.mw.agree.open', { n: state.agreements }) : undefined })}
        </Card>
      </Section>
      <Section title={t('mw.set.reaches')}>
        <Card variant="rows">
          {cfg.news !== undefined && (
            <SettingRow label={t('mw.pace')} info={t('mw.pace.hint')}>
              <Segmented<MeanwhilePace> label={t('mw.pace')} value={cfg.news} onChange={(v) => save({ news: v })}
                options={[{ id: 'never', label: t('mw.pace.never') }, { id: 'rare', label: t('mw.pace.rare') }, { id: 'usual', label: t('mw.pace.usual') }]} />
            </SettingRow>
          )}
          {flag('newsAsk', 'mw.ask', 'mw.ask.hint', { off: cfg.news === 'never' })}
          {flag('rumours', 'world.mw.rumours.switch', 'world.mw.rumours.switch.hint')}
          {flag('rumourCircles', 'mw.circles', 'mw.circles.hint', {
            off: cfg.rumours === false,
            status: cfg.rumours !== false && state.circles ? (state.circles.groups + state.circles.places ? t('mw.circles.known', { g: state.circles.groups, p: state.circles.places }) : t('mw.circles.none')) : undefined,
          })}
        </Card>
      </Section>
      <Section title={t('mw.set.model')}>
        <Card variant="rows">
          <SettingRow label={t('world.mw.modelRow')} info={t('world.mw.modelRow.hint')}>
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-2" data-testid="mw-model-field">
              <span className="min-w-0 break-all font-mono text-caption">{cfg.model || t('world.mw.modelFollow')}</span>
              <SoulModelPicker label={t('dash.set.chooseModel')} onPick={(ref) => save({ model: ref })} />
              {cfg.model && <Button size="sm" variant="ghost" className="max-md:h-10" onClick={() => save({ model: '' })} data-testid="mw-model-clear">{t('world.mw.modelClear')}</Button>}
            </div>
          </SettingRow>
          <div className="flex flex-col gap-2 px-4 py-3" data-testid="mw-status">
            <p className="text-caption text-muted-foreground" aria-live="polite" data-testid="mw-due">{dueText(t, state.due, cfg.clockHours)}</p>
            <p className="text-caption text-muted-foreground" data-testid="mw-model">
              {state.model.model ? t('world.mw.model', { model: state.model.model, from: t(FROM_KEY[state.model.from]) }) : t('world.mw.model.none')}
            </p>
            <Button variant="outline" className="w-full max-md:h-11" onClick={() => void now()} disabled={busy} data-testid="mw-now">
              {busy ? t('world.mw.running') : t('world.mw.now')}
            </Button>
          </div>
        </Card>
      </Section>
    </>
  )
}

/** Passes and news in one list, newest first. */
function LogTab({ chatId, state }: { chatId: string; state: MeanwhileState }) {
  const t = useT()
  const relativeTime = useRelativeTime()
  const { act, busy } = useAct(chatId)
  const gone = new Set((state.removed ?? []).map((x) => x.id))
  const lines = [
    ...state.log.map((l) => ({ at: l.at, text: logLine(t, l, state.config.spoilers), pass: l, back: '' })),
    ...(state.newsLog ?? []).map((l) => {
      const back = l.kind === 'drop' && gone.has(l.ref) ? l.ref : ''
      // dropped twice: only the newest line takes it back
      if (back) gone.delete(back)
      return { at: l.at, text: newsLogLine(t, l), pass: null, back }
    }),
  ].sort((a, b) => b.at - a.at)
  return (
    <Card className="gap-0 py-0" data-testid="mw-log">
      {!lines.length && <Empty>{t('world.mw.log.empty')}</Empty>}
      {lines.length > 0 && (
        <Long items={lines} first={30} row={(l) => (
          <li key={`${l.at}${l.text}`} className="flex flex-col gap-1.5 px-4 py-2.5 text-caption">
            <p className="break-words">{l.text} <span className="text-muted-foreground">· {relativeTime(l.at)}</span></p>
            {l.back && <Button size="sm" variant="outline" className={cn('self-start', TOUCH)} disabled={busy} onClick={() => void act('restore', { ref: l.back })}><ArrowCounterClockwise aria-hidden="true" />{t('mw.act.restore')}</Button>}
            {l.pass?.doubleIds?.map((id, i) => (
              <Button key={id} size="sm" variant="outline" className={cn('self-start', TOUCH)} disabled={busy} title={t('mw.act.apart.hint')} onClick={() => void act('apart', { id })} data-testid="mw-act-apart">
                {t('mw.act.apart', { name: l.pass?.doubles?.[i] ?? id })}
              </Button>
            ))}
          </li>
        )} />
      )}
    </Card>
  )
}

/** The whole of Meanwhile for one chat: the switch, what may be shown, and the four tabs. */
export function MeanwhilePanel({ chatId, first = 'now' }: { chatId: string; first?: MeanwhileTab }) {
  const t = useT()
  const [tab, setTab] = useState<MeanwhileTab>(first)
  const state = useMeanwhile(chatId)
  if (!state) return <p className="p-4 text-body text-muted-foreground" aria-live="polite">{t(state === null ? 'mw.noPlugin' : 'mw.loading')}</p>
  const cfg = state.config
  const save = async (patch: Partial<MeanwhileConfig>) => {
    showMeanwhileConfig(chatId, patch)
    try {
      await saveMeanwhileConfig(patch)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
    await refreshMeanwhile(chatId, true)
  }
  const news = newsDue(state)
  const tabs: [MeanwhileTab, string, ReactNode][] = [
    ['now', t('mw.tab.now'), <NowTab key="now" chatId={chatId} state={state} />],
    ...(state.rumours ? [['rumours', t('world.mw.rumours'), <RumoursTab key="rumours" chatId={chatId} state={state} onSettings={() => setTab('settings')} />] as [MeanwhileTab, string, ReactNode]] : []),
    ['settings', t('mw.tab.settings'), <SettingsTab key="settings" chatId={chatId} state={state} save={(p) => void save(p)} />],
    ['log', t('world.mw.log'), <LogTab key="log" chatId={chatId} state={state} />],
  ]
  return (
    <div className="flex min-w-0 flex-col" data-testid="mw-panel">
      <SettingRow label={t('world.mw.switch')} info={t('world.mw.hint')}>
        <Switch checked={cfg.enabled} onCheckedChange={(v) => void save({ enabled: v })} aria-label={t('world.mw.switch')} data-testid="mw-switch" />
      </SettingRow>
      {!cfg.enabled && <p className="px-4 pb-4 text-body text-muted-foreground">{t('world.mw.hint')}</p>}
      {cfg.enabled && (
        <Tabs value={tab} onValueChange={(v) => setTab(v as MeanwhileTab)} className="gap-0">
          <TabsList variant="line" className="w-full gap-0 rounded-none border-b border-border p-0 group-data-horizontal/tabs:h-11">
            {tabs.map(([id, label]) => (
              <TabsTrigger key={id} value={id} className="rounded-none after:bg-pink-500 group-data-horizontal/tabs:after:bottom-0" data-testid={`mw-tab-${id}`}>
                {label}
                {id === 'now' && news && <span className="size-2 rounded-full bg-pink-500" role="img" aria-label={t('mw.news.some')} />}
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.map(([id, , node]) => (
            <TabsContent key={id} value={id} className="flex min-w-0 flex-col gap-4 p-4 max-md:px-3">
              {id !== 'settings' && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="flex items-center gap-0.5 text-caption text-muted-foreground">
                    {t('world.mw.spoilers')}
                    <InfoTip label={t('ui.info', { label: t('world.mw.spoilers') })} className="size-8 max-md:size-10">{t('world.mw.spoilers.hint')}</InfoTip>
                  </span>
                  <Segmented<MeanwhileSpoilers>
                    label={t('world.mw.spoilers')}
                    value={cfg.spoilers}
                    options={[{ id: 'none', label: t('world.mw.sp.none') }, { id: 'hints', label: t('world.mw.sp.hints') }, { id: 'all', label: t('world.mw.sp.all') }]}
                    onChange={(v) => void save({ spoilers: v })}
                  />
                </div>
              )}
              {node}
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  )
}

/** The same panel behind a tile: in the World DM sheet and on the World page. Nothing in an app without the plugin. */
export function MeanwhileTask({ chatId, className }: { chatId: string; className?: string }) {
  const t = useT()
  const state = useMeanwhile(chatId)
  if (!state) return null
  const news = newsComing(state)
  const summary = !state.config.enabled ? t('world.sum.off') : news ? newsTitle(t, news) : t('world.mw.events.count', { n: state.events.length })
  return (
    <WorldTask title={t('world.mw.title')} icon={Hourglass} tone="pink" summary={summary} testid="world-meanwhile" className={className} showTitle>
      <MeanwhilePanel chatId={chatId} />
    </WorldTask>
  )
}

export function MeanwhileWindow({ chatId, open, onOpenChange, first }: { chatId: string; open: boolean; onOpenChange: (open: boolean) => void; first?: MeanwhileTab }) {
  const t = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(760px,92dvh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl max-md:h-dvh max-md:max-h-dvh max-md:max-w-none max-md:rounded-none" data-testid="mw-window">
        <DialogHeader className="shrink-0 border-b border-border p-4 pr-28 max-md:pr-14">
          <DialogTitle className="flex items-center gap-2"><Hourglass className={cn('size-4 shrink-0', TONES.pink.ink)} aria-hidden="true" />{t('world.mw.title')}</DialogTitle>
          <DialogDescription className="sr-only">{t('mw.lead')}</DialogDescription>
        </DialogHeader>
        {open && <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain"><MeanwhilePanel chatId={chatId} first={first} /></div>}
      </DialogContent>
    </Dialog>
  )
}
