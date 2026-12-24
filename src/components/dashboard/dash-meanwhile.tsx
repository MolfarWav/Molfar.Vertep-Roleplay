// "Meanwhile" on the Dashboard: the news on its way into the scene, the newest events off screen, and the way into the window.
// The same block stands in the wide view, in the strip's Quests tab and on the phone; the strip's pin is one line of it.
import { useState } from 'react'
import { ArrowSquareOut, Hourglass } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { MeanwhileWindow, NewsNow } from '@/components/world/meanwhile-window'
import { comingText, eventLine, newsTitle, rumoursSummary } from '@/components/world/meanwhile-text'
import { useT } from '@/hooks/use-t'
import { newsComing, newsDue, useMeanwhile, type MeanwhileState } from '@/lib/meanwhile'
import { Box } from './dash-common'

/** One line for the strip's pin: the news on its way, else how much happened off screen. */
export function useMeanwhileLine(state: MeanwhileState | null | undefined): string {
  const t = useT()
  if (!state) return ''
  if (!state.config.enabled) return t('mw.dash.off')
  const news = newsComing(state)
  return news ? newsTitle(t, news) : t('world.mw.events.count', { n: state.events.length })
}

export function MeanwhileBox({ chatId, events = 0 }: { chatId: string; /** how many of the newest events to list */ events?: number }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const state = useMeanwhile(chatId)
  if (!state) return null
  const on = state.config.enabled
  // the one on its way stands above the list already
  const latest = on ? state.events.filter((e) => e.id !== newsComing(state)?.ref).slice(0, events) : []
  return (
    <Box title={t('world.mw.title')} tone="plot" icon={Hourglass} count={null}>
      <div className="flex flex-col gap-2" data-testid="dash-meanwhile">
        {!on && <p className="text-sm text-muted-foreground">{t('mw.dash.offLong')}</p>}
        {on && <NewsNow chatId={chatId} state={state} />}
        {latest.length > 0 && (
          <ul className="flex flex-col gap-1 border-t border-border pt-2 text-sm">
            {latest.map((e) => <li key={e.id} className="break-words">{eventLine(t, e)}</li>)}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {on && (
            <span className="min-w-0 flex-1 text-caption text-muted-foreground">
              {t('world.mw.events.count', { n: state.events.length })}
              {state.config.rumours !== false && state.rumours?.some((r) => r.status === 'active') ? ` · ${rumoursSummary(t, state.rumours, true)}` : ''}
            </span>
          )}
          <Button variant="outline" size="sm" className="rounded-none max-md:min-h-11" onClick={() => setOpen(true)} data-testid="dash-meanwhile-open">
            <ArrowSquareOut aria-hidden="true" />{t('mw.open')}
          </Button>
        </div>
      </div>
      <MeanwhileWindow chatId={chatId} open={open} onOpenChange={setOpen} />
    </Box>
  )
}

/** The phone bar's small mark: a piece of news is on its way. */
export function MeanwhileMark({ chatId }: { chatId: string }) {
  const t = useT()
  const state = useMeanwhile(chatId)
  const news = newsDue(state)
  if (!news || !state?.coming) return null
  return (
    <span className="flex shrink-0 items-center text-pink-700 dark:text-pink-300" role="img" aria-label={`${newsTitle(t, news)}. ${comingText(t, state.coming)}`}>
      <Hourglass className="size-4" aria-hidden="true" />
    </span>
  )
}
