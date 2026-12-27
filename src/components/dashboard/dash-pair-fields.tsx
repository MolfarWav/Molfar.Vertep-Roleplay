// The two controls of a pair that the Dashboard's pair editor and the Profile tab's "starting pair" share (#612): the closeness
// choice and the list of ties. One implementation, so a new rung or tie type shows up in both.
import { useEffect, useId, useRef } from 'react'
import { Plus, X } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'
import type { MsgKey } from '@/lib/i18n'
import { PAIR_FEELS, PAIR_RUNGS, PAIR_TIES_MAX, PAIR_TIE_LABEL_CHARS, PAIR_TIE_TYPES, pairFeelWord, type PairTieType } from '@/lib/pair-ties.js'
import { rungKey, tieKey } from './dash-pair-data'

/** The button of a select in the pair windows (square, like the Dashboard around it). */
export const pairSelect = 'min-w-0 max-w-full rounded-none font-normal text-foreground max-md:data-[size=default]:h-10'
/** The type select of each tie row, in order, inside `data-tie-list`. */
export const TIE_SELECT = '[data-slot="select-trigger"]'
const TIE_TYPES = Object.keys(PAIR_TIE_TYPES) as PairTieType[]
/** A tie being edited: a new one has no type yet, so nothing is chosen for the player. */
export type DraftTie = { id: number; type: PairTieType | ''; label?: string }

/** One choice of a radio grid: a bordered box that fills when checked (`soft`: rounded corners). */
export const pairRadio = (soft: boolean) => `${soft ? 'rounded-lg ' : ''}flex min-h-10 cursor-pointer items-center gap-2 border border-border px-2 py-1 text-xs break-words has-checked:border-cta has-checked:bg-cta/10 has-focus-visible:ring-2 has-focus-visible:ring-ring`

/** The seven closeness levels as a radio grid. `unsetLabel` adds a first choice that clears it (a card may leave closeness out). */
export function RungField({ value, onChange, unsetLabel, soft = false }: { value: number | null; onChange: (rung: number | null) => void; unsetLabel?: string; /** rounded corners, like the card form around it */ soft?: boolean }) {
  const t = useT()
  const group = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs font-semibold">{t('dash.pair.closeness')}</legend>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {unsetLabel && (
          <label className={pairRadio(soft)}>
            <input type="radio" name={group} checked={value === null} onChange={() => onChange(null)} className="shrink-0 accent-cta" />
            {unsetLabel}
          </label>
        )}
        {PAIR_RUNGS.map((level, index) => (
          <label key={level} className={pairRadio(soft)}>
            <input type="radio" name={group} value={index} checked={value === index} onChange={() => onChange(index)} className="shrink-0 accent-cta" />
            {t(rungKey(index))}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * The ties of one side: a type each (and a label for `other`), added and removed one by one. `ties` are drafts, so a new row can wait for its
 * type; the owner decides what a draft without a type means (the Dashboard refuses to save it, the card leaves it out until it is chosen).
 * `missing` marks the rows with no type after a refused save and points them at `errorId`. The rows sit in an element with `data-tie-list`.
 */
export function TiesField({ ties, onChange, missing = false, errorId, soft = false }: { ties: DraftTie[]; onChange: (ties: DraftTie[]) => void; missing?: boolean; errorId?: string; /** rounded corners, like the card form around it */ soft?: boolean }) {
  const square = soft ? '' : 'rounded-none'
  const t = useT()
  const nextId = useRef(ties.reduce((top, tie) => Math.max(top, tie.id + 1), 0))
  // a new tie row takes the keyboard focus: it appears above the Add button, which would otherwise keep it
  const tieList = useRef<HTMLDivElement | null>(null)
  const focusNewTie = useRef(false)
  useEffect(() => {
    if (!focusNewTie.current) return
    focusNewTie.current = false
    const selects = tieList.current?.querySelectorAll<HTMLElement>(TIE_SELECT)
    selects?.[selects.length - 1]?.focus()
  }, [ties.length])
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs font-semibold">{t('dash.pair.ties', { n: ties.length, max: PAIR_TIES_MAX })}</legend>
      <div className="flex flex-col gap-2" ref={tieList} data-tie-list>
        {ties.map((tie, index) => {
          const inverse = tie.type ? PAIR_TIE_TYPES[tie.type].inverse : undefined
          return (
            <div key={tie.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1">
              <Select value={tie.type} onValueChange={(type) => onChange(ties.map((current, i) => i === index ? { id: tie.id, type: type as PairTieType } : current))}>
                <SelectTrigger
                  className={cn(pairSelect, 'w-full', soft && 'rounded-lg')} aria-label={t('dash.pair.tieType', { n: index + 1 })}
                  aria-invalid={missing && !tie.type ? true : undefined} aria-describedby={missing && !tie.type ? errorId : undefined}
                ><SelectValue placeholder={t('dash.pair.tieChoose')} /></SelectTrigger>
                <SelectContent wide>
                  {TIE_TYPES.map((type) => <SelectItem key={type} value={type}>{t(tieKey({ type }))}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button
                variant="ghost" size="icon" type="button" className={cn(square, 'max-md:size-10')}
                aria-label={t('dash.pair.removeTie', { n: index + 1 })}
                onClick={() => onChange(ties.filter((_, i) => i !== index))}
              ><X aria-hidden="true" /></Button>
              {tie.type === 'other' && (
                <Input
                  className={cn('col-span-2 max-md:h-10', square)} required maxLength={PAIR_TIE_LABEL_CHARS}
                  aria-label={t('dash.pair.tieLabel', { n: index + 1 })} placeholder={t('dash.pair.tiePlaceholder')}
                  value={tie.label ?? ''} onChange={(event) => onChange(ties.map((current, i) => i === index ? { ...current, label: event.target.value } : current))}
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
        variant="outline" type="button" className={cn('mt-2 max-md:min-h-10', square)}
        disabled={ties.length >= PAIR_TIES_MAX} onClick={() => { focusNewTie.current = true; onChange([...ties, { type: '', id: nextId.current++ }]) }}
      ><Plus aria-hidden="true" />{t('dash.pair.addTie')}</Button>
      {ties.length >= PAIR_TIES_MAX && <p className="mt-1 text-xs text-muted-foreground">{t('dash.pair.tieLimit')}</p>}
    </fieldset>
  )
}

/** The feeling a card states for one side of a pair: five words (each a fixed number) or none. A hand-written number off the grid is kept and shown
 *  as its nearest word with "Saved as n". */
export function FeelField({ value, onChange, soft = false }: { value: number | null; onChange: (feel: number | null) => void; soft?: boolean }) {
  const t = useT()
  const group = useId()
  const word = value === null ? '' : pairFeelWord(value)
  const exact = PAIR_FEELS.find((f) => f.id === word)?.feel === value
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs font-semibold">{t('ct.pair.feeling')}</legend>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        <label className={pairRadio(soft)}>
          <input type="radio" name={group} checked={word === ''} onChange={() => onChange(null)} className="shrink-0 accent-cta" />
          {t('ct.pair.unset')}
        </label>
        {PAIR_FEELS.map((f) => (
          <label key={f.id} className={pairRadio(soft)}>
            <input type="radio" name={group} checked={word === f.id} onChange={() => onChange(f.feel)} className="shrink-0 accent-cta" />
            {t(`ct.pair.feel.${f.id}` as MsgKey)}
          </label>
        ))}
      </div>
      {word !== '' && !exact && <p className="mt-1 text-xs text-muted-foreground">{t('ct.pair.feelNumber', { n: value ?? 0 })}</p>}
    </fieldset>
  )
}
