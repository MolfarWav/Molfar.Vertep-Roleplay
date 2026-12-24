// One muted line under the newest message, only while there is something to know or do: the dashboard is updating, it
// failed, it is behind, or a re-read was cut short. A state that is up to date shows nothing: what changed is behind the
// button in the reply's actions (chat/changes-button.tsx).

import { useEffect, useRef, type ReactNode } from 'react'
import { useT } from '@/hooks/use-t'
import { useDashLive } from '@/lib/dash-live'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'
import { ageLabel, DashError, liveError } from './dash-common'
import { useDashMaybe } from './dash-mount'

const LINE = 'ls-live flex min-w-0 flex-wrap items-center gap-x-1.5 px-1 text-caption leading-snug text-muted-foreground'
const LINK = 'rounded-none underline underline-offset-2 hover:text-foreground disabled:opacity-50'

/** The line grows after the reply landed: a log pinned to its bottom follows it, so the line is never half under the composer. */
function Follow({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    const log = el?.closest<HTMLElement>('[data-chat-log]')
    if (!el || !log || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      if (log.dataset.pinned === 'true' && useApp.getState().settings.autoScroll) log.scrollTop = log.scrollHeight
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return <div ref={ref} className={className} aria-live="polite">{children}</div>
}

/** Keeps a log that is pinned to its bottom there when a new state lands: the state can add a scene heading above the reply
 *  (and a button under it), and nothing else would scroll. */
function useFollowState(at: number | undefined, running: boolean) {
  const anchor = useRef<HTMLSpanElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: the two values are the moments to follow, not inputs
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const log = anchor.current?.closest<HTMLElement>('[data-chat-log]')
      if (log && log.dataset.pinned === 'true' && useApp.getState().settings.autoScroll) log.scrollTop = log.scrollHeight
    })
    return () => cancelAnimationFrame(frame)
  }, [at, running])
  return anchor
}

/** The line and the unseen mark the log is followed by. */
export function DashLiveLine({ chatId }: { chatId: string }) {
  const dash = useDashMaybe()
  const running = useDashLive((s) => !!s.running[chatId])
  const anchor = useFollowState(dash?.view?.at, running)
  return <><span ref={anchor} hidden /><LiveLine chatId={chatId} /></>
}

function LiveLine({ chatId }: { chatId: string }) {
  const t = useT()
  const dash = useDashMaybe()
  const running = useDashLive((s) => !!s.running[chatId])
  const last = useDashLive((s) => s.last[chatId])
  const writing = useApp((s) => s.streaming?.chatId === chatId)
  if (!dash || dash.status === 'absent' || dash.status === 'loading' || writing) return null

  const { view, refresh, refreshing, now } = dash

  if (running && view?.mode !== 'manual') {
    return (
      <Follow className={LINE}>
        <span className="inline-block size-2 shrink-0 animate-pulse rounded-full bg-cta" aria-hidden="true" />
        <span>{t('dash.live.updating')}</span>
      </Follow>
    )
  }

  // an error counts until a newer snapshot lands
  const error = liveError(last, view)
  if (error !== null) {
    return (
      <Follow className={cn(LINE, 'text-amber-600 dark:text-amber-400')}>
        <DashError message={error} />
        <button type="button" onClick={() => { void refresh() }} disabled={refreshing} className={LINK}>{t('dash.live.retry')}</button>
      </Follow>
    )
  }

  if (!view || view.mode === 'manual') return null

  if (view.stale) {
    return (
      <Follow className={LINE}>
        <span>{t('dash.live.stale')}</span>
        <button type="button" onClick={() => { void refresh() }} disabled={refreshing} className={LINK}>{t('dash.live.update')}</button>
      </Follow>
    )
  }

  // a re-read that could not take the whole stretch: worth knowing, and said nowhere else
  if (last?.reread?.trimmed) {
    return <Follow className={LINE}><span>{t('dash.live.rereadTrimmed', { n: last.reread.from, age: ageLabel(t, view.at, now) })}</span></Follow>
  }
  // a state that is up to date says nothing here: what changed is behind the button in the reply's actions (Molfar.Vertep#703)
  return null
}
