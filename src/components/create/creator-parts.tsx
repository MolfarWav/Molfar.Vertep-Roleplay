// The small pieces of the New character wizard (#629): the step line, a concept, a question, a list typed with commas.

import { useState, type ComponentProps } from 'react'
import { ArrowsClockwise, CaretLeft, CaretRight, Check, CircleNotch, PushPin } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TONES } from '@/components/ui/tone'
import { useT } from '@/hooks/use-t'
import type { ConceptSlot, CreatorStep } from '@/lib/creator/draft'
import type { CrQuestion } from '@/lib/creator/packs/character.js'
import { cn } from '@/lib/utils'

export type Key = Parameters<ReturnType<typeof useT>>[0]
export const STEPS: readonly CreatorStep[] = ['idea', 'concepts', 'card']
const STEP_NAME: Record<CreatorStep, Key> = { idea: 'characters.create.stepIdea', concepts: 'characters.create.stepConcepts', card: 'characters.create.stepCard' }

/** Idea > Concepts > Card. A step that has something in it can be opened; nothing is spent by moving. */
export function StepLine({ step, open, onStep }: { step: CreatorStep; open: Record<CreatorStep, boolean>; onStep: (s: CreatorStep) => void }) {
  const t = useT()
  const at = STEPS.indexOf(step)
  return (
    <nav aria-label={t('characters.create.stepsAria')} className="max-md:basis-full">
      <p className="sr-only md:hidden">{t('characters.create.stepOf', { n: at + 1 })}</p>
      <ol className="flex items-center gap-1 max-md:gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-1 max-md:flex-1">
            {i > 0 && <CaretRight className="size-3.5 shrink-0 text-muted-foreground max-md:hidden" aria-hidden="true" />}
            <button
              type="button"
              disabled={!open[s] && s !== step}
              aria-current={s === step ? 'step' : undefined}
              onClick={() => onStep(s)}
              className={cn('flex min-h-8 items-center gap-1.5 rounded-full px-2 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 max-md:min-h-10 max-md:w-full max-md:flex-col max-md:items-stretch max-md:text-left max-md:justify-center max-md:gap-1 max-md:rounded-md max-md:px-0',
                s === step ? 'font-semibold text-foreground' : 'text-muted-foreground enabled:hover:text-foreground')}
            >
              <span aria-hidden="true" className={cn('h-1 rounded-full md:hidden', i <= at ? 'bg-cta' : 'bg-muted')} />
              <span aria-hidden="true" className={cn('flex size-5 items-center justify-center rounded-full border text-caption max-md:hidden', s === step ? 'border-cta bg-cta text-cta-foreground' : 'border-border')}>
                {i < at ? <Check weight="bold" className="size-3" /> : i + 1}
              </span>
              <span>{t(STEP_NAME[s])}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** One concept with its versions. A trait is a button: tapped, it is a pinned fact. */
export function ConceptCard({ slot, picked, busy, disabled, pins, phone, onPick, onAnother, onVersion, onTrait }: {
  slot: ConceptSlot; picked: boolean; busy: boolean; disabled: boolean; pins: string[]; /** the only one on screen, so it is the chosen one */ phone: boolean
  onPick: () => void; onAnother: () => void; onVersion: (by: 1 | -1) => void; onTrait: (trait: string) => void
}) {
  const t = useT()
  const c = slot.versions[slot.at]
  if (!c) return null
  const pinned = (tr: string) => pins.some((p) => p.toLowerCase() === tr.trim().toLowerCase())
  const facts = ([['pressure', c.pressure], ['contradiction', c.contradiction], ['hook', c.hook], ['look', c.look]] as const).filter(([, v]) => v)
  return (
    <article aria-label={c.name} aria-busy={busy} className={cn('flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-3.5', picked && !phone ? 'border-cta bg-cta/5 ring-1 ring-cta' : 'border-border')} data-testid="creator-concept">
      <header className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1.5 text-caption text-muted-foreground">
          <span className="min-w-0 truncate">{c.angle}</span>
          {c.arc && <span className={cn('rounded-full border px-2', TONES.violet.chip)}>{t(`characters.create.arc.${c.arc}` as Key)}</span>}
        </div>
        <h3 className="text-lg font-bold leading-tight">{c.name}</h3>
        {(c.pronouns || c.ageBand) && <p className="text-xs text-muted-foreground">{[c.pronouns, c.ageBand].filter(Boolean).join(' · ')}</p>}
      </header>
      <p className="text-sm">{c.summary}</p>
      <dl className="grid gap-2 text-xs">
        {facts.map(([k, v]) => (
          <div key={k}><dt className="font-semibold">{t(`characters.create.${k}` as Key)}</dt><dd className="text-muted-foreground">{v}</dd></div>
        ))}
      </dl>
      {c.traits.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {c.traits.map((tr) => (
            <button key={tr} type="button" aria-pressed={pinned(tr)} onClick={() => onTrait(tr)} className={cn('inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 max-md:min-h-10', pinned(tr) ? 'border-cta/50 bg-cta/15 font-semibold' : 'border-border text-muted-foreground hover:text-foreground')} data-testid="creator-trait">
              {pinned(tr) && <PushPin weight="fill" className="size-3" aria-hidden="true" />}{tr}
            </button>
          ))}
        </div>
      )}
      <footer className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <Button variant="outline" className="h-9 max-md:h-11" disabled={disabled} onClick={onAnother} data-testid="creator-reroll-one">
          {busy ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <ArrowsClockwise className="size-4" aria-hidden="true" />}{t('characters.create.rerollOne')}
        </Button>
        {slot.versions.length > 1 && (
          <span className="flex items-center text-xs text-muted-foreground" data-testid="creator-versions">
            <Button variant="ghost" size="icon" className="max-md:size-10" disabled={slot.at === 0} onClick={() => onVersion(-1)} aria-label={t('characters.create.versionBefore')}><CaretLeft className="size-4" aria-hidden="true" /></Button>
            <span className="tabular-nums">{t('characters.create.versionOf', { n: slot.at + 1, total: slot.versions.length })}</span>
            <Button variant="ghost" size="icon" className="max-md:size-10" disabled={slot.at === slot.versions.length - 1} onClick={() => onVersion(1)} aria-label={t('characters.create.versionNext')}><CaretRight className="size-4" aria-hidden="true" /></Button>
          </span>
        )}
        {!phone && (
          <Button variant={picked ? 'tonal' : 'outline'} className="ml-auto h-9" aria-pressed={picked} onClick={onPick} data-testid="creator-concept-tab">
            {picked && <Check weight="bold" className="size-4" aria-hidden="true" />}{t(picked ? 'characters.create.chosen' : 'characters.create.choose')}
          </Button>
        )}
      </footer>
    </article>
  )
}

/** A question the model asked: one of its answers, or the user's own. */
export function QuestionBox({ q, value, onChange }: { q: CrQuestion; value: string; onChange: (v: string) => void }) {
  const t = useT()
  const own = value && !q.options.includes(value) ? value : ''
  return (
    <fieldset className="flex min-w-0 flex-col gap-2 rounded-xl border border-border p-3">
      <legend className="sr-only">{q.q}</legend>
      <p className="text-sm font-medium" aria-hidden="true">{q.q}</p>
      <div className="flex flex-wrap gap-1.5">
        {q.options.map((o) => (
          <button key={o} type="button" aria-pressed={value === o} onClick={() => onChange(value === o ? '' : o)} className={cn('min-h-9 rounded-full border px-3 py-1 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/60 max-md:min-h-11', value === o ? 'border-cta bg-cta/15 font-semibold' : 'border-border text-muted-foreground hover:text-foreground')} data-testid="creator-answer">{o}</button>
        ))}
      </div>
      <Input value={own} maxLength={120} onChange={(e) => onChange(e.target.value)} placeholder={t('characters.create.ownAnswer')} aria-label={`${q.q}: ${t('characters.create.ownAnswer')}`} className="h-9 text-base max-md:h-11 md:text-sm" />
    </fieldset>
  )
}

/** A list typed with commas. What is typed stays as typed while the field has the focus, so a comma can be written. */
export function CommaInput({ value, onChange, ...props }: { value: string[]; onChange: (v: string[]) => void } & Omit<ComponentProps<typeof Input>, 'value' | 'onChange'>) {
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <Input
      {...props}
      value={typed ?? value.join(', ')}
      onChange={(e) => { setTyped(e.target.value); onChange([...new Set(e.target.value.split(',').map((x) => x.trim()).filter(Boolean))]) }}
      onBlur={() => setTyped(null)}
    />
  )
}
