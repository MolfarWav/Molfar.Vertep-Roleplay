import { useState } from 'react'
import { CircleNotch, MagnifyingGlass } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import type { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import type { GrowthCite, GrowthEntry } from './memory-api'
import { NEW_TEXT } from './memory-growth-summary'

type T = ReturnType<typeof useT>

/** Asks the model for the sentence a block replaces: true when one was found and kept, false when none, null when it failed. */
export type FindInCard = (id: string) => Promise<boolean | null>

/**
 * What a "changed" block replaces in the card: the card's own line with the replaced sentence marked, and the switch that leaves it
 * out of the prompt. With no sentence marked yet: the button that asks the model for it. A "something new" block shows only that
 * button, in a quieter form: the model may have called it new while the card already says the thing, and a hit makes it an update.
 * An exception shows nothing here: the card's line stays, it still holds with everyone else.
 * A sentence of the Summary is not left out but said anew where it stands, so a proposal shows its text there too.
 */
export function GrowthCiteBox({ e, cite, t, busy, onCut, onFind }: { e: GrowthEntry; cite?: GrowthCite; t: T; busy: boolean; onCut: (cut: boolean) => void; onFind?: FindInCard }) {
  const [searching, setSearching] = useState(false)
  const [nothing, setNothing] = useState(false)
  const isNew = e.kind !== 'changed'
  const proposed = e.state === 'proposed'
  const cut = e.cut !== false

  const find = async () => {
    if (!onFind || searching) return
    setSearching(true)
    setNothing(false)
    try {
      if ((await onFind(e.id)) === false) setNothing(true)
    } finally {
      setSearching(false)
    }
  }
  const findButton = onFind && (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Button variant={isNew ? 'ghost' : 'outline'} size="sm" className="w-fit max-md:h-10" disabled={searching} onClick={() => void find()} data-testid="mem-grow-find">
          {searching ? <CircleNotch className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <MagnifyingGlass aria-hidden="true" />}
          {t(searching ? 'mem.grow.cite.find.busy' : 'mem.grow.cite.find')}
        </Button>
        <span className="text-caption text-muted-foreground">{t(isNew ? 'mem.grow.cite.find.new.hint' : 'mem.grow.cite.find.hint')}</span>
      </div>
      {nothing && <p className="text-caption text-muted-foreground" role="status" data-testid="mem-grow-find-none">{t(isNew ? 'mem.grow.cite.notFound.new' : 'mem.grow.cite.notFound')}</p>}
    </div>
  )

  if (e.kind === 'except') return null

  if (!e.quote) return findButton || null

  if (!cite) {
    return (
      <div className="flex flex-col gap-1.5 rounded-md border border-dashed border-border p-2" data-testid="mem-grow-cite-gone">
        <p className="text-caption text-muted-foreground">{t('mem.grow.cite.gone')}</p>
        <p className="break-words text-caption text-muted-foreground line-through">{e.quote}</p>
        {findButton}
      </div>
    )
  }

  const struck = cut && e.on
  const label = cite.summary ? t('mem.grow.cite.place') : t(proposed ? 'mem.grow.cite.cut.proposed' : 'mem.grow.cite.cut')
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-dashed border-border bg-muted/40 p-2" data-testid="mem-grow-cite">
      <span className="text-caption font-medium text-muted-foreground">{cite.summary ? t('mem.grow.cite.title.summary') : t('mem.grow.cite.title', { field: t(`mem.grow.cite.field.${cite.field}` as MsgKey) })}</span>
      <p className="break-words text-caption whitespace-pre-line text-muted-foreground">
        {cite.before}
        <mark className={`rounded-sm bg-amber-500/25 px-0.5 text-foreground box-decoration-clone${struck ? ' line-through decoration-foreground/60' : ''}`}>{cite.quote}</mark>
        {cite.summary && proposed && cut && <>{' '}<ins className={`${NEW_TEXT} no-underline`} data-testid="mem-grow-cite-new">{e.text}</ins></>}
        {cite.after}
      </p>
      <label className="flex min-h-8 items-start gap-2.5 text-caption max-md:min-h-10">
        <Switch size="sm" checked={cut} disabled={busy} onCheckedChange={onCut} aria-label={label} className="mt-0.5 max-md:after:-inset-y-4" />
        <span className="flex min-w-0 flex-col">
          <span>{label}</span>
          <span className="text-muted-foreground">{!cut ? t('mem.grow.cite.cut.off') : cite.summary ? t('mem.grow.cite.place.on') : t('mem.grow.cite.cut.on', { n: cite.tokens })}</span>
        </span>
      </label>
    </div>
  )
}
