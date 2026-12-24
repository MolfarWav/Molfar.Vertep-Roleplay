// The small pieces of the New character wizard (#629): its window's head, the step line, a choice, the silhouette that
// stands in for a portrait, a concept, a question, a list typed with commas.

import { useState, type ComponentProps, type ReactNode } from 'react'
import { ArrowClockwise, CaretLeft, CaretRight, Check, CircleNotch, LockSimple, User, X } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { TONES, type ToneName } from '@/components/ui/tone'
import { useIsMobile } from '@/hooks/use-mobile'
import { useT } from '@/hooks/use-t'
import type { ConceptSlot, CreatorStep } from '@/lib/creator/draft'
import type { CrConcept, CrQuestion } from '@/lib/creator/packs/character.js'
import { cn } from '@/lib/utils'

export type Key = Parameters<ReturnType<typeof useT>>[0]
export const STEPS: readonly CreatorStep[] = ['idea', 'concepts', 'card']
export const STEP_NAME: Record<CreatorStep, Key> = { idea: 'characters.create.stepIdea', concepts: 'characters.create.stepConcepts', card: 'characters.create.stepCard' }

/** The call-to-action colour as ink: readable on a light background too. */
export const CTA_INK = 'text-[color-mix(in_oklch,var(--cta),var(--foreground)_35%)] dark:text-cta'
/** A button inside a step (not the step's own ones in the foot). */
export const SMALL = 'h-9 text-base max-md:h-11 max-md:text-sm'
/** The frame of every window of the wizard, the same as the app's own windows. */
export const WINDOW = 'flex flex-col gap-0 overflow-hidden border border-primary/50 bg-background p-0 text-foreground shadow-2xl ring-0'

/** A chip that is only an outline in its colour. */
export const Chip = ({ tone, className, ...props }: ComponentProps<'span'> & { tone: ToneName }) => (
  <span {...props} className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-px text-caption', TONES[tone].chip, 'bg-transparent', className)} />
)

/** One of a few answers, all of them in sight. */
export function Opt({ on, className, ...props }: ComponentProps<'button'> & { on: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      {...props}
      className={cn('inline-flex min-h-9 items-center rounded-lg border px-3 py-1 text-left text-base outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 disabled:cursor-default disabled:opacity-60 max-md:min-h-11 max-md:text-sm',
        on ? cn('border-cta bg-cta/15 font-semibold', CTA_INK) : 'border-border bg-card enabled:hover:bg-muted', className)}
    />
  )
}

export const Box = ({ className, ...props }: ComponentProps<'div'>) => <div {...props} className={cn('min-w-0 rounded-xl border border-border bg-card p-3.5', className)} />

/** One colour per place on the concepts step; the chosen one goes along to the card. */
const FACES = ['from-cyan-700 to-cyan-950', 'from-amber-700 to-amber-950', 'from-violet-700 to-violet-950'] as const
/** The portrait, or a silhouette while there is none. Decoration: the name is always beside it. */
export function Face({ at, src, className }: { at: number; src?: string; className?: string }) {
  if (src) return <img src={src} alt="" className={cn('shrink-0 rounded-lg object-cover object-top', className)} />
  return (
    <span aria-hidden="true" className={cn('block shrink-0 overflow-hidden rounded-lg bg-linear-to-br saturate-65', FACES[at % FACES.length], className)}>
      <svg viewBox="0 0 100 130" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" className="block fill-white/25" aria-hidden="true">
        <circle cx="50" cy="54" r="20" />
        <path d="M12 130C12 92 30 82 50 82s38 10 38 48z" />
      </svg>
    </span>
  )
}

/** Idea, Concepts, Card. A step that has something in it can be opened; nothing is spent by moving. */
function StepLine({ step, open, onStep }: { step: CreatorStep; open: Record<CreatorStep, boolean>; onStep: (s: CreatorStep) => void }) {
  const t = useT()
  const at = STEPS.indexOf(step)
  return (
    <nav aria-label={t('characters.create.stepsAria')}>
      <ol className="flex items-center gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden="true" className={cn('h-px w-6.5', i <= at ? 'bg-cta' : 'bg-border')} />}
            <button
              type="button"
              disabled={!open[s] && s !== step}
              aria-current={s === step ? 'step' : undefined}
              onClick={() => onStep(s)}
              className={cn('flex min-h-9 items-center gap-1.75 rounded-md text-base outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60', s === step ? 'font-semibold text-foreground' : 'text-muted-foreground enabled:hover:text-foreground')}
            >
              <span aria-hidden="true" className={cn('flex size-5.5 items-center justify-center rounded-full border text-caption font-semibold', s === step ? 'border-cta bg-cta text-cta-foreground' : i < at ? cn('border-cta', CTA_INK) : 'border-border')}>
                {i < at ? <Check weight="bold" className="size-3" /> : i + 1}
              </span>
              {t(STEP_NAME[s])}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}

function CloseWindow() {
  const t = useT()
  return <DialogClose render={<Button variant="outline" size="icon" className="size-10" />} aria-label={t('ui.close')} data-testid="creator-close"><X className="size-4.5" aria-hidden="true" /></DialogClose>
}

/** The head of the window. On a phone: back, where one is, and how far along. */
export function WindowHead({ steps, phone }: {
  steps?: { step: CreatorStep; open: Record<CreatorStep, boolean>; onStep: (s: CreatorStep) => void }
  phone?: { title: string; note: string; onBack: () => void }
}) {
  const t = useT()
  const small = useIsMobile()
  if (small && steps && phone) return (
    <header className="flex shrink-0 flex-col gap-2.5 border-b border-border px-3.5 pt-2.5 pb-3">
      <div className="flex items-center gap-2.5">
        <Button variant="outline" size="icon" className="size-10" onClick={phone.onBack} aria-label={t('characters.create.back')} data-testid="creator-back"><CaretLeft className="size-4.5" aria-hidden="true" /></Button>
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate text-base leading-snug font-semibold">{phone.title}</DialogTitle>
          <p className="truncate text-xs text-muted-foreground">{phone.note}</p>
        </div>
        <CloseWindow />
      </div>
      <div aria-hidden="true" className="flex gap-1.25">{STEPS.map((s, i) => <span key={s} className={cn('h-1 flex-1 rounded-full', i <= STEPS.indexOf(steps.step) ? 'bg-cta' : 'bg-border')} />)}</div>
    </header>
  )
  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-border px-4.5 py-3">
      <User className={cn('size-5 shrink-0', TONES.violet.ink)} aria-hidden="true" />
      <DialogTitle className="font-heading text-xl leading-tight font-normal">{t('characters.new.title')}</DialogTitle>
      <div className="flex min-w-0 flex-1 justify-center">{steps && <StepLine {...steps} />}</div>
      <CloseWindow />
    </header>
  )
}

const ARC_TONE: Record<string, ToneName> = { warming: 'pink', erosion: 'orange', escalation: 'red', steadfast: 'sky', revelation: 'violet', duty: 'amber', comedy: 'teal', rules: 'emerald' }
/** "the creditor · 41 · she/her" */
const metaOf = (c: CrConcept) => [c.angle, c.age || c.ageBand, c.pronouns].filter(Boolean).join(' · ')

function Said({ tone, title, children }: { tone: ToneName; title: string; children: ReactNode }) {
  return <div className="flex flex-col gap-0.5"><h4 className={cn('text-xs font-semibold', TONES[tone].ink)}>{title}</h4><p>{children}</p></div>
}

/** One concept with its versions. A trait is a button: tapped, it is a pinned fact. */
export function ConceptCard({ slot, at, picked, busy, disabled, pins, phone, onPick, onAnother, onVersion, onTrait }: {
  slot: ConceptSlot; /** its place, for the colour */ at: number; picked: boolean; busy: boolean; disabled: boolean; pins: string[]; /** the only one on screen, so it is the chosen one */ phone: boolean
  onPick: () => void; onAnother: () => void; onVersion: (by: 1 | -1) => void; onTrait: (trait: string) => void
}) {
  const t = useT()
  const c = slot.versions[slot.at]
  if (!c) return null
  const pinned = (tr: string) => pins.some((p) => p.toLowerCase() === tr.trim().toLowerCase())
  const versions = slot.versions.length > 1 && (
    <span className="flex items-center text-xs text-muted-foreground" data-testid="creator-versions">
      <Button variant="ghost" size="icon" className="h-9 max-md:size-11" disabled={slot.at === 0} onClick={() => onVersion(-1)} aria-label={t('characters.create.versionBefore')}><CaretLeft className="size-4" aria-hidden="true" /></Button>
      <span className="tabular-nums">{t('characters.create.versionOf', { n: slot.at + 1, total: slot.versions.length })}</span>
      <Button variant="ghost" size="icon" className="h-9 max-md:size-11" disabled={slot.at === slot.versions.length - 1} onClick={() => onVersion(1)} aria-label={t('characters.create.versionNext')}><CaretRight className="size-4" aria-hidden="true" /></Button>
    </span>
  )
  return (
    <article aria-label={c.name} aria-busy={busy} className={cn('flex min-w-0 flex-col gap-2.75 rounded-xl border bg-card p-3.5 text-base leading-normal max-md:rounded-2xl max-md:text-body', picked && !phone && 'border-cta bg-[color-mix(in_oklch,var(--cta)_10%,var(--card))] ring-1 ring-cta')} data-testid="creator-concept">
      <header className="flex items-center gap-3">
        <Face at={at} className="h-19 w-15 max-md:h-23 max-md:w-18" />
        <div className="flex min-w-0 flex-col items-start gap-1">
          {c.arc && <Chip tone={ARC_TONE[c.arc] ?? 'neutral'}>{t(`characters.create.arc.${c.arc}` as Key)}</Chip>}
          <h3 className="text-lg leading-snug font-bold break-words">{c.name}</h3>
          <p className="text-xs text-muted-foreground max-md:text-base">{metaOf(c)}</p>
        </div>
      </header>
      <p>{c.summary}</p>
      {c.contradiction && <Said tone="red" title={t('characters.create.contradiction')}>{c.contradiction}</Said>}
      {c.hook && <Said tone="amber" title={t('characters.create.hook')}>{c.hook}</Said>}
      {c.traits.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {c.traits.map((tr) => (
            <button key={tr} type="button" aria-pressed={pinned(tr)} title={t('characters.create.keepTrait')} onClick={() => onTrait(tr)} className={cn('inline-flex min-h-6 items-center rounded-full border px-2.25 text-left text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 max-md:min-h-10 max-md:px-3', pinned(tr) ? 'border-cta bg-cta text-cta-foreground' : 'border-muted-foreground/40 text-muted-foreground hover:text-foreground')} data-testid="creator-trait">{tr}</button>
          ))}
        </div>
      )}
      {phone ? versions && <footer className="flex justify-center">{versions}</footer> : (
        <footer className="mt-auto flex flex-wrap items-center gap-2">
          <Button variant="outline" className={SMALL} disabled={disabled} onClick={onAnother} data-testid="creator-reroll-one">
            {busy ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <ArrowClockwise className="size-4" aria-hidden="true" />}{t('characters.create.rerollOne')}
          </Button>
          {versions}
          {picked
            ? <span className="ml-auto inline-flex min-h-6 items-center gap-1.5 rounded-full bg-cta px-2.5 text-xs text-cta-foreground" data-testid="creator-concept-chosen"><Check weight="bold" className="size-3" aria-hidden="true" />{t('characters.create.chosen')}</span>
            : <Button variant="outline" className={cn(SMALL, 'ml-auto')} onClick={onPick} aria-label={`${t('characters.create.choose')}: ${c.name}`} data-testid="creator-concept-tab">{t('characters.create.choose')}</Button>}
        </footer>
      )}
    </article>
  )
}

/** A question the model asked: one of its answers, or the user's own. */
export function QuestionBox({ q, value, onChange }: { q: CrQuestion; value: string; onChange: (v: string) => void }) {
  const t = useT()
  const typed = value && !q.options.includes(value) ? value : ''
  const [own, setOwn] = useState(false)
  const writing = own || !!typed
  return (
    <Box role="group" aria-label={q.q} className="flex flex-col gap-2">
      <p className="text-sm font-semibold">{q.q}</p>
      <div className="flex flex-wrap gap-1.5">
        {q.options.map((o) => <Opt key={o} on={value === o} onClick={() => { setOwn(false); onChange(value === o ? '' : o) }} data-testid="creator-answer">{o}</Opt>)}
        <Opt on={writing} onClick={() => { setOwn(!writing); onChange('') }} data-testid="creator-answer-own">{t('characters.create.ownAnswer')}</Opt>
      </div>
      {writing && <Input autoFocus={own} value={typed} maxLength={120} onChange={(e) => { setOwn(true); onChange(e.target.value) }} aria-label={`${q.q} ${t('characters.create.ownAnswer')}`} placeholder={t('characters.create.ownAnswerHint')} className="h-10 text-base max-md:h-11 md:text-sm" />}
    </Box>
  )
}

/** A fact that stays as written. With `onRemove` it can be let go. */
export function PinChip({ fact, onRemove }: { fact: string; onRemove: () => void }) {
  const t = useT()
  return (
    <span className={cn('inline-flex min-h-6 items-center gap-1 rounded-full border border-cta/50 pl-2.25 text-xs max-md:min-h-10', CTA_INK)}>
      <LockSimple className="size-3 shrink-0" aria-hidden="true" />{fact}
      <button type="button" onClick={onRemove} aria-label={t('characters.create.pinRemove', { pin: fact })} className="flex size-6 items-center justify-center rounded-full opacity-70 outline-none hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/60 max-md:size-10"><X className="size-3" aria-hidden="true" /></button>
    </span>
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
