// The "starting pair" of one Relationships row on a card (#612): how the character and the person named stand when a new chat begins,
// between the two of them (not toward the user: that is the Soul). Closeness, feeling and ties; the closeness and the ties are the
// Dashboard pair editor's own controls. Nothing here is saved by a button: each change goes into the row, like the other fields.
import { useId, useState } from 'react'
import { CaretDown } from '@phosphor-icons/react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { RungField, TiesField, pairRadio, type DraftTie } from '@/components/dashboard/dash-pair-fields'
import { rungKey } from '@/components/dashboard/dash-pair-data'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { PAIR_FEELS, pairCleanTies, pairFeelWord, pairRungIndex, pairStartState, type PairFeelWord, type PairTie } from '@/lib/pair-ties.js'
import { cn } from '@/lib/utils'

/** What a row says about its pair, apart from the words: closeness, feeling and ties, each optional. */
export interface PairStart { rung?: number; feel?: number; ties?: PairTie[] }

const feelKey = (word: PairFeelWord): MsgKey => `ct.pair.feel.${word}`

export function CardPairFields({ row, onChange, label }: { row: PairStart; onChange: (patch: PairStart) => void; label: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const rung = pairRungIndex(row.rung)
  const word = pairFeelWord(row.feel)
  const [drafts, setDrafts] = useState<DraftTie[]>(() => pairCleanTies(row.ties).map((tie, id) => ({ ...tie, id })))
  const start = pairStartState(row.rung, row.feel)
  const startRung = start.rung === undefined ? '' : t(rungKey(start.rung))
  const startFeel = start.feel === undefined ? '' : t(feelKey(pairFeelWord(start.feel) as PairFeelWord)).toLowerCase()
  const state = [startRung, startFeel, ...pairCleanTies(row.ties).map((tie) => tie.label || t(`dash.pair.tie.${tie.type}` as MsgKey).toLowerCase())].filter(Boolean)
  const set = row.rung !== undefined || row.feel !== undefined || (row.ties?.length ?? 0) > 0
  const group = useId()
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="min-w-0" data-testid="card-pair">
      <CollapsibleTrigger
        className="flex min-h-10 w-full min-w-0 items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 text-left text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`${t('ct.pair.title')}: ${label}`}
      >
        <span className="shrink-0 font-semibold">{t('ct.pair.title')}</span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground" data-testid="card-pair-summary">{set ? state.join(' · ') : t('ct.pair.none')}</span>
        <CaretDown aria-hidden="true" className={cn('size-4 shrink-0 text-foreground transition-transform', open && 'rotate-180')} />
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2 flex min-w-0 flex-col gap-3 border-l-2 border-border pl-3">
        <p className="text-xs text-muted-foreground">{t('ct.pair.hint')}</p>
        <RungField soft value={rung < 0 ? null : rung} unsetLabel={t('ct.pair.unset')} onChange={(next) => onChange({ rung: next ?? undefined })} />
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-xs font-semibold">{t('ct.pair.feeling')}</legend>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            <label className={pairRadio(true)}>
              <input type="radio" name={group} checked={word === ''} onChange={() => onChange({ feel: undefined })} className="shrink-0 accent-cta" />
              {t('ct.pair.unset')}
            </label>
            {PAIR_FEELS.map((f) => (
              <label key={f.id} className={pairRadio(true)}>
                <input type="radio" name={group} checked={word === f.id} onChange={() => onChange({ feel: f.feel })} className="shrink-0 accent-cta" />
                {t(feelKey(f.id))}
              </label>
            ))}
          </div>
          {word !== '' && PAIR_FEELS.find((f) => f.id === word)?.feel !== row.feel && <p className="mt-1 text-xs text-muted-foreground">{t('ct.pair.feelNumber', { n: row.feel ?? 0 })}</p>}
        </fieldset>
        {set && state.length > 0 && <p className="text-xs font-semibold" data-testid="card-pair-starts">{t('ct.pair.starts', { state: state.join(', ') })}</p>}
        {start.note === 'cold' && <p className="text-xs text-amber-700 dark:text-amber-300" data-testid="card-pair-clamp">{t('ct.pair.clamp.cold')}</p>}
        {start.note === 'floor' && start.feel !== undefined && <p className="text-xs text-amber-700 dark:text-amber-300" data-testid="card-pair-clamp">{t('ct.pair.clamp.floor', { feel: t(feelKey(pairFeelWord(start.feel) as PairFeelWord)).toLowerCase() })}</p>}
        <TiesField
          soft
          ties={drafts}
          onChange={(next) => {
            setDrafts(next)
            // a row with no type yet waits in the form and is left out of the card until it has one
            const clean = pairCleanTies(next.filter((tie) => tie.type))
            onChange({ ties: clean.length ? clean : undefined })
          }}
        />
        {drafts.length === 0 && <p className="text-xs text-muted-foreground">{t('ct.pair.tiesAuto')}</p>}
      </CollapsibleContent>
    </Collapsible>
  )
}
