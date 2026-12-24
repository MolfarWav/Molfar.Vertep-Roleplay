import { ClockCounterClockwise } from '@phosphor-icons/react'
import { WorldTask } from '@/components/world/world-task'
import { useEffect, useState } from 'react'
import { useRelativeTime, useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { WorkerDot } from './worker-dot'
import { leaveLitScene, retryLitScene, type LitChat } from './litopys-api'

export function WorkerLine({
  worker,
  rebuilding,
  rebuildScenes,
  tile,
  chatId,
  onChat,
}: {
  /** With both, a refused scene has its Retry and Leave it out buttons (#691). */
  chatId?: string
  onChat?: (chat: LitChat) => void
  tile?: boolean
  worker: LitChat['worker']
  rebuilding: LitChat['rebuilding']
  rebuildScenes: number
}) {
  const t = useT()
  const rel = useRelativeTime()
  const [, setTick] = useState(0)
  const [busy, setBusy] = useState(false)
  const refused = worker?.refused ?? []

  const settle = async (ask: typeof retryLitScene, s: { from: string; to: string }) => {
    if (busy || !chatId || !onChat) return
    setBusy(true)
    try {
      onChat(await ask(chatId, s.from, s.to))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (worker?.state !== 'working') return
    const timer = setInterval(() => setTick((v) => v + 1), 1000)
    return () => clearInterval(timer)
  }, [worker?.state])

  const state = worker?.state ?? 'never'
  const secondary = worker?.error

  const main = (() => {
    if (!worker) return t('lit.worker.never')
    switch (worker.state) {
      case 'working': {
        const s = worker.inFlight ? Math.max(0, Math.floor((Date.now() - worker.inFlight.since) / 1000)) : 0
        return worker.inFlight
          ? t('lit.w.working', { from: worker.inFlight.fromNo, to: worker.inFlight.toNo, s })
          : t('lit.w.workingNa')
      }
      case 'idle':
        // "Up to date" would not be true while a scene has no chapter
        return refused.length ? t('lit.w.refusedN', { n: refused.length }) : t('lit.w.idle')
      case 'queued':
        return (worker.next ?? 0) > 0
          ? t('lit.w.queued', { n: worker.next! })
          : t('lit.w.queuedTurn')
      case 'retry': {
        const time =
          typeof worker.retryAt === 'number'
            ? new Date(worker.retryAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : ''
        return t('lit.w.retry', { time })
      }
      case 'stalled': {
        const n = Math.max(1, Math.round((worker.stalledFor ?? 0) / 60000))
        return t('lit.w.stalled', { n, left: worker.next ?? 0 })
      }
      default:
        return t('lit.worker.never')
    }
  })()

  const buildN = rebuilding ? rebuilding.chapters + (worker?.state === 'working' ? 1 : 0) : 0
  const buildTotal = Math.max(rebuildScenes, buildN, 1)
  const buildPct = Math.min(100, Math.round((buildN / buildTotal) * 100))

  const detailParts: string[] = []
  if (worker && worker.lastRunAt > 0) detailParts.push(t('lit.worker.last', { when: rel(worker.lastRunAt) }))
  if (worker?.lastProgressAt) detailParts.push(t('lit.w.progress', { when: rel(worker.lastProgressAt) }))
  if (worker?.facts) {
    detailParts.push(
      t('lit.worker.facts', { got: worker.facts.got, added: worker.facts.added }) +
        (worker.facts.skipped > 0 ? t('lit.worker.factsSkipped', { skipped: worker.facts.skipped }) : '')
    )
  }
  if (typeof worker?.ms === 'number') detailParts.push(t('lit.worker.ms', { n: worker.ms }))

  const body = (
    <div
      data-testid="worker-line"
      data-state={state}
      className="flex min-w-0 flex-col gap-2 rounded-md border border-border bg-card px-3 py-2.5"
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <WorkerDot worker={worker} className="mt-0.5 size-3" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div
            className={cn(
              'text-xs leading-snug',
              state === 'retry' && 'text-amber-600 dark:text-amber-400',
              state === 'stalled' && 'text-destructive',
              state !== 'retry' && state !== 'stalled' && 'text-foreground'
            )}
          >
            {main}
          </div>
          {state === 'retry' && secondary && (
            <div className="text-xs break-words text-muted-foreground">{secondary}</div>
          )}
          {detailParts.length > 0 && (
            <div className="text-[11px] leading-snug break-words text-muted-foreground">
              {detailParts.join(' · ')}
            </div>
          )}
        </div>
      </div>

      {refused.map((s) => (
        <div key={s.from} data-testid="refused-scene" className="flex flex-col gap-1.5 border-t border-border pt-2 text-xs">
          <div className="text-amber-600 dark:text-amber-400">{t('lit.w.refused', { from: s.fromNo, to: s.toNo, n: s.tries })}</div>
          <div className="break-words text-muted-foreground">{s.error}</div>
          {chatId && onChat && (
            <>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" className="min-h-10 sm:min-h-8" disabled={busy} onClick={() => settle(retryLitScene, s)}>{t('lit.w.refusedRetry')}</Button>
                <Button size="sm" variant="outline" className="min-h-10 sm:min-h-8" disabled={busy} onClick={() => settle(leaveLitScene, s)}>{t('lit.w.refusedLeave')}</Button>
              </div>
              <div className="text-[11px] leading-snug text-muted-foreground">{t('lit.w.refusedHint')}</div>
            </>
          )}
        </div>
      ))}

      {(rebuilding || worker?.rebuild) && (
        <div className="flex flex-col gap-1.5">
          <div className="text-xs text-primary">
            {t('lit.w.rebuild', { n: buildN, total: buildTotal })}
          </div>
          <div className="h-1 overflow-hidden rounded bg-muted">
            <div className="h-full bg-primary transition-all" style={{ width: `${buildPct}%` }} />
          </div>
        </div>
      )}
    </div>
  )
  return tile
    ? <WorldTask testid="record-state" title={t('lit.tile.state')} summary={main} icon={ClockCounterClockwise} tone={state === 'stalled' || state === 'retry' || refused.length ? 'amber' : 'emerald'} showTitle>{body}</WorldTask>
    : body
}
