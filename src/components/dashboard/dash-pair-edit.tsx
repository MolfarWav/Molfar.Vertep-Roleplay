import { useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/use-t'
import type { Edge } from '@/lib/dashboard'
import { pairCleanTies, type PairTie } from '@/lib/pair-ties.js'
import { mirrorBlocked, mirrorChange, tieKey } from './dash-pair-data'
import { RungField, TiesField, pairSelect, type DraftTie } from './dash-pair-fields'

export { pairSelect }

export function PairEditor({ edge, other, from, to, pending, serverError, onSave, onCancel }: {
  edge?: Edge
  /** the opposite direction: a two-sided tie saved here is written there too */
  other?: Edge
  from: string
  to: string
  pending: boolean
  serverError?: string
  onSave: (rung: number, ties: PairTie[]) => void
  onCancel: () => void
}) {
  const t = useT()
  // a pair with no closeness yet starts with none chosen: saving would otherwise lock it at "Stranger" by hand
  const [rung, setRung] = useState<number | null>(typeof edge?.rung === 'number' ? edge.rung : null)
  const [ties, setTies] = useState<DraftTie[]>(() => pairCleanTies(edge?.ties).map((tie, id) => ({ ...tie, id })))
  const [error, setError] = useState('')
  const errorId = useId()
  // a refused save names the field and moves the keyboard to it (#576, screen-reader pass)
  const [missingTies, setMissingTies] = useState(false)
  const form = useRef<HTMLFormElement | null>(null)

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMissingTies(false)
    if (rung === null) {
      setError(t('dash.pair.rungRequired'))
      form.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus()
      return
    }
    if (ties.some((tie) => !tie.type)) {
      setError(t('dash.pair.tieTypeRequired'))
      setMissingTies(true)
      const index = ties.findIndex((tie) => !tie.type)
      form.current?.querySelector('[data-tie-list]')?.querySelectorAll('select')[index]?.focus()
      return
    }
    const clean = pairCleanTies(ties)
    if (ties.some((tie) => tie.type === 'other' && !tie.label?.trim())) {
      setError(t('dash.pair.labelRequired'))
      return
    }
    if (clean.length !== ties.length) {
      setError(t('dash.pair.tieDuplicate'))
      return
    }
    setError('')
    onSave(rung, clean)
  }

  // what saving does on the other side, shown before it happens
  const change = mirrorChange(pairCleanTies(ties.filter((tie) => tie.type)), other?.ties)
  // a mirrored tie needs a free slot on the other side: say so now, not after a refused save
  const blocked = mirrorBlocked(pairCleanTies(ties.filter((tie) => tie.type)), other?.ties)
  // a tie word reads inside a sentence: lower case, and the card's or player's own label as written
  const names = (list: PairTie[]) => list.map((tie) => tie.label || t(tieKey(tie)).toLowerCase()).join(', ')
  const alsoOther = [
    change.remove.length ? t('dash.pair.alsoRemove', { ties: names(change.remove) }) : '',
    change.add.length ? t('dash.pair.alsoAdd', { ties: names(change.add) }) : '',
  ].filter(Boolean).join('; ')

  return (
    <form ref={form} onSubmit={save} className="flex min-w-0 flex-col gap-3" data-testid="dash-pair-edit">
      <p className="text-xs text-muted-foreground" data-testid="dash-pair-now">{t(edge?.by === 'player' ? 'dash.pair.nowManual' : 'dash.pair.nowAuto')}</p>
      <fieldset disabled={pending} className="flex min-w-0 flex-col gap-3 disabled:opacity-70">
        <RungField value={rung} onChange={setRung} />
        <TiesField ties={ties} onChange={setTies} missing={missingTies} errorId={errorId} />
      </fieldset>
      {blocked && <p role="alert" className="break-words text-sm text-destructive" data-testid="dash-pair-blocked">{t('dash.pair.reverseTieLimit')}</p>}
      {alsoOther && !blocked && <p className="break-words text-xs font-semibold text-amber-700 dark:text-amber-300" aria-live="polite" data-testid="dash-pair-also">{t('dash.pair.alsoOther', { name: to, changes: alsoOther })}</p>}
      <p className="text-xs text-muted-foreground">{t('dash.pair.lockHint')}</p>
      {(error || serverError) && <p role="alert" id={errorId} className="break-words text-sm text-destructive">{error || serverError}</p>}
      <div className="sticky bottom-0 flex flex-wrap gap-2 border-t border-border bg-popover pt-2">
        <Button type="submit" size="lg" className="rounded-none" disabled={pending || blocked}>
          {t(pending ? 'fg.saving' : 'dash.set.save')}
        </Button>
        <Button variant="ghost" type="button" className="min-h-11 rounded-none" disabled={pending} onClick={onCancel}>
          {t('dash.cal.cancel')}
        </Button>
      </div>
    </form>
  )
}
