import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Plus, X } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useT } from '@/hooks/use-t'
import type { Edge } from '@/lib/dashboard'
import { PAIR_RUNGS, PAIR_TIES_MAX, PAIR_TIE_LABEL_CHARS, PAIR_TIE_TYPES, pairCleanTies, type PairTie, type PairTieType } from '@/lib/pair-ties.js'
import { mirrorBlocked, mirrorChange, rungKey, tieKey } from './dash-pair-data'

export const pairSelect = 'h-8 min-w-0 max-w-full border border-input bg-background px-2 text-foreground focus-visible:outline-2 focus-visible:outline-ring max-md:h-10'
const TIE_TYPES = Object.keys(PAIR_TIE_TYPES) as PairTieType[]
/** A tie being edited: a new one has no type yet, so nothing is chosen for the player. */
type DraftTie = { id: number; type: PairTieType | ''; label?: string }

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
  const group = useId()
  // a pair with no closeness yet starts with none chosen: saving would otherwise lock it at "Stranger" by hand
  const [rung, setRung] = useState<number | null>(typeof edge?.rung === 'number' ? edge.rung : null)
  const [ties, setTies] = useState<DraftTie[]>(() => pairCleanTies(edge?.ties).map((tie, id) => ({ ...tie, id })))
  const nextId = useRef(ties.length)
  // a new tie row takes the keyboard focus: it appears above the Add button, which would otherwise keep it
  const tieList = useRef<HTMLDivElement | null>(null)
  const focusNewTie = useRef(false)
  useEffect(() => {
    if (!focusNewTie.current) return
    focusNewTie.current = false
    const selects = tieList.current?.querySelectorAll('select')
    selects?.[selects.length - 1]?.focus()
  }, [ties.length])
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
      tieList.current?.querySelectorAll('select')[index]?.focus()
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
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-xs font-semibold">{t('dash.pair.closeness')}</legend>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {PAIR_RUNGS.map((level, index) => (
              <label key={level} className="flex min-h-10 cursor-pointer items-center gap-2 border border-border px-2 py-1 text-xs break-words has-checked:border-cta has-checked:bg-cta/10 has-focus-visible:ring-2 has-focus-visible:ring-ring">
                <input type="radio" name={group} value={index} checked={rung === index} onChange={() => setRung(index)} className="shrink-0 accent-cta" />
                {t(rungKey(index))}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-xs font-semibold">{t('dash.pair.ties', { n: ties.length, max: PAIR_TIES_MAX })}</legend>
          <div className="flex flex-col gap-2" ref={tieList}>
            {ties.map((tie, index) => {
              const inverse = tie.type ? PAIR_TIE_TYPES[tie.type].inverse : undefined
              return (
                <div key={tie.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1">
                  <select
                    className={pairSelect} aria-label={t('dash.pair.tieType', { n: index + 1 })} value={tie.type}
                    aria-invalid={missingTies && !tie.type ? true : undefined} aria-describedby={missingTies && !tie.type ? errorId : undefined}
                    onChange={(event) => setTies(ties.map((current, i) => i === index ? { id: tie.id, type: event.target.value as PairTieType } : current))}
                  >
                    {!tie.type && <option value="" disabled>{t('dash.pair.tieChoose')}</option>}
                    {TIE_TYPES.map((type) => <option key={type} value={type}>{t(tieKey({ type }))}</option>)}
                  </select>
                  <Button
                    variant="ghost" size="icon" type="button" className="rounded-none max-md:size-10"
                    aria-label={t('dash.pair.removeTie', { n: index + 1 })}
                    onClick={() => setTies(ties.filter((_, i) => i !== index))}
                  ><X aria-hidden="true" /></Button>
                  {tie.type === 'other' && (
                    <Input
                      className="col-span-2 rounded-none max-md:h-10" required maxLength={PAIR_TIE_LABEL_CHARS}
                      aria-label={t('dash.pair.tieLabel', { n: index + 1 })} placeholder={t('dash.pair.tiePlaceholder')}
                      value={tie.label ?? ''} onChange={(event) => setTies(ties.map((current, i) => i === index ? { ...current, label: event.target.value } : current))}
                    />
                  )}
                  <span className="col-span-2 text-xs text-muted-foreground">
                    {!tie.type ? '' : inverse ? t('dash.pair.mirrors', { tie: t(tieKey({ type: inverse })) }) : t('dash.pair.oneSided')}
                  </span>
                </div>
              )
            })}
          </div>
          <Button
            variant="outline" type="button" className="mt-2 rounded-none max-md:min-h-10"
            disabled={ties.length >= PAIR_TIES_MAX} onClick={() => { focusNewTie.current = true; setTies([...ties, { type: '', id: nextId.current++ }]) }}
          ><Plus aria-hidden="true" />{t('dash.pair.addTie')}</Button>
          {ties.length >= PAIR_TIES_MAX && <p className="mt-1 text-xs text-muted-foreground">{t('dash.pair.tieLimit')}</p>}
        </fieldset>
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
