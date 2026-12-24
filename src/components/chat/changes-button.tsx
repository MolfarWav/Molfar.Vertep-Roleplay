// "What changed" in the newest reply (#184 P8, Molfar.Vertep#703): a small button at the end of the reply's actions with how
// many things moved in the scene state, and a red dot when something fell. It opens a popup with the same chips the
// Dashboard shows under "Since your last reply", what the characters noticed this turn, and when the state was updated; a chip
// opens the Dashboard on the tab that holds the change. Nothing of this stands in the story itself. Only under the newest
// reply, and only while the Dashboard's newest snapshot is that reply's own (viewIsOfReply), so a reply that is still being
// written, or whose update has not landed, never shows the previous reply's changes. It never goes to the model or an export.

import { useMemo, useState } from 'react'
import { Sparkle } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { ChangeChip, NoticedChip, useChangeSummary, useChangeText } from '@/components/dashboard/change-chips'
import { ageLabel } from '@/components/dashboard/dash-common'
import { useDashMaybe } from '@/components/dashboard/dash-context'
import { useT } from '@/hooks/use-t'
import { changesLineVisible, noticedThisTurn, sinceChanges, sortChanges, viewIsOfReply, type ChangeTab } from '@/lib/dash-changes'
import { useDashLive } from '@/lib/dash-live'
import { useApp } from '@/lib/store'
import type { Message } from '@/lib/types'

export function ChangesButton({ chatId, message, last }: { chatId: string; message: Message; last: boolean }) {
  const t = useT()
  const dash = useDashMaybe()
  const on = useApp((s) => s.settings.showChanges !== false)
  const writing = useApp((s) => s.streaming?.chatId === chatId)
  const updating = useDashLive((s) => !!s.running[chatId])
  const lastRun = useDashLive((s) => s.last[chatId])
  const openDashboard = useApp((s) => s.openDashboard)
  const summarize = useChangeSummary()
  const plain = useChangeText(true)
  const [open, setOpen] = useState(false)
  const view = dash?.view ?? null
  const here = dash?.here ?? null
  const focus = dash?.focus ?? ''
  const changes = useMemo(() => (view && focus ? sortChanges(sinceChanges(view, here, focus)) : []), [view, here, focus])
  const noticed = useMemo(() => (view ? noticedThisTurn(view) : []), [view])
  const count = changes.length + noticed.length

  if (!dash || !view || !changesLineVisible({ last, on, ready: dash.status === 'ready', writing, updating, ofReply: viewIsOfReply(view, message), count })) return null

  const fell = changes.some((c) => c.kind === 'fell')
  const label = changes.length ? t('dash.since.line', { text: summarize(changes) }) : t('dash.since.popup')
  const go = (target: { tab: ChangeTab; who?: string }) => { setOpen(false); openDashboard(target) }
  const ms = lastRun?.ms ?? view.usage?.lastMs ?? 0
  const age = ageLabel(t, view.at, dash.now)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={
        <Button variant="outline" size="sm" className="ls-changes gap-1.5 tabular-nums" aria-label={label} title={label} data-testid="changes-button">
          <Sparkle weight="fill" className="text-sky-600 dark:text-sky-400" aria-hidden="true" />
          {count}
          {fell && <span className="size-1.5 rounded-full bg-red-600 dark:bg-red-400" data-testid="changes-fell" aria-hidden="true" />}
        </Button>
      } />
      <PopoverContent align="start" className="w-96 max-w-[calc(100vw-1.5rem)] gap-3 p-4" data-testid="changes-popup">
        <PopoverTitle className="font-heading text-lg leading-tight">{t('dash.since.popup')}</PopoverTitle>
        <div className="flex flex-wrap gap-1.5">
          {changes.map((c, i) => <ChangeChip key={`${c.kind}-${c.who ?? ''}-${i}`} change={c} text={plain(c)} onPick={go} />)}
          {noticed.map(({ name, note }, i) => (
            <NoticedChip key={`${name}-${note.id}-${i}`} name={name} how={note.how} text={note.text} onPick={() => go({ tab: 'person', who: name })} />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {t('dash.since.hint')}<br />
          {view.fast ? t('dash.live.fast', { age }) : ms > 0 ? t('dash.live.updatedIn', { age, s: (ms / 1000).toFixed(1) }) : t('dash.live.updated', { age })}
        </p>
      </PopoverContent>
    </Popover>
  )
}
