// The DM's plans as lists the player can write: the fronts (factions, threats, powers, each with a clock) and the events
// deck. They sit behind the World book's Fronts and Events chips, for a chat and for a saved world (Molfar.Vertep#569).
// In a chat they are the DM's secrets, so the list waits behind "Show" once per session, like the cast deck; in a saved
// world the player is the author and they open at once.

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ArrowCounterClockwise, Archive, CircleNotch, Eye, PencilSimple, Plus, Trash } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'
import { Input } from '@/components/ui/input'
import { Segmented } from '@/components/ui/setting-row'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/hooks/use-t'
import { ApiError } from '@/lib/engine'
import { cn } from '@/lib/utils'
import { editDeckCard, editWorldFront, loadWorldPlans, useWorldLive, type WorldDeckCard, type WorldFront, type WorldPlans } from '@/lib/world'
import { DeckLine } from './world-start'

/** Chats whose plans the player has already chosen to see in this session. */
const shown = new Set<string>()

/** The colour of the Fronts chip and of the front cards. */
export const FRONTS_TONE = 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300'
/** The colour of the Events chip and of the event cards. */
export const EVENTS_TONE = 'border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300'

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Loads the plans once the list is open, and again when the count outside it changes (a run, a new deck). */
function usePlans(wkey: string, open: boolean, stamp: number) {
  const [plans, setPlans] = useState<WorldPlans | null>(null)
  useEffect(() => {
    if (!open) return
    let live = true
    loadWorldPlans(wkey).then((p) => { if (live) setPlans(p) }).catch((e: unknown) => { if (live) toast.error(errText(e)) })
    return () => { live = false }
  }, [wkey, open, stamp])
  return [plans, setPlans] as const
}

/** The gate of a chat's plans: the count and "Show". `ungated` (a saved world) has none. */
function Gate({ wkey, count, ungated, children }: { wkey: string; count: number; ungated: boolean; children: (open: boolean) => React.ReactNode }) {
  const t = useT()
  const [open, setOpen] = useState(() => ungated || shown.has(wkey))
  if (open || count === 0) return <>{children(true)}</>
  return (
    <>
      <div className="rounded-md border border-border bg-card p-3" data-testid="plans-gate">
        <p className="text-sm">{t('world.plans.hidden', { n: count })}</p>
        <p className="mt-1 text-xs text-muted-foreground">{t('world.plans.spoil')}</p>
        <Button variant="outline" size="sm" className="mt-2 max-md:h-10" onClick={() => { shown.add(wkey); setOpen(true) }} data-testid="plans-show">
          <Eye className="size-4" aria-hidden="true" />{t('world.plans.show')}
        </Button>
      </div>
      {children(false)}
    </>
  )
}

// ---------- fronts ----------

/** The clock: `size` segments, `clock` of them filled. With `onSet` each segment is a button (the filled last one lowers the clock). */
function ClockBar({ size, clock, onSet }: { size: number; clock: number; onSet?: (n: number) => void }) {
  const t = useT()
  return (
    <div className="flex flex-wrap items-center gap-1" role={onSet ? 'group' : 'img'} aria-label={t('world.plans.clock', { n: clock, size })} data-testid="clock">
      {Array.from({ length: size }, (_, i) => {
        const filled = i < clock
        const cls = cn('rounded-sm border', onSet ? 'size-9' : 'h-3 w-5', filled ? 'border-orange-500 bg-orange-500' : 'border-border bg-muted')
        if (!onSet) return <span key={i} className={cls} aria-hidden="true" />
        return (
          <button
            key={i}
            type="button"
            className={cn(cls, 'outline-none transition-colors hover:brightness-110 focus-visible:ring-3 focus-visible:ring-ring/50')}
            aria-label={t('world.plans.setClock', { n: i + 1, size })}
            aria-pressed={filled}
            onClick={() => onSet(i + 1 === clock ? i : i + 1)}
          />
        )
      })}
    </div>
  )
}

type FrontDraft = { name: string; goal: string; size: number; clock: number }

function FrontForm({ initial, sizes, busy, onSave, onCancel }: { initial: FrontDraft; sizes: number[]; busy: boolean; onSave: (d: FrontDraft) => void; onCancel: () => void }) {
  const t = useT()
  const [name, setName] = useState(initial.name)
  const [goal, setGoal] = useState(initial.goal)
  const [size, setSize] = useState(initial.size)
  const [clock, setClock] = useState(Math.min(initial.clock, initial.size))
  const ok = name.trim() !== ''
  return (
    <form
      className="flex flex-col gap-3 rounded-md border border-orange-500/40 bg-card p-3 text-sm"
      data-testid="front-form"
      onSubmit={(e) => { e.preventDefault(); if (ok) onSave({ name: name.trim(), goal: goal.trim(), size, clock: Math.min(clock, size) }) }}
    >
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t('world.rec.name')}</span>
        <Input value={name} maxLength={80} placeholder={t('world.plans.namePh')} onChange={(e) => setName(e.target.value)} className="h-10 md:h-9" data-testid="front-name" />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t('world.plans.goal')}</span>
        <Textarea value={goal} maxLength={600} rows={3} placeholder={t('world.plans.goalPh')} onChange={(e) => setGoal(e.target.value)} data-testid="front-goal" />
        <span className="text-xs text-muted-foreground">{t('world.plans.goalHint')}</span>
      </label>
      <div className="flex flex-col gap-1.5">
        <span className="font-medium">{t('world.plans.size')}</span>
        <Segmented
          label={t('world.plans.size')}
          value={String(size)}
          options={sizes.map((n) => ({ id: String(n), label: String(n) }))}
          onChange={(v) => { setSize(Number(v)); setClock((c) => Math.min(c, Number(v))) }}
          className="self-start"
        />
        <span className="text-xs text-muted-foreground">{t('world.plans.sizeHint')}</span>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="font-medium">{t('world.plans.clockNow')}</span>
        <ClockBar size={size} clock={clock} onSet={setClock} />
        <span className="text-xs text-muted-foreground">{clock >= size ? t('world.plans.full') : t('world.plans.clockHint')}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!ok || busy} className="max-md:h-10" data-testid="front-save">{t('world.rec.save')}</Button>
        <Button type="button" variant="ghost" onClick={onCancel} className="max-md:h-10">{t('home.cancel')}</Button>
      </div>
    </form>
  )
}

function FrontCard({ front, busy, onEdit, onRetire, onRestore, onDelete }: { front: WorldFront; busy: boolean; onEdit: () => void; onRetire: () => void; onRestore: () => void; onDelete: () => void }) {
  const t = useT()
  const past = front.status === 'past'
  return (
    <li className={cn('rounded-md border border-l-4 border-border border-l-orange-500 bg-card p-3 text-sm', past && 'opacity-70')} data-testid="front-card">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-0 break-words font-medium">{front.name}</span>
        {past && <span className="rounded-full border border-border bg-muted px-1.5 py-0.5 text-caption leading-none text-muted-foreground">{t('world.plans.past')}</span>}
        {front.by === 'player' && <span className="rounded-full border border-border bg-muted px-1.5 py-0.5 text-caption leading-none text-muted-foreground">{t('world.rec.byYou')}</span>}
      </div>
      {front.goal && <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{front.goal}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <ClockBar size={front.size} clock={front.clock} />
        <span className="text-xs text-muted-foreground tabular-nums">{t('world.plans.of', { n: front.clock, size: front.size })}</span>
      </div>
      {front.clock >= front.size && !past && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{t('world.plans.full')}</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Button variant="outline" size="sm" className="max-md:h-10" disabled={busy} onClick={onEdit}>
          <PencilSimple className="size-4" aria-hidden="true" />{t('world.rec.edit')}
        </Button>
        {past ? (
          <Button variant="outline" size="sm" className="max-md:h-10" disabled={busy} onClick={onRestore}>
            <ArrowCounterClockwise className="size-4" aria-hidden="true" />{t('world.rec.restore')}
          </Button>
        ) : (
          <Button variant="outline" size="sm" className="max-md:h-10" disabled={busy} onClick={onRetire}>
            <Archive className="size-4" aria-hidden="true" />{t('world.rec.retire')}
          </Button>
        )}
        <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive max-md:h-10" disabled={busy} onClick={onDelete}>
          <Trash className="size-4" aria-hidden="true" />{t('world.rec.delete')}
        </Button>
      </div>
    </li>
  )
}

/** The fronts behind the book's Fronts chip. `wkey` is a chat's id or a saved world's id; `left` the active fronts the view counts. */
export function FrontsList({ wkey, left, ungated }: { wkey: string; left: number; ungated: boolean }) {
  const t = useT()
  const [confirm, confirmDialog] = useConfirm()
  return (
    <div className="flex flex-col gap-3" data-testid="fronts-list">
      <p className="text-xs text-muted-foreground">{t('world.plans.fronts.lead')}</p>
      <Gate wkey={wkey} count={left} ungated={ungated}>
        {(open) => open && <FrontsBody wkey={wkey} left={left} confirm={confirm} />}
      </Gate>
      {confirmDialog}
    </div>
  )
}

function FrontsBody({ wkey, left, confirm }: { wkey: string; left: number; confirm: ReturnType<typeof useConfirm>[0] }) {
  const t = useT()
  const [plans, setPlans] = usePlans(wkey, true, left)
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [busy, setBusy] = useState(false)
  const fronts = plans?.fronts ?? []
  const active = fronts.filter((f) => f.status === 'active').length
  const full = !!plans && active >= plans.frontsMax

  const run = async (go: () => Promise<WorldFront[]>): Promise<boolean> => {
    setBusy(true)
    try {
      const next = await go()
      setPlans((p) => (p ? { ...p, fronts: next } : p))
      return true
    } catch (e) {
      if (e instanceof ApiError && e.code === 'clash') toast.error(t('world.plans.err.clash'))
      else if (e instanceof ApiError && e.code === 'full') toast.error(t('world.plans.err.full'))
      else toast.error(errText(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  const remove = async (f: WorldFront) => {
    if (!(await confirm({ title: t('world.plans.deleteTitle', { name: f.name }), description: t('world.plans.deleteWarn'), actionLabel: t('world.rec.delete') }))) return
    await run(() => editWorldFront(wkey, 'delete', { id: f.id }))
  }

  if (!plans) return <p className="text-sm text-muted-foreground" role="status">…</p>
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setEditing('new')} disabled={editing === 'new' || full} className="max-md:h-10" data-testid="front-add">
          <Plus className="size-4" aria-hidden="true" />{t('world.plans.addFront')}
        </Button>
        {full && <span className="text-xs text-muted-foreground">{t('world.plans.err.full')}</span>}
      </div>
      {editing === 'new' && (
        <FrontForm
          initial={{ name: '', goal: '', size: 6, clock: 0 }}
          sizes={plans.sizes}
          busy={busy}
          onCancel={() => setEditing(null)}
          onSave={async (d) => { if (await run(() => editWorldFront(wkey, 'add', d))) setEditing(null) }}
        />
      )}
      {fronts.length === 0 && editing !== 'new' && <p className="py-4 text-center text-sm text-muted-foreground" data-testid="fronts-empty">{t('world.plans.fronts.empty')}</p>}
      <ul className="flex flex-col gap-2">
        {fronts.map((f) =>
          editing === f.id ? (
            <li key={f.id}>
              <FrontForm
                initial={{ name: f.name, goal: f.goal, size: f.size, clock: f.clock }}
                sizes={plans.sizes}
                busy={busy}
                onCancel={() => setEditing(null)}
                onSave={async (d) => { if (await run(() => editWorldFront(wkey, 'update', { id: f.id, ...d }))) setEditing(null) }}
              />
            </li>
          ) : (
            <FrontCard
              key={f.id}
              front={f}
              busy={busy}
              onEdit={() => setEditing(f.id)}
              onRetire={() => void run(() => editWorldFront(wkey, 'retire', { id: f.id }))}
              onRestore={() => void run(() => editWorldFront(wkey, 'restore', { id: f.id }))}
              onDelete={() => void remove(f)}
            />
          ),
        )}
      </ul>
    </>
  )
}

// ---------- the events deck ----------

function CardForm({ initial, busy, onSave, onCancel }: { initial: string; busy: boolean; onSave: (text: string) => void; onCancel: () => void }) {
  const t = useT()
  const [text, setText] = useState(initial)
  const ok = text.trim() !== ''
  return (
    <form
      className="flex flex-col gap-3 rounded-md border border-violet-500/40 bg-card p-3 text-sm"
      data-testid="event-form"
      onSubmit={(e) => { e.preventDefault(); if (ok) onSave(text.trim()) }}
    >
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t('world.plans.event')}</span>
        <Textarea value={text} maxLength={400} rows={3} placeholder={t('world.plans.eventPh')} onChange={(e) => setText(e.target.value)} data-testid="event-text" autoFocus />
        <span className="text-xs text-muted-foreground">{t('world.rec.len', { n: text.length, max: 400 })}</span>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!ok || busy} className="max-md:h-10" data-testid="event-save">{t('world.rec.save')}</Button>
        <Button type="button" variant="ghost" onClick={onCancel} className="max-md:h-10">{t('home.cancel')}</Button>
      </div>
    </form>
  )
}

/** The events deck behind the book's Events chip. */
export function EventsList({ wkey, left, ungated }: { wkey: string; left: number; ungated: boolean }) {
  const t = useT()
  const [confirm, confirmDialog] = useConfirm()
  const view = useWorldLive((s) => s.views[wkey])
  return (
    <div className="flex flex-col gap-3" data-testid="events-list">
      <p className="text-xs text-muted-foreground">{t('world.plans.deck.lead')}</p>
      {view && <DeckLine chatId={wkey} view={view} />}
      <Gate wkey={wkey} count={left} ungated={ungated}>
        {(open) => open && <EventsBody wkey={wkey} left={left} confirm={confirm} />}
      </Gate>
      {confirmDialog}
    </div>
  )
}

function EventsBody({ wkey, left, confirm }: { wkey: string; left: number; confirm: ReturnType<typeof useConfirm>[0] }) {
  const t = useT()
  const [plans, setPlans] = usePlans(wkey, true, left)
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [busy, setBusy] = useState(false)
  const deck = plans?.deck ?? []
  const full = !!plans && deck.length >= plans.deckMax

  const run = async (go: () => Promise<WorldDeckCard[]>): Promise<boolean> => {
    setBusy(true)
    try {
      const next = await go()
      setPlans((p) => (p ? { ...p, deck: next } : p))
      return true
    } catch (e) {
      if (e instanceof ApiError && e.code === 'full') toast.error(t('world.plans.err.deckFull'))
      else toast.error(errText(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  const remove = async (c: WorldDeckCard) => {
    if (!(await confirm({ title: t('world.plans.cardDeleteTitle'), description: c.text.length > 120 ? `${c.text.slice(0, 120)}…` : c.text, actionLabel: t('world.rec.delete') }))) return
    await run(() => editDeckCard(wkey, 'delete', { id: c.id }))
  }

  if (!plans) return <p className="text-sm text-muted-foreground" role="status">…</p>
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setEditing('new')} disabled={editing === 'new' || full} className="max-md:h-10" data-testid="event-add">
          <Plus className="size-4" aria-hidden="true" />{t('world.plans.addEvent')}
        </Button>
        <span className="text-xs text-muted-foreground tabular-nums">{full ? t('world.plans.err.deckFull') : t('world.plans.deckCount', { n: deck.length, max: plans.deckMax })}</span>
      </div>
      {editing === 'new' && <CardForm initial="" busy={busy} onCancel={() => setEditing(null)} onSave={async (text) => { if (await run(() => editDeckCard(wkey, 'add', { text }))) setEditing(null) }} />}
      {deck.length === 0 && editing !== 'new' && <p className="py-4 text-center text-sm text-muted-foreground" data-testid="events-empty">{t('world.plans.deck.empty')}</p>}
      <ul className="flex flex-col gap-2">
        {deck.map((c) =>
          editing === c.id ? (
            <li key={c.id}>
              <CardForm initial={c.text} busy={busy} onCancel={() => setEditing(null)} onSave={async (text) => { if (await run(() => editDeckCard(wkey, 'edit', { id: c.id, text }))) setEditing(null) }} />
            </li>
          ) : (
            <li key={c.id} className="rounded-md border border-l-4 border-border border-l-violet-500 bg-card p-3 text-sm" data-testid="event-card">
              <p className="whitespace-pre-wrap break-words">{c.text}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Button variant="outline" size="sm" className="max-md:h-10" disabled={busy} onClick={() => setEditing(c.id)}>
                  <PencilSimple className="size-4" aria-hidden="true" />{t('world.rec.edit')}
                </Button>
                <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive max-md:h-10" disabled={busy} onClick={() => void remove(c)}>
                  <Trash className="size-4" aria-hidden="true" />{t('world.rec.delete')}
                </Button>
              </div>
            </li>
          ),
        )}
      </ul>
      {busy && <CircleNotch className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />}
    </>
  )
}
