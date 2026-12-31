// "Own plans" (#573): what a character wants for themselves, apart from the player. A Box under Quests for the focused character:
// one to three plans (horizon, text, next step, done when, marks, a clock for a long-term plan), the player's own Add / Edit / Done / Drop,
// the finished ones behind "Show finished". Off: one line and the way to the setting. The log of what the sensor did with the plans is in
// the Dashboard settings (`AgendaLog`). Each open plan says how long it has been open; one the Plan check found stuck asks the player
// (Done / Drop / Keep) and stays out of the story until answered.

import { useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, Check, Compass, PencilSimple, Plus, X } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useT } from '@/hooks/use-t'
import { agendaOf, AGENDA_OPEN_MAX, agendaOpen, canEditNotes, type AgendaLogLine, type AgendaPlan, type DashView } from '@/lib/dashboard'
import { ApiError, j } from '@/lib/engine'
import type { MsgKey } from '@/lib/i18n'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'
import { Box, MARK } from './dash-common'

const FIELD = 'rounded-none'
const TOUCH = 'max-md:min-h-10'
const TOUCH_ICON = 'max-md:size-10'
const SELECT = 'max-w-full text-xs data-[size=sm]:rounded-none max-md:data-[size=sm]:h-10'
const TEXT_MAX = 140
const HORIZONS = ['today', 'week', 'arc'] as const
type Horizon = (typeof HORIZONS)[number]
const HORIZON_KEY: Record<Horizon, MsgKey> = { today: 'dash.plans.today', week: 'dash.plans.week', arc: 'dash.plans.arc' }
const HORIZON_LOOK: Record<Horizon, string> = { today: MARK.warn, week: MARK.info, arc: MARK.neutral }

/** The words of an error code the route answers with; anything else is shown as the route said it. */
function useSaveError() {
  const t = useT()
  return (cause: unknown): string => {
    const code = cause instanceof ApiError ? cause.code : undefined
    if (code === 'agenda-full') return t('dash.plans.err.full')
    if (code === 'agenda-user-limit') return t('dash.plans.err.user')
    if (code === 'agenda-text') return t('dash.plans.err.text')
    if (code === 'agenda-off') return t('dash.plans.err.off')
    return t('dash.plans.err.generic', { message: cause instanceof Error ? cause.message : String(cause) })
  }
}

/** The segments of a long-term plan's clock, and "Ready" when it is full. Never colour alone: the count is said in words too. */
function PlanClock({ plan }: { plan: AgendaPlan }) {
  const t = useT()
  if (!plan.clock) return null
  const { size, filled } = plan.clock
  return (
    <span className="flex items-center gap-1.5 text-caption text-muted-foreground" data-testid="plan-clock">
      <span className="flex gap-0.5" aria-hidden="true">
        {Array.from({ length: size }, (_, i) => <span key={i} className={cn('h-2 w-3 border border-border', i < filled && 'bg-sky-500 dark:bg-sky-400')} />)}
      </span>
      {filled >= size ? t('dash.plans.ready') : t('dash.plans.clock', { filled, size })}
    </span>
  )
}

interface FormState { text: string; doneWhen: string; step: string; horizon: Horizon; about: boolean }

function PlanForm({ initial, busy, error, onSave, onCancel, aboutBlocked, label }: {
  initial: FormState
  busy: boolean
  error: string
  onSave: (f: FormState) => void
  onCancel: () => void
  /** another open plan is about the player: this one cannot be */
  aboutBlocked: boolean
  label: string
}) {
  const t = useT()
  const [f, setF] = useState(initial)
  // the form opens at the end of a list: bring it into view, or a phone user sees nothing happen
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }) }, [])
  return (
    <div ref={box} className="flex flex-col gap-1.5" data-testid="plan-form">
      {/* a small label above each field: once a field is filled its placeholder is gone, and the form must still say what each line is */}
      <label className="flex flex-col gap-0.5 text-caption text-muted-foreground">
        {label}
        <Input value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} maxLength={TEXT_MAX} placeholder={t('dash.plans.textPh')} className={cn(FIELD, 'h-7 text-xs text-foreground max-md:h-10')} />
      </label>
      <label className="flex flex-col gap-0.5 text-caption text-muted-foreground">
        {t('dash.plans.next')}
        <Input value={f.step} onChange={(e) => setF({ ...f, step: e.target.value })} maxLength={160} placeholder={t('dash.plans.stepPh')} className={cn(FIELD, 'h-7 text-xs text-foreground max-md:h-10')} />
      </label>
      <label className="flex flex-col gap-0.5 text-caption text-muted-foreground">
        {t('dash.plans.doneWhen')}
        <Input value={f.doneWhen} onChange={(e) => setF({ ...f, doneWhen: e.target.value })} maxLength={100} placeholder={t('dash.plans.doneWhenPh')} className={cn(FIELD, 'h-7 text-xs text-foreground max-md:h-10')} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Select value={f.horizon} onValueChange={(v) => setF({ ...f, horizon: v as Horizon })}>
          <SelectTrigger size="sm" className={SELECT} aria-label={t('dash.plans.horizon')}><SelectValue /></SelectTrigger>
          <SelectContent wide>
            {HORIZONS.map((h) => <SelectItem key={h} value={h}>{t(HORIZON_KEY[h])}</SelectItem>)}
          </SelectContent>
        </Select>
        <label className="flex items-center gap-2 text-xs">
          <Switch checked={f.about} disabled={aboutBlocked && !f.about} onCheckedChange={(v) => setF({ ...f, about: v })} aria-label={t('dash.plans.aboutYouSwitch')} />
          {t('dash.plans.aboutYouSwitch')}
        </label>
      </div>
      {error && <p role="alert" className="text-caption text-rose-700 dark:text-rose-300">{error}</p>}
      <div className="flex gap-2">
        <Button size="xs" className={cn(FIELD, TOUCH)} disabled={busy || !f.text.trim()} onClick={() => onSave(f)}>{busy ? t('dash.plans.saving') : t('dash.set.save')}</Button>
        <Button size="xs" variant="ghost" className={cn(FIELD, TOUCH)} onClick={onCancel}>{t('home.cancel')}</Button>
      </div>
    </div>
  )
}

/** How long an open plan has been on the Dashboard, in turns, and since which story day; null for an older engine that sends no birth. */
function PlanAge({ plan, turn }: { plan: AgendaPlan; turn: number }) {
  const t = useT()
  if (!(plan.born > 0) || !(turn >= plan.born)) return null
  const n = turn - plan.born
  return (
    <span className="block text-caption text-muted-foreground" data-testid="plan-age">
      {n === 0 ? t('dash.plans.ageNew') : t('dash.plans.age', { n })}
      {plan.bornDay ? ` · ${t('dash.plans.sinceDay', { day: plan.bornDay })}` : ''}
    </span>
  )
}

/** A stuck plan (the Plan check found it unchanged again and again): it is out of the story until the player closes, drops or keeps it. */
// (the age line right above already says how long it has been open, so the strip does not repeat the count)
function StuckAsk({ busy, onDone, onDrop, onKeep }: { busy: boolean; onDone: () => void; onDrop: () => void; onKeep: () => void }) {
  const t = useT()
  return (
    <span className={cn('flex basis-full flex-col gap-1.5 border px-2 py-1.5', MARK.warn)} role="group" aria-label={t('dash.plans.stuck')} data-testid="plan-stuck">
      <span className="text-caption">
        <span className="font-semibold">{t('dash.plans.stuck')}</span> {t('dash.plans.stuckWhy')}
      </span>
      <span className="flex flex-wrap gap-1.5">
        <Button size="xs" variant="outline" className={cn(FIELD, TOUCH)} disabled={busy} onClick={onDone}><Check aria-hidden="true" />{t('dash.plans.stuckDone')}</Button>
        <Button size="xs" variant="outline" className={cn(FIELD, TOUCH)} disabled={busy} onClick={onDrop}><X aria-hidden="true" />{t('dash.plans.stuckDrop')}</Button>
        <Button size="xs" variant="outline" className={cn(FIELD, TOUCH)} disabled={busy} onClick={onKeep}><ArrowCounterClockwise aria-hidden="true" />{t('dash.plans.stuckKeep')}</Button>
      </span>
    </span>
  )
}

function PlanRow({ plan, turn, editable, busy, answered, onEdit, onDone, onDrop, onKeep }: { plan: AgendaPlan; turn: number; editable: boolean; busy: boolean; /** the player just answered its stuck strip: hide it before the Dashboard is read again */ answered?: boolean; onEdit: () => void; onDone: () => void; onDrop: () => void; onKeep: () => void }) {
  const t = useT()
  const open = plan.status === 'open'
  const stuck = open && !!plan.stuck && !answered
  return (
    <li className={cn('flex flex-wrap gap-1.5 text-xs leading-snug', !open && 'text-muted-foreground')} data-testid="plan-row" data-horizon={plan.horizon}>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className={cn('border px-1 text-caption uppercase tracking-wide', HORIZON_LOOK[plan.horizon])}>{t(HORIZON_KEY[plan.horizon])}</span>
          {plan.origin === 'card' && <span className="border border-border px-1 text-caption uppercase tracking-wide">{t('dash.plans.card')}</span>}
          {(plan.origin === 'player' || plan.by === 'player') && <span className="border border-border px-1 text-caption uppercase tracking-wide">{t('dash.plans.yours')}</span>}
          {plan.involvesUser && <span className={cn('border px-1 text-caption uppercase tracking-wide', MARK.body)}>{t('dash.plans.aboutYou')}</span>}
          {!open && <span className="border border-border px-1 text-caption uppercase tracking-wide">{t(plan.status === 'done' ? 'dash.plans.status.done' : 'dash.plans.status.dropped')}</span>}
        </span>
        <span className={cn('mt-0.5 block break-words font-medium', !open && 'line-through')}>{plan.text}</span>
        {open && plan.step && <span className="block break-words text-muted-foreground"><span className="font-semibold text-foreground">{t('dash.plans.next')}:</span> {plan.step}</span>}
        {open && plan.doneWhen && <span className="block break-words text-muted-foreground"><span className="font-semibold text-foreground">{t('dash.plans.doneWhen')}:</span> {plan.doneWhen}</span>}
        {open && <PlanClock plan={plan} />}
        {open && <PlanAge plan={plan} turn={turn} />}
        {stuck && !editable && <span className="block text-caption text-amber-700 dark:text-amber-300">{t('dash.plans.stuck')}</span>}
      </span>
      {editable && open && (
        <span className="flex shrink-0 items-start">
          <Button variant="ghost" size="icon-xs" className={cn(FIELD, TOUCH_ICON)} disabled={busy} onClick={onDone} aria-label={t('dash.plans.markDone')} title={t('dash.plans.markDone')}><Check aria-hidden="true" /></Button>
          <Button variant="ghost" size="icon-xs" className={cn(FIELD, TOUCH_ICON)} disabled={busy} onClick={onEdit} aria-label={t('dash.note.edit')} title={t('dash.note.edit')}><PencilSimple aria-hidden="true" /></Button>
          <Button variant="ghost" size="icon-xs" className={cn(FIELD, TOUCH_ICON)} disabled={busy} onClick={onDrop} aria-label={t('dash.plans.drop')} title={t('dash.plans.drop')}><X aria-hidden="true" /></Button>
        </span>
      )}
      {/* the whole width of the row, under the icons: three buttons fit on one line on a phone */}
      {stuck && editable && <StuckAsk busy={busy} onDone={onDone} onDrop={onDrop} onKeep={onKeep} />}
    </li>
  )
}

/** The Own plans box of the focused character. `onReload` re-reads the Dashboard after a save. */
export function AgendaBox({ view, chatId, focus, onReload }: { view: DashView; chatId: string; focus: string; onReload: () => void }) {
  const t = useT()
  const saveError = useSaveError()
  const openSettings = useApp((s) => s.openDashSettings)
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [showDone, setShowDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [answered, setAnswered] = useState<string[]>([])
  const cfg = view.agendaCfg
  // an older plugin knows nothing of plans: the box is not there
  if (!cfg) return null
  const plans = agendaOf(view, focus)
  const open = agendaOpen(plans)
  const finished = plans.filter((p) => p.status !== 'open')
  const editable = canEditNotes(view) && cfg.on

  const send = async (body: Record<string, unknown>, then?: () => void, okKey: MsgKey = 'dash.plans.saved') => {
    // an answer to a stuck strip hides it at once; a failed save brings it back
    const id = typeof body.id === 'string' ? body.id : ''
    const answering = !!id && ['done', 'drop', 'keep'].includes(String(body.op)) && open.some((p) => p.id === id && p.stuck)
    if (answering) setAnswered((a) => [...a, id])
    setBusy(true)
    setError('')
    try {
      const r = await j<{ ok: boolean; error?: string }>('/dashboard/agenda', { method: 'POST', body: JSON.stringify({ chatId, name: focus, ...body }) })
      if (!r.ok) throw new Error(r.error)
      onReload()
      then?.()
      toast.success(t(okKey))
    } catch (cause) {
      if (answering) setAnswered((a) => a.filter((x) => x !== id))
      setError(saveError(cause))
    } finally {
      setBusy(false)
    }
  }
  const aboutBlocked = (except?: string) => open.some((p) => p.involvesUser && p.id !== except)
  const save = (f: FormState, id: string | 'new') => {
    const body = { text: f.text.trim(), step: f.step.trim(), doneWhen: f.doneWhen.trim(), horizon: f.horizon, involvesUser: f.about }
    void send(id === 'new' ? { op: 'add', ...body } : { op: 'edit', id, ...body }, () => setEditing(null))
  }
  const blank: FormState = { text: '', doneWhen: '', step: '', horizon: 'week', about: false }

  return (
    <Box title={t('dash.plans')} tone="people" icon={Compass} count={null} data-guide="dash.plans">
      <div className="flex flex-col gap-2" data-testid="dash-plans">
        {!cfg.on ? (
          <div className="flex flex-col items-start gap-1.5">
            <p className="text-xs text-muted-foreground">{t('dash.plans.off')}</p>
            <Button size="xs" variant="outline" className={cn(FIELD, TOUCH)} onClick={() => openSettings()}>{t('dash.plans.offOpen')}</Button>
          </div>
        ) : (
          <>
            <p className="text-caption text-muted-foreground">{t('dash.plans.hint', { name: focus })}</p>
            {open.length === 0 && editing !== 'new' && <p className="text-xs text-muted-foreground" data-testid="plans-empty">{t('dash.plans.empty', { name: focus })}</p>}
            {open.length > 0 && (
              <ul className="flex flex-col gap-2.5">
                {open.map((p) => (
                  editing === p.id ? (
                    <li key={p.id}>
                      <PlanForm initial={{ text: p.text, doneWhen: p.doneWhen, step: p.step, horizon: p.horizon, about: p.involvesUser }} busy={busy} error={error} aboutBlocked={aboutBlocked(p.id)} label={t('dash.plans.text')} onSave={(f) => save(f, p.id)} onCancel={() => { setEditing(null); setError('') }} />
                    </li>
                  ) : (
                    <PlanRow key={p.id} plan={p} turn={view.turn} editable={editable} busy={busy} answered={answered.includes(p.id)} onEdit={() => { setError(''); setEditing(p.id) }} onDone={() => { void send({ op: 'done', id: p.id }) }} onDrop={() => { void send({ op: 'drop', id: p.id }) }} onKeep={() => { void send({ op: 'keep', id: p.id }, undefined, 'dash.plans.kept') }} />
                  )
                ))}
              </ul>
            )}
            {editing === 'new' && <PlanForm initial={blank} busy={busy} error={error} aboutBlocked={aboutBlocked()} label={t('dash.plans.text')} onSave={(f) => save(f, 'new')} onCancel={() => { setEditing(null); setError('') }} />}
            {editable && editing === null && (
              <Button size="xs" variant="outline" className={cn(FIELD, TOUCH, 'self-start')} disabled={open.length >= AGENDA_OPEN_MAX} onClick={() => { setError(''); setEditing('new') }}>
                <Plus aria-hidden="true" />{t('dash.plans.add')}
              </Button>
            )}
            {editable && open.length >= AGENDA_OPEN_MAX && <p className="text-caption text-muted-foreground">{t('dash.plans.err.full')}</p>}
            {finished.length > 0 && (
              <div className="flex flex-col gap-2">
                <Button size="xs" variant="ghost" className={cn(FIELD, TOUCH, 'self-start')} aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
                  <ArrowCounterClockwise aria-hidden="true" />{showDone ? t('dash.plans.hideFinished') : t('dash.plans.showFinished', { n: finished.length })}
                </Button>
                {showDone && (
                  <ul className="flex flex-col gap-2" data-testid="plans-finished">
                    {finished.map((p) => <PlanRow key={p.id} plan={p} turn={view.turn} editable={false} busy={false} onEdit={() => {}} onDone={() => {}} onDrop={() => {}} onKeep={() => {}} />)}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Box>
  )
}

/** The lead plan as one line for the Journal box ("Wants: ..."), or null when there is none or plans are off. */
export function leadPlanText(view: DashView, name: string): string | null {
  if (!view.agendaCfg?.on) return null
  const lead = agendaOpen(agendaOf(view, name))[0]
  return lead ? lead.text : null
}

const LOG_WORD: Record<string, MsgKey> = {
  opened: 'dash.plans.log.opened', stepped: 'dash.plans.log.stepped', done: 'dash.plans.log.done', dropped: 'dash.plans.log.dropped', ticked: 'dash.plans.log.ticked',
  demoted: 'dash.plans.log.demoted', blocked: 'dash.plans.log.blocked', merged: 'dash.plans.log.merged', marked: 'dash.plans.log.marked', stuck: 'dash.plans.log.stuck',
}

/** The last lines of what the Dashboard did with the plans, newest first: the tool to judge a test chat. Shown in the settings. */
export function AgendaLog({ lines }: { lines: AgendaLogLine[] | null }) {
  const t = useT()
  if (lines === null) return <p className="px-4 pb-4 text-caption text-muted-foreground">{t('dash.plans.log.loading')}</p>
  if (lines.length === 0) return <p className="px-4 pb-4 text-caption text-muted-foreground" data-testid="plans-log-empty">{t('dash.plans.log.empty')}</p>
  return (
    <ul className="flex flex-col gap-1 px-4 pb-4 text-caption" data-testid="plans-log">
      {lines.slice(0, 60).map((l, i) => (
        <li key={i} className="break-words">
          <span className="text-muted-foreground">{t('dash.plans.log.turn', { n: l.turn })} · </span>
          <span className="font-semibold">{l.who}</span>
          {' · '}
          <span className="uppercase tracking-wide">{LOG_WORD[l.what] ? t(LOG_WORD[l.what]) : l.what}</span>
          {l.text ? `: ${l.text}` : ''}
          <span className="text-muted-foreground"> ({l.why})</span>
        </li>
      ))}
    </ul>
  )
}
