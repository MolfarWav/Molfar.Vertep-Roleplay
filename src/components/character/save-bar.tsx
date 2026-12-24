// The one way the card editor and the persona page save (Molfar.Vertep#715, the owner's variant B): a bar under the editor
// while there are unsaved changes. It opens into a list with every changed field, what stood there, what stands there now
// and a button that takes back that field alone. Discard can be undone until the next edit.

import { useEffect, useId, useState } from 'react'
import { ArrowCounterClockwise, CaretDown, CaretUp, Check, CheckCircle, CircleNotch, X } from '@phosphor-icons/react'
import type { ChangeRow } from '@/components/character/use-record-draft'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/use-t'
import { excerpts, type Excerpt } from '@/lib/draft-changes'
import { noteSaveBar } from '@/lib/leave-guard'
import { cn } from '@/lib/utils'

function Side({ title, text, tone }: { title: string; text: Excerpt; tone: 'was' | 'now' }) {
  const t = useT()
  const Mark = tone === 'was' ? 'del' : 'ins'
  const empty = !text.pre && !text.mid && !text.post
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{title}</p>
      <p className="text-sm break-words whitespace-pre-wrap">
        {empty ? <span className="text-muted-foreground">{t('cd.empty')}</span> : (
          <>
            {text.pre}
            {text.mid && <Mark className={cn('rounded-sm px-0.5', tone === 'was' ? 'bg-red-500/15 text-red-700 dark:text-red-300' : 'bg-emerald-500/15 text-emerald-700 no-underline dark:text-emerald-300')}>{text.mid}</Mark>}
            {text.post}
          </>
        )}
      </p>
    </div>
  )
}

function Row({ row, busy }: { row: ChangeRow; busy: boolean }) {
  const t = useT()
  const pics = row.image
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-5 gap-y-2 border-b border-border py-3 last:border-0 md:grid-cols-[9rem_minmax(0,1fr)_auto]" data-testid="change-row">
      <p className="self-center text-sm font-semibold break-words md:self-start md:pt-1">{row.label}</p>
      <div className="flex min-w-0 flex-col gap-3 max-md:col-span-2 max-md:row-start-2">
        {pics && (
          <div className="flex gap-5">
            {([['cd.was', pics.before], ['cd.now', pics.after]] as const).map(([k, src]) => (
              <div key={k}>
                <p className="mb-1 text-xs text-muted-foreground">{t(k)}</p>
                {src ? <img src={src} alt="" className="size-16 rounded-md object-cover" /> : <span className="text-sm text-muted-foreground">{t('cd.empty')}</span>}
              </div>
            ))}
          </div>
        )}
        {row.parts.map((p, i) => {
          const x = excerpts(p.before, p.after)
          return (
            <div key={i} className="grid gap-x-5 gap-y-1.5 md:grid-cols-2">
              <Side title={t('cd.was')} text={x.before} tone="was" />
              <Side title={t('cd.now')} text={x.after} tone="now" />
            </div>
          )
        })}
        {!pics && row.parts.length === 0 && <p className="text-sm text-muted-foreground md:pt-1">{t('cd.changedPlain')}</p>}
      </div>
      <Button variant="outline" className="h-9 max-md:h-11" disabled={busy} onClick={row.revert} aria-label={t('cd.putBackAria', { field: row.label })}>
        <ArrowCounterClockwise className="size-4" aria-hidden="true" />{t('cd.putBack')}
      </Button>
    </li>
  )
}

export function SaveBar({ rows, saving, saved, discarded, onSave, onDiscard, onUndo, onForget }: {
  /** the changed fields; empty = nothing to save */
  rows: ChangeRow[]
  saving: boolean
  /** a save has just gone through */
  saved: boolean
  /** Discard has just been pressed and can be undone */
  discarded: boolean
  onSave: () => void
  onDiscard: () => void
  onUndo: () => void
  onForget: () => void
}) {
  const t = useT()
  const listId = useId()
  const [open, setOpen] = useState(false)
  const n = rows.length
  const shown = n > 0 || discarded
  useEffect(() => (shown ? noteSaveBar() : undefined), [shown])

  if (n === 0) {
    if (discarded) return (
      <div role="status" data-testid="save-bar-discarded" className="flex shrink-0 flex-wrap items-center gap-2 border-t border-amber-500/40 bg-amber-500/10 px-4 py-2">
        <span className="min-w-0 flex-1 text-sm font-semibold">{t('cd.discarded')}</span>
        <Button variant="outline" className="h-10 max-md:h-11" onClick={onUndo}><ArrowCounterClockwise className="size-4" aria-hidden="true" />{t('cd.undoDiscard')}</Button>
        <Button variant="ghost" className="size-10 p-0 max-md:size-11" onClick={onForget} aria-label={t('cd.hide')} title={t('cd.hide')}><X className="size-4" aria-hidden="true" /></Button>
      </div>
    )
    if (saved) return (
      <div role="status" data-testid="save-bar-saved" className="flex shrink-0 items-center gap-2 border-t border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm font-semibold">
        <CheckCircle className="size-5 text-emerald-700 dark:text-emerald-300" weight="fill" aria-hidden="true" />{t('cd.saved')}
      </div>
    )
    return null
  }

  return (
    <div role="region" aria-label={t('cd.unsaved')} data-testid="save-bar" className="shrink-0">
      {open && (
        <ul id={listId} className="max-h-[min(20rem,42dvh)] overflow-y-auto border-t border-amber-500/40 bg-popover px-4" data-testid="change-list">
          {rows.map((r) => <Row key={r.id} row={r} busy={saving} />)}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-amber-500/40 bg-amber-500/10 px-4 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <span className="size-2 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
          <Button variant="ghost" className="h-11 min-w-0 gap-2 px-2 text-sm font-semibold" aria-expanded={open} aria-controls={open ? listId : undefined} onClick={() => setOpen(!open)} data-testid="change-toggle">
            <span className="tabular-nums">{t('cd.count', { n })}</span>
            <span className="flex min-w-0 items-center gap-1 font-normal text-muted-foreground">
              {open ? <CaretDown className="size-4 shrink-0" aria-hidden="true" /> : <CaretUp className="size-4 shrink-0" aria-hidden="true" />}
              <span className="truncate">{t(open ? 'cd.hideList' : 'cd.showList')}</span>
            </span>
          </Button>
        </div>
        <Button variant="outline" className="h-13 px-4 text-sm max-md:h-11" disabled={saving} title={t('cd.discardTip')} onClick={onDiscard}>{t('cd.discard')}</Button>
        <Button className="h-13 min-w-64 gap-2.5 px-8 text-[17px] font-bold shadow-sm max-md:h-14 max-md:w-full" disabled={saving} onClick={onSave} data-testid="save-changes">
          {saving
            ? <><CircleNotch className="size-6 animate-spin motion-reduce:animate-none" aria-hidden="true" />{t('cd.saving')}</>
            : <><Check className="size-6" weight="bold" aria-hidden="true" />{t('cd.save')}</>}
        </Button>
      </div>
    </div>
  )
}
