// "Meanwhile" (#449, M1b): the chat's World DM card for life off screen. The switch (one for all chats), what the panel may show,
// when the next pass runs and with which model, "Run a pass now", the events so far and the log of every pass (when, why, how many
// events the model offered and the rules kept, why one was dropped). Everything a tester needs to see what the pass did and why.
// The events are what the story's people did; the player's character never knows them. Under "Nothing" and "Hints" the text stays hidden.
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Hourglass } from '@phosphor-icons/react'
import { WorldTask } from './world-task'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Fold } from '@/components/ui/fold'
import { Section } from '@/components/ui/section'
import { Segmented, SettingRow } from '@/components/ui/setting-row'
import { Switch } from '@/components/ui/switch'
import { SoulModelPicker } from '@/components/dashboard/soul-model-picker'
import { useRelativeTime, useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'
import type { MsgKey } from '@/lib/i18n'
import {
  loadMeanwhile,
  runMeanwhile,
  saveMeanwhileConfig,
  useMeanwhileLive,
  type MeanwhileEffect,
  type MeanwhileEvent,
  type MeanwhileLogEntry,
  type MeanwhileMeetLog,
  type MeanwhilePlanLog,
  type MeanwhileRumour,
  type MeanwhileRumourLog,
  type MeanwhileSpoilers,
  type MeanwhileState,
} from '@/lib/meanwhile'

type T = ReturnType<typeof useT>

/** One event as the panel's spoiler setting allows: who, where and when always; the text only under "Everything". */
export function eventLine(t: T, e: MeanwhileEvent): string {
  const vis = t(`world.mw.vis.${e.visibility}` as MsgKey)
  if (e.what) return `${e.what} (${[...(e.who ?? []), e.where, e.when].filter(Boolean).join(', ')}) · ${vis}`
  if (!e.who) return t('world.mw.event.none', { vis })
  return t('world.mw.event.hint', { who: e.who.join(', '), where: [e.where, e.when].filter(Boolean).join(', ') || '…', vis })
}

/** One thing an event changed, in words, and whether it was counted already. "" for a kind this app does not know. */
export function effectLine(t: T, f: MeanwhileEffect): string {
  const said = f.type === 'front_clock' ? t('world.mw.fx.front', { front: f.front ?? '' })
    : f.type === 'relation' && f.change ? t(`world.mw.fx.${f.change}` as MsgKey, { a: f.a ?? '', b: f.b ?? '' })
    : f.type === 'npc_moved' ? t('world.mw.fx.moved', { who: f.who ?? '', to: f.to ?? '' })
    : f.type === 'injury_healed' ? t('world.mw.fx.healed', { who: f.who ?? '' })
    : f.type === 'mood' ? t('world.mw.fx.mood', { who: f.who ?? '', mood: f.mood ?? '' })
    : f.type === 'item_moved' ? t('world.mw.fx.item', { item: f.item ?? '', to: f.to ?? '' })
    : f.type === 'plan' ? t(f.outcome === 'snag' ? 'world.mw.fx.planSnag' : 'world.mw.fx.plan', { who: f.who ?? '' }) + (f.next ? ` ${t('world.mw.fx.next', { next: f.next })}` : '')
    : ''
  return said && f.done === false ? `${said} · ${t('world.mw.fx.waiting')}` : said
}

/** The own plan a pass picked: who, the roll and how it went. */
export function planLogLine(t: T, p: MeanwhilePlanLog): string {
  const how = t(`world.mw.pl.${p.outcome}` as MsgKey)
  const line = p.who ? t('world.mw.pl.line', { who: p.who, got: p.got, how }) : t('world.mw.pl.lineNoName', { got: p.got, how })
  return [line, p.text ? `(${p.text})` : '', p.written ? '' : t('world.mw.pl.missing')].filter(Boolean).join(' ')
}

/** Two absent people at one place: who, the roll and whether they met. */
export function meetLogLine(t: T, m: MeanwhileMeetLog): string {
  const how = t(m.met ? 'world.mw.meet.met' : 'world.mw.meet.missed', { need: m.need })
  const line = m.a && m.b ? t('world.mw.meet.line', { a: m.a, b: m.b, place: m.place ?? '', got: m.got, how }) : t('world.mw.meet.lineNoName', { got: m.got, how })
  return m.written ? line : `${line} ${t('world.mw.meet.missing')}`
}

/** The rolls of one pass as a short sentence: "Rumours: spread Ada 12/45 hit, twist 50/30 miss, born r1". Under "Everything" every roll and what was left out; else the first four. */
export function rumourLogLine(t: T, r: MeanwhileRumourLog, spoilers: MeanwhileSpoilers = 'hints'): string {
  const all = spoilers === 'all'
  const rolls = r.rolls.filter((o) => o.kind !== 'truth' || o.truth)
  const shown = all ? rolls : rolls.slice(0, 4)
  const parts = shown.map((o) => {
    const kind = t(`world.mw.rl.${o.kind}` as MsgKey)
    if (o.kind === 'truth') return t('world.mw.rl.truth', { word: t(`world.mw.rumour.truth.${o.truth}` as MsgKey), got: o.got })
    const base = `${kind}${o.who ? ` ${o.who}` : ''} ${o.got}/${o.need} ${t(o.hit ? 'world.mw.rl.hit' : 'world.mw.rl.miss')}`
    return o.none ? `${base} (${t('world.mw.rl.nobody')})` : base
  })
  if (shown.length < rolls.length) parts.push(t('world.mw.rl.more', { n: rolls.length - shown.length }))
  if (r.born) parts.push(t('world.mw.rl.born', { id: r.born }))
  if (!parts.length && !r.notes?.length) return ''
  const line = t('world.mw.rl.line', { rolls: parts.join(', ') })
  return all && r.notes?.length ? `${line} ${t('world.mw.rl.notes', { notes: r.notes.join('; ') })}` : line
}

/** One pass of the log: why it ran, how many events the model offered and the rules kept, why the rest went, or the error. With `spoilers` the rumour rolls follow. */
export function logLine(t: T, l: MeanwhileLogEntry, spoilers?: MeanwhileSpoilers): string {
  const why = t(`world.mw.reason.${l.reason}` as MsgKey)
  if (l.error) return t('world.mw.log.failed', { why, error: l.error })
  const base = t('world.mw.log.line', { why, kept: l.kept, offered: l.offered })
  const line = l.dropped.length ? `${base} ${t('world.mw.log.dropped', { reasons: l.dropped.join('; ') })}` : base
  const told = l.doubles?.length ? `${line} ${t('world.mw.log.doubles', { names: l.doubles.join(', ') })}` : line
  const undone = l.undone ? `${told} ${t('world.mw.log.undone')}` : told
  const rum = spoilers && l.rumours ? rumourLogLine(t, l.rumours, spoilers) : ''
  const own = spoilers && l.plan ? planLogLine(t, l.plan) : ''
  const met = spoilers && l.meet ? meetLogLine(t, l.meet) : ''
  return [undone, own, met, rum].filter(Boolean).join(' ')
}

/** The closed fold's summary: how many go round and how many heard, "None yet", or "Off" when the switch is off. */
export function rumoursSummary(t: T, rumours: MeanwhileRumour[], on: boolean): string {
  if (!on) return t('world.mw.rumours.off')
  const live = rumours.filter((r) => r.status === 'active')
  if (!live.length) return t('world.mw.rumours.none')
  return t('world.mw.rumours.summary', { n: live.length, m: live.reduce((a, r) => a + r.heard, 0) })
}

/** The first line of a rumour row: the words under "Everything", else who it is about and how many heard it. */
export function rumourLine(t: T, r: MeanwhileRumour): string {
  if (r.text) return r.text
  return r.about ? t('world.mw.rumour.hint', { about: r.about, n: r.heard }) : t('world.mw.rumour.hintNoName', { n: r.heard })
}

/** One carrier under "Everything": who told whom, and the version they heard. A version that is the words above is not said again. */
export function carrierLine(t: T, c: { who: string; from: string; text: string }, said?: string): string {
  if (c.text === said) return c.from ? t('world.mw.rumour.carrierSame', { from: c.from, who: c.who }) : c.who
  return c.from ? t('world.mw.rumour.carrier', { from: c.from, who: c.who, text: c.text }) : t('world.mw.rumour.carrier0', { who: c.who, text: c.text })
}

const TRUTH_TONE = {
  true: 'text-emerald-700 dark:text-emerald-400',
  twisted: 'text-amber-700 dark:text-amber-400',
  false: 'text-rose-700 dark:text-rose-400',
} as const

function RumourRow({ r }: { r: MeanwhileRumour }) {
  const t = useT()
  const faded = r.status === 'faded'
  return (
    <li className={cn('flex min-w-0 flex-col gap-1 break-words border-b border-border pb-2 last:border-b-0 last:pb-0', faded ? 'text-muted-foreground' : 'text-foreground')} data-testid="mw-rumour">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-0 break-words">{rumourLine(t, r)}</span>
        {r.truth && <Badge variant="outline" className={cn('h-auto py-0.5', TRUTH_TONE[r.truth])} data-testid="mw-rumour-truth">{t(`world.mw.rumour.truth.${r.truth}` as MsgKey)}</Badge>}
        {faded && <Badge variant="outline" className="h-auto py-0.5 text-muted-foreground">{t('world.mw.rumour.faded')}</Badge>}
      </div>
      {r.source && <span className="text-muted-foreground">{t('world.mw.rumour.from', { who: r.source })}</span>}
      {r.carriers && r.carriers.length > 1 && (
        <ul className="flex flex-col gap-0.5 text-muted-foreground" data-testid="mw-carriers">
          {/* the teller is the "from" line above: the chain starts at the first hop */}
          {r.carriers.slice(1).map((c, i) => <li key={i} className="break-words">{carrierLine(t, c, r.text)}</li>)}
        </ul>
      )}
    </li>
  )
}

/** What the next pass waits for, in words. */
export function dueText(t: T, due: MeanwhileState['due'], hours: number): string {
  if (due.reason === 'clock') return t('world.mw.due.clock', { span: Math.max(1, Math.round(due.spanMinutes / 60)) })
  if (due.reason === 'few') return t('world.mw.due.few', { n: due.replies })
  if (due.reason === 'quiet') return t('world.mw.due.quiet', { h: hours })
  return t(`world.mw.due.${due.reason}` as MsgKey)
}

const FROM_KEY = { meanwhile: 'world.mw.from.meanwhile', world: 'world.mw.from.world', sensor: 'world.mw.from.sensor', litopys: 'world.mw.from.litopys', chat: 'world.mw.from.chat', default: 'world.mw.from.default', none: 'world.mw.from.none' } as const

export function MeanwhileCard({ chatId, asTask }: { chatId: string; asTask?: boolean }) {
  const t = useT()
  const relativeTime = useRelativeTime()
  const [state, setState] = useState<MeanwhileState | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const stamp = useMeanwhileLive((s) => s.stamp)
  const load = useCallback(() => {
    loadMeanwhile(chatId).then(setState).catch(() => setState(null))
  }, [chatId])
  useEffect(() => { load() }, [load, stamp])

  // the plugin is missing (an older app) or still loading: no card
  if (!state) return null
  const cfg = state.config
  const save = async (patch: Parameters<typeof saveMeanwhileConfig>[0]) => {
    try {
      await saveMeanwhileConfig(patch)
      load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }
  const now = async () => {
    setBusy(true)
    try {
      const r = await runMeanwhile(chatId, true)
      if (r.ok) toast(r.kept ? t('world.mw.done', { n: r.kept }) : t('world.mw.doneNone'))
      else toast.error(t('world.mw.notRun', { why: t(`world.mw.why.${r.reason ?? 'error'}` as MsgKey) }))
      load()
    } finally {
      setBusy(false)
    }
  }
  const events = state.events
  const log = state.log
  // an older plugin has no rumours: no switch, no fold
  const hasRumours = state.rumours !== undefined
  const rumours = state.rumours ?? []
  const rumoursOn = cfg.rumours !== false
  const model = state.model.model ? t('world.mw.model', { model: state.model.model, from: t(FROM_KEY[state.model.from]) }) : t('world.mw.model.none')
  const card = (
    <Section variant="tinted" tone="pink" icon={Hourglass} id="meanwhile" title={t('world.mw.title')}>
      <SettingRow label={t('world.mw.switch')} info={t('world.mw.hint')}>
        <Switch checked={cfg.enabled} onCheckedChange={(v) => void save({ enabled: v })} aria-label={t('world.mw.switch')} data-testid="mw-switch" />
      </SettingRow>
      {cfg.enabled && (
        <>
          <SettingRow label={t('world.mw.spoilers')} info={t('world.mw.spoilers.hint')}>
            <Segmented<MeanwhileSpoilers>
              label={t('world.mw.spoilers')}
              value={cfg.spoilers}
              options={[{ id: 'none', label: t('world.mw.sp.none') }, { id: 'hints', label: t('world.mw.sp.hints') }, { id: 'all', label: t('world.mw.sp.all') }]}
              onChange={(v) => void save({ spoilers: v })}
            />
          </SettingRow>
          {hasRumours && (
            <SettingRow label={t('world.mw.rumours.switch')} info={t('world.mw.rumours.switch.hint')}>
              <Switch checked={rumoursOn} onCheckedChange={(v) => void save({ rumours: v })} aria-label={t('world.mw.rumours.switch')} data-testid="mw-rumours-switch" />
            </SettingRow>
          )}
          {cfg.effects !== undefined && (
            <SettingRow label={t('world.mw.effects.switch')} info={t('world.mw.effects.switch.hint')}>
              <Switch checked={cfg.effects} onCheckedChange={(v) => void save({ effects: v })} aria-label={t('world.mw.effects.switch')} data-testid="mw-effects-switch" />
            </SettingRow>
          )}
          {cfg.plans !== undefined && (
            <SettingRow label={t('world.mw.plans.switch')} info={t('world.mw.plans.switch.hint')} status={cfg.plans && state.ownPlans === false ? t('world.mw.plans.needs') : undefined}>
              <Switch checked={cfg.plans} onCheckedChange={(v) => void save({ plans: v })} aria-label={t('world.mw.plans.switch')} data-testid="mw-plans-switch" />
            </SettingRow>
          )}
          {cfg.meetings !== undefined && (
            <SettingRow label={t('world.mw.meet.switch')} info={t('world.mw.meet.switch.hint')}>
              <Switch checked={cfg.meetings} onCheckedChange={(v) => void save({ meetings: v })} aria-label={t('world.mw.meet.switch')} data-testid="mw-meetings-switch" />
            </SettingRow>
          )}
          {cfg.agreements !== undefined && (
            <SettingRow label={t('world.mw.agree.switch')} info={t('world.mw.agree.switch.hint')} status={cfg.agreements && state.agreements ? t('world.mw.agree.open', { n: state.agreements }) : undefined}>
              <Switch checked={cfg.agreements} onCheckedChange={(v) => void save({ agreements: v })} aria-label={t('world.mw.agree.switch')} data-testid="mw-agreements-switch" />
            </SettingRow>
          )}
          <SettingRow label={t('world.mw.modelRow')} info={t('world.mw.modelRow.hint')}>
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-2" data-testid="mw-model-field">
              <span className="min-w-0 break-all font-mono text-caption">{cfg.model || t('world.mw.modelFollow')}</span>
              <SoulModelPicker label={t('dash.set.chooseModel')} onPick={(ref) => void save({ model: ref })} />
              {cfg.model && <Button size="sm" variant="ghost" className="max-md:h-10" onClick={() => void save({ model: '' })} data-testid="mw-model-clear">{t('world.mw.modelClear')}</Button>}
            </div>
          </SettingRow>
          <div className="flex flex-col gap-2 px-4 py-3" data-testid="mw-status">
            <p className="text-caption text-muted-foreground" aria-live="polite" data-testid="mw-due">{dueText(t, state.due, cfg.clockHours)}</p>
            <p className="text-caption text-muted-foreground" data-testid="mw-model">{model}</p>
            <Button variant="outline" className="w-full max-md:h-11" onClick={() => void now()} disabled={busy} data-testid="mw-now">
              {busy ? t('world.mw.running') : t('world.mw.now')}
            </Button>
          </div>
          <div data-testid="mw-events">
            <Fold id="mw-events" title={t('world.mw.events')} summary={t('world.mw.events.count', { n: events.length })} flat>
              <div className="flex flex-col gap-1 px-4 py-2">
                {events.length === 0 && <p className="text-caption text-muted-foreground">{t('world.mw.events.empty')}</p>}
                {events.length > 0 && (
                  <ul className="flex flex-col gap-1.5 text-caption">
                    {events.slice(0, 30).map((e) => (
                      <li key={e.id} className="break-words text-foreground">
                        {eventLine(t, e)}
                        {(e.effects ?? []).map((f) => effectLine(t, f)).filter(Boolean).map((line, i) => (
                          <span key={i} className="block pl-3 text-muted-foreground" data-testid="mw-effect">→ {line}</span>
                        ))}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Fold>
          </div>
          {hasRumours && cfg.spoilers !== 'none' && (
            <div data-testid="mw-rumours">
              <Fold id="mw-rumours" title={t('world.mw.rumours')} summary={rumoursSummary(t, rumours, rumoursOn)} flat>
                <div className="flex flex-col gap-1 px-4 py-2">
                  {rumours.length === 0 && <p className="text-caption text-muted-foreground">{t('world.mw.rumours.empty')}</p>}
                  {rumours.length > 0 && (
                    <ul className="flex flex-col gap-2 text-caption">
                      {rumours.slice(0, 30).map((r) => <RumourRow key={r.id} r={r} />)}
                    </ul>
                  )}
                </div>
              </Fold>
            </div>
          )}
          <div data-testid="mw-log">
            <Fold id="mw-log" title={t('world.mw.log')} summary={log.length ? logLine(t, log[0]!) : t('world.mw.log.empty')} flat>
              <div className="flex flex-col gap-1 px-4 py-2">
                {log.length === 0 && <p className="text-caption text-muted-foreground">{t('world.mw.log.empty')}</p>}
                {log.length > 0 && (
                  <ul className="flex flex-col gap-1.5 text-caption">
                    {log.slice(0, 30).map((l) => (
                      <li key={l.at} className="break-words text-foreground">
                        {logLine(t, l, cfg.spoilers)} <span className="text-muted-foreground">· {relativeTime(l.at)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Fold>
          </div>
        </>
      )}
    </Section>
  )
  return asTask ? (
    <WorldTask title={t('world.mw.title')} icon={Hourglass} tone="pink" summary={t(cfg.enabled ? 'world.sum.on' : 'world.sum.off')}>
      {card}
    </WorldTask>
  ) : card
}
