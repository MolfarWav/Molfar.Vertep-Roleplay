import { useState } from 'react'
import { CircleNotch, MagnifyingGlass, TextAlignLeft, Warning } from '@phosphor-icons/react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Fold } from '@/components/ui/fold'
import { Switch } from '@/components/ui/switch'
import type { useT } from '@/hooks/use-t'
import type { GrowthEntry, GrowthSummary, GrowthView } from './memory-api'

type T = ReturnType<typeof useT>

/** The element of a block in the list below, so the Summary's marked text can lead to it. */
export const growthRowId = (cardId: string, id: string) => `grow-row-${cardId}-${id}`

/** Text the story put in, and text it took out: the same two looks in the Summary and in a proposal. */
export const NEW_TEXT = 'rounded-sm bg-emerald-500/20 px-0.5 text-foreground box-decoration-clone'
export const OLD_TEXT = 'rounded-sm bg-amber-500/25 px-0.5 text-foreground line-through decoration-foreground/60 box-decoration-clone'

/** "+35 tokens" / "−12 tokens" / "same size", for the closed line. */
const sizeLine = (n: number, t: T) => (n === 0 ? t('mem.grow.sum.same') : t('mem.grow.sum.size', { n: `${n > 0 ? '+' : '−'}${Math.abs(n)}` }))

/**
 * The Summary as the picked chat gets it (Molfar.Vertep#678): the whole prose, the sentences this story replaced marked, and on request
 * what stood there. Read only: a click on a marked sentence goes to its block, which is where it is edited.
 */
export function StorySummary({ cardId, summary, t }: { cardId: string; summary: GrowthSummary; t: T }) {
  const [old, setOld] = useState(false)
  if (!summary.count) return null
  const go = (ids: string[]) => {
    const row = document.getElementById(growthRowId(cardId, ids[ids.length - 1]!))
    row?.scrollIntoView({ block: 'center' })
    row?.focus({ preventScroll: true })
  }
  return (
    <Fold id="mem-grow-summary" stack title={t('mem.grow.sum')} icon={TextAlignLeft} summary={`${t('mem.grow.sum.closed', { n: summary.count })} · ${sizeLine(summary.tokens, t)}`}>
      <div className="flex flex-col gap-3 p-3" data-testid="mem-grow-summary">
        <p className="text-caption text-muted-foreground">{t('mem.grow.sum.hint')}</p>
        <label className="flex min-h-8 items-center gap-2.5 text-caption max-md:min-h-10">
          <Switch size="sm" checked={old} onCheckedChange={setOld} aria-label={t('mem.grow.sum.old')} className="max-md:after:-inset-y-4" />
          {t('mem.grow.sum.old')}
        </label>
        {summary.people.map((who, i) => (
          <div key={i} className="flex min-w-0 flex-col gap-1">
            {who.name && who.name !== summary.people[i - 1]?.name && <h4 className="text-body font-medium">{who.name}</h4>}
            <p className="break-words text-body whitespace-pre-line" data-testid="mem-grow-summary-text">
              {who.pieces.map((p, k) => {
                const ids = p.ids
                if (!ids) return <span key={k}>{p.text}</span>
                return (
                  <span key={k}>
                    {old && <><del className={OLD_TEXT}>{p.was}</del>{' '}</>}
                    <span
                      role="button"
                      tabIndex={0}
                      title={t('mem.grow.sum.go')}
                      className={`${NEW_TEXT} cursor-pointer underline decoration-emerald-600/60 decoration-dotted underline-offset-4 outline-none hover:bg-emerald-500/30 focus-visible:ring-2 focus-visible:ring-ring/60`}
                      onClick={() => go(ids)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(ids) } }}
                    >{p.text}</span>
                  </span>
                )
              })}
            </p>
          </div>
        ))}
      </div>
    </Fold>
  )
}

/** The blocks whose sentence the card no longer says (the Summary was written again, or the lists are sent). */
export const lostGrowth = (data: Pick<GrowthView, 'growth' | 'cites'>): GrowthEntry[] => data.growth.entries.filter((e) => e.kind === 'changed' && !!e.quote && !data.cites?.[e.id])

/** Two or more of them: one request that looks for all. A single one has its own button in its block. */
export function LostSentences({ n, busy, onFind, t }: { n: number; busy: boolean; onFind: () => void; t: T }) {
  if (n < 2) return null
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 sm:flex-row sm:items-center sm:justify-between" role="status" data-testid="mem-grow-lost">
      <p className="flex min-w-0 items-start gap-2 text-caption text-foreground">
        <Warning className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" weight="fill" aria-hidden="true" />
        <span>{t('mem.grow.lost', { n })} {t('mem.grow.lost.hint')}</span>
      </p>
      <Button variant="outline" size="sm" className="shrink-0 max-md:h-10 max-sm:w-full" disabled={busy} onClick={onFind} data-testid="mem-grow-lost-find">
        {busy ? <CircleNotch className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <MagnifyingGlass aria-hidden="true" />}
        {t(busy ? 'mem.grow.cite.find.busy' : 'mem.grow.lost.find')}
      </Button>
    </div>
  )
}

/** Where an accepted block goes on a card that sends a Summary: into the prose, or into the part of its own. Nothing on any other card. */
export function PlaceBadge({ id, data, t }: { id: string; data: GrowthView; t: T }) {
  if (data.anew?.includes(id)) return <Badge variant="outline" className="h-auto w-fit whitespace-normal" data-testid="mem-grow-anew">{t('mem.grow.place.anew')}</Badge>
  if (!data.summary || !data.growth.inject.enabled || data.left?.includes(id)) return null
  const inside = data.placed?.includes(id)
  return (
    <Badge variant="outline" className={`w-fit${inside ? ' border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : ''}`} data-testid="mem-grow-place">
      {t(inside ? 'mem.grow.place.summary' : 'mem.grow.place.part')}
    </Badge>
  )
}
