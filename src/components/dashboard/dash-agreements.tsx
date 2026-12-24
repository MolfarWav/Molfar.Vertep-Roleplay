// "Agreements" (#675): what people settled on for a day or an hour ("I will come tomorrow at eight"). A Box under Quests for the whole
// chat: open ones by date with a "Call off" button (Undo in the toast), past ones behind "Show past" with how each went and the roll
// that decided it. The roll of an open one is never sent to the app: it would tell how it ends. The switch is in Meanwhile.

import { useState } from 'react'
import { ArrowCounterClockwise, CalendarCheck, X } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/use-t'
import { canEditNotes, formatStoryDate, type Agreement, type DashView } from '@/lib/dashboard'
import { j } from '@/lib/engine'
import type { MsgKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { Box, MARK } from './dash-common'
import { useLang } from './use-lang'

type T = ReturnType<typeof useT>

const FIELD = 'rounded-none'
const TOUCH = 'max-md:min-h-10'
const LOOK: Record<Exclude<Agreement['status'], 'open'>, string> = {
  kept: MARK.info, late: MARK.warn, off: MARK.neutral, forgot: MARK.warn, done: MARK.neutral, hand: MARK.neutral,
}

/** "tomorrow, 20:00", "in 3 days (Mon, Oct 26, 2026), about 14:00", "2 days ago, 20:00". */
export function agreementWhen(t: T, a: Agreement, lang = 'en'): string {
  const n = a.inDays
  const day = n === 0 ? t('dash.agree.today') : n === 1 ? t('dash.agree.tomorrow') : n === -1 ? t('dash.agree.yesterday')
    : n > 0 ? t('dash.agree.inDays', { n }) : t('dash.agree.daysAgo', { n: -n })
  const words = a.dateText || (a.date ? formatStoryDate(a.date, lang) : '')
  const date = words && Math.abs(n) > 1 ? ` (${words})` : ''
  return `${day}${date}, ${a.approx ? t('dash.agree.about', { time: a.time }) : a.time}`
}

/** How a past one went, and the roll that decided it. */
export function agreementHow(t: T, a: Agreement): string {
  if (a.status === 'open') return ''
  const how = t(`dash.agree.how.${a.status}` as MsgKey, { n: a.lateBy ?? 0 })
  const roll = a.roll ? ` ${t('dash.agree.roll', { n: a.roll })}` : ''
  return `${how}${roll}${a.passed ? ` ${t('dash.agree.passed')}` : ''}`
}

function AgreementRow({ a, busy, onDrop }: { a: Agreement; busy: boolean; onDrop?: () => void }) {
  const t = useT()
  const lang = useLang()
  const open = a.status === 'open'
  return (
    <li className={cn('flex gap-1.5 text-xs leading-snug', !open && 'text-muted-foreground')} data-testid="agreement-row" data-status={a.status}>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold">{a.with === 'user' ? a.who : `${a.who} · ${a.with}`}</span>
          {a.status !== 'open' && <span className={cn('border px-1 text-caption uppercase tracking-wide', LOOK[a.status])}>{t(`dash.agree.status.${a.status}` as MsgKey)}</span>}
        </span>
        <span className="block break-words">{a.what}{a.place ? ` (${a.place})` : ''}</span>
        <span className="block text-caption text-muted-foreground">{agreementWhen(t, a, lang)}</span>
        {!open && <span className="block break-words text-caption" data-testid="agreement-how">{agreementHow(t, a)}</span>}
      </span>
      {open && onDrop && (
        <Button size="xs" variant="outline" className={cn(FIELD, TOUCH, 'shrink-0')} disabled={busy} onClick={onDrop}><X aria-hidden="true" />{t('dash.agree.drop')}</Button>
      )}
    </li>
  )
}

/** The Agreements box; nothing on an older plugin, and nothing while the switch is off and no agreement is kept. */
export function AgreementsBox({ view, chatId, onReload }: { view: DashView; chatId: string; onReload: () => void }) {
  const t = useT()
  const [past, setPast] = useState(false)
  const [busy, setBusy] = useState(false)
  const agreements = view.agreements
  if (!agreements || (!agreements.on && !agreements.list.length)) return null
  const open = agreements.list.filter((a) => a.status === 'open')
  const gone = agreements.list.filter((a) => a.status !== 'open')
  const send = async (id: string, op: 'drop' | 'restore') => {
    setBusy(true)
    try {
      const r = await j<{ ok: boolean; error?: string }>('/dashboard/agreement', { method: 'POST', body: JSON.stringify({ chatId, id, op }) })
      if (!r.ok) throw new Error(r.error)
      onReload()
      if (op === 'drop') toast(t('dash.agree.dropped'), { action: { label: t('dash.agree.undo'), onClick: () => void send(id, 'restore') } })
    } catch (cause) {
      toast.error(t('dash.plans.err.generic', { message: cause instanceof Error ? cause.message : String(cause) }))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Box title={t('dash.agree')} tone="people" icon={CalendarCheck} count={null}>
      <div className="flex flex-col gap-2" data-testid="dash-agreements">
        {!agreements.on && <p className="text-xs text-muted-foreground">{t('dash.agree.off')}</p>}
        {agreements.on && open.length === 0 && <p className="text-xs text-muted-foreground" data-testid="agreements-empty">{t('dash.agree.empty')}</p>}
        {open.length > 0 && (
          <ul className="flex flex-col gap-2.5">
            {open.map((a) => <AgreementRow key={a.id} a={a} busy={busy} onDrop={canEditNotes(view) ? () => void send(a.id, 'drop') : undefined} />)}
          </ul>
        )}
        {gone.length > 0 && (
          <div className="flex flex-col gap-2">
            <Button size="xs" variant="ghost" className={cn(FIELD, TOUCH, 'self-start')} aria-expanded={past} onClick={() => setPast(!past)}>
              <ArrowCounterClockwise aria-hidden="true" />{past ? t('dash.agree.hidePast') : t('dash.agree.showPast', { n: gone.length })}
            </Button>
            {past && (
              <ul className="flex flex-col gap-2" data-testid="agreements-past">
                {gone.map((a) => <AgreementRow key={a.id} a={a} busy={false} />)}
              </ul>
            )}
          </div>
        )}
      </div>
    </Box>
  )
}
