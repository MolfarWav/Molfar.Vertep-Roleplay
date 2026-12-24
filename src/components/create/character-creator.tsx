import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowClockwise, CaretLeft, CaretRight, Chat, CircleNotch } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CreatorCard } from '@/components/create/creator-card'
import { IdeaStep } from '@/components/create/creator-idea'
import { ConceptCard, Opt, PinChip, QuestionBox, SMALL, WindowHead, type Key } from '@/components/create/creator-parts'
import { partTitle, shortName } from '@/components/create/creator-sections'
import { useIsMobile } from '@/hooks/use-mobile'
import { useT } from '@/hooks/use-t'
import { canAsk, cardFresh, conceptIn, conceptsFresh, draftName, madeFrom, pickedConcept, showVersion, togglePin, writeCalls, type CreatorDraft, type CreatorStep, type PartId } from '@/lib/creator/draft'
import { CR_DEPTHS, crIsMinor, type CrDepth } from '@/lib/creator/packs/character.js'
import { addPin } from '@/lib/creator/pins'
import { useCreator } from '@/lib/creator/wizard'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'

const depthKey = (d: CrDepth) => `characters.create.depth.${d}` as Key

const Choice = ({ label, id, children }: { label: string; id: string; children: ReactNode }) => (
  <div role="group" aria-labelledby={id} className="flex items-center gap-2 max-md:flex-col max-md:items-stretch"><span id={id} className="shrink-0 text-xs font-semibold text-muted-foreground max-md:text-sm max-md:text-foreground">{label}</span><div className="flex flex-wrap gap-2">{children}</div></div>
)

/** Three concepts to compare, the model's questions, and how the card is to be written: one screen. */
function ConceptsStep({ draft, minor, calls }: { draft: CreatorDraft; minor: boolean; calls: (n: number) => string }) {
  const t = useT()
  const phone = useIsMobile()
  const { busy, edit, ask } = useCreator()
  const n = draft.slots.length
  const card = (i: number) => (
    <ConceptCard
      key={i} at={i} slot={draft.slots[i]!} picked={draft.picked === i} busy={busy === i || busy === 'concepts'} disabled={busy !== null} pins={draft.pins} phone={phone}
      onPick={() => edit((d) => ({ ...d, picked: i }))} onAnother={() => void ask(i)} onVersion={(by) => edit((d) => showVersion(d, i, by))} onTrait={(tr) => edit((d) => togglePin(d, tr))}
    />
  )
  const pins = draft.pins.map((p) => <PinChip key={p} fact={p} onRemove={() => edit((d) => togglePin(d, p))} />)
  const step = (to: number) => edit((d) => ({ ...d, picked: to }))
  return (
    <div className="flex flex-col gap-3.5 px-4.5 py-4 max-md:gap-3 max-md:p-3.5">
      {phone ? (
        <>
          {n > 1 && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" className="size-10" disabled={draft.picked === 0} onClick={() => step(draft.picked - 1)} aria-label={t('characters.create.conceptBefore')}><CaretLeft className="size-4.5" aria-hidden="true" /></Button>
              <div className="flex min-w-0 flex-1 justify-center gap-1.5">
                {draft.slots.map((s, i) => <button key={i} type="button" aria-pressed={draft.picked === i} onClick={() => step(i)} className={cn('flex min-h-10 min-w-0 items-center truncate rounded-full border px-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/60', draft.picked === i ? 'border-cta bg-cta text-cta-foreground' : 'border-muted-foreground/40 text-muted-foreground')}><span className="truncate">{shortName(conceptIn(s)?.name ?? '')}</span></button>)}
              </div>
              <Button variant="outline" size="icon" className="size-10" disabled={draft.picked >= n - 1} onClick={() => step(draft.picked + 1)} aria-label={t('characters.create.conceptNext')} data-testid="creator-concept-next"><CaretRight className="size-4.5" aria-hidden="true" /></Button>
            </div>
          )}
          {card(draft.picked)}
          <p className="text-xs text-muted-foreground">{t('characters.create.keepTrait')}</p>
          {pins.length > 0 && <div className="flex flex-wrap gap-1.5" data-testid="creator-pins">{pins}</div>}
        </>
      ) : (
        <>
          <div className="flex items-center gap-2.5">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1.5" data-testid="creator-pins">
              <p className="line-clamp-2 min-w-0 text-sm font-semibold">{madeFrom(draft)}</p>{pins}
            </div>
            <Button variant="ghost" className={SMALL} onClick={() => edit((d) => ({ ...d, step: 'idea' }))}>{t(draft.source === 'idea' ? 'characters.create.changeIdea' : 'characters.create.changeSource')}</Button>
            <Button variant="outline" className={SMALL} disabled={busy !== null} onClick={() => void ask()} title={t('characters.create.calls1')} data-testid="creator-reroll-all">
              {busy === 'concepts' ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <ArrowClockwise className="size-4" aria-hidden="true" />}{t('characters.create.rerollAll')}
            </Button>
          </div>
          <section aria-label={t('characters.create.conceptsAria')} className="grid gap-3 md:grid-cols-2 min-[56rem]:grid-cols-3">{draft.slots.map((_, i) => card(i))}</section>
        </>
      )}
      {draft.questions.length > 0 && (
        <section aria-label={t('characters.create.questionsTitle')} className={cn('grid gap-3', draft.questions.length > 1 && 'md:grid-cols-2')}>
          {draft.questions.map((q, i) => <QuestionBox key={q.q} q={q} value={draft.answers[i] ?? ''} onChange={(a) => edit((d) => ({ ...d, answers: { ...d.answers, [i]: a } }))} />)}
        </section>
      )}
      <div className="flex flex-wrap items-center gap-x-4.5 gap-y-3 max-md:flex-col max-md:items-stretch max-md:gap-4">
        <Choice id="creator-depth" label={t('characters.create.depthTitle')}>
          {CR_DEPTHS.map((d) => <Opt key={d} on={draft.depth === d} title={t(`${depthKey(d)}Hint` as Key)} onClick={() => edit((x) => ({ ...x, depth: d }))} data-testid={`creator-depth-${d}`}>{`${t(depthKey(d))} · ${calls(writeCalls(draft, d))}`}</Opt>)}
          {phone && <p className="w-full text-xs text-muted-foreground">{t(`${depthKey(draft.depth)}Hint` as Key)}</p>}
        </Choice>
        <Choice id="creator-lang" label={t('characters.create.langTitle')}>
          <Input value={draft.lang} maxLength={40} aria-labelledby="creator-lang" onChange={(e) => { const lang = e.target.value; edit((d) => ({ ...d, lang })) }} placeholder={t('characters.create.langPlaceholder')} className="h-9 w-32 bg-card text-base max-md:h-11 max-md:w-full" data-testid="creator-lang" />
        </Choice>
        <Choice id="creator-adult" label={t('characters.create.adult')}>
          <Opt on={draft.adult && !minor} disabled={minor} title={t(minor ? 'characters.create.adultMinor' : 'characters.create.adultHint')} onClick={() => edit((d) => ({ ...d, adult: !d.adult }))} aria-labelledby="creator-adult" data-testid="creator-adult">{t(minor ? 'characters.create.adultMinor' : draft.adult ? 'characters.create.on' : 'characters.create.off')}</Opt>
        </Choice>
      </div>
    </div>
  )
}

/** "From an idea", "From my notes", "From a picture" (#629): the Creator's wizard for a new character. What the user gives
 *  (with pinned facts) becomes three concepts to compare; the chosen one is written out as a whole card, which can be changed
 *  part by part and then saved, into the editor or straight into a chat. The draft and the calls live in
 *  lib/creator/wizard.ts, so moving between the steps and closing the popup cost nothing. */
export function CharacterCreator({ onBack, onClose, onBlank }: { onBack: () => void; onClose: () => void; onBlank: () => void }) {
  const t = useT()
  const phone = useIsMobile()
  const { draft, busy, problem, edit, ask, write, stop, save } = useCreator()
  const [pinDraft, setPinDraft] = useState('')
  const [part, setPart] = useState<PartId | null>(null)
  const body = useRef<HTMLDivElement>(null)
  const step = draft?.step ?? 'idea'
  // each step, and each part on a phone, starts at its top
  useEffect(() => { if (body.current) body.current.scrollTop = 0 }, [step, part])
  if (!draft) return null

  const go = (s: CreatorStep) => { setPart(null); edit((d) => ({ ...d, step: s })) }
  const concept = pickedConcept(draft)
  const minor = !!concept && crIsMinor(concept.ageBand, concept.age)
  const running = busy !== null && busy !== 'saving'
  const has = draft.slots.length > 0
  const calls = (n: number) => (n === 1 ? t('characters.create.calls1') : t('characters.create.callsN', { n }))
  const price = calls(writeCalls(draft))
  /** a fact still in the field counts as pinned */
  const askAll = () => { if (pinDraft.trim()) { edit((d) => ({ ...d, pins: addPin(d.pins, pinDraft) })); setPinDraft('') } void ask() }
  const open = phone && step === 'card' ? part : null
  const back = () => { if (open) setPart(null); else if (step === 'idea') onBack(); else go(step === 'card' ? 'concepts' : 'idea') }
  const openModels = () => { onClose(); useApp.getState().setView('models') }

  const spent = t(draft.calls === 0 ? 'characters.create.spent0' : draft.calls === 1 ? 'characters.create.spent1' : 'characters.create.spentN', { n: draft.calls })
  const status = busy === 'card' ? t('characters.create.writingCard', { name: concept?.name ?? '' })
    : busy === 'look' ? t('characters.create.looking')
      : busy === 'concepts' || typeof busy === 'number' ? t('characters.create.writingConcepts')
        : running && draft.written ? t('characters.create.writingPart', { part: partTitle(t, busy, draft.written) }) : ''
  const fresh = conceptsFresh(draft) && !pinDraft.trim()
  const primary = 'h-10 px-4 font-semibold max-md:h-12 max-md:w-full max-md:text-heading'
  const second = 'h-10 px-4 max-md:h-11 max-md:w-full'
  const spinner = <CircleNotch className="size-4 animate-spin" aria-hidden="true" />

  const stepButtons = step === 'idea' ? (
    <>
      {has && !fresh && <Button variant="outline" className={second} onClick={() => go('concepts')} data-testid="creator-to-concepts">{t('characters.create.toConcepts')}</Button>}
      {has && fresh
        ? <Button className={primary} onClick={() => go('concepts')} data-testid="creator-to-concepts">{t('characters.create.toConcepts')}</Button>
        : <Button className={primary} disabled={!canAsk(draft)} onClick={askAll} data-testid="creator-ask">{t(has ? 'characters.create.askAgain' : 'characters.create.ask')}</Button>}
    </>
  ) : step === 'concepts' ? (
    <>
      {cardFresh(draft)
        ? <Button className={primary} onClick={() => go('card')} data-testid="creator-to-card">{t('characters.create.toCard')}</Button>
        : (
          <>
            {draft.written && <Button variant="outline" className={cn(second, 'max-md:order-2')} onClick={() => go('card')} data-testid="creator-to-card">{t('characters.create.toCard')}</Button>}
            <Button className={cn(primary, 'min-w-0 max-w-full')} disabled={!concept} onClick={() => void write()} data-testid="creator-write"><span className="truncate">{t(draft.written ? 'characters.create.writeAgain' : phone ? 'characters.create.use' : 'characters.create.write', { name: shortName(concept?.name ?? ''), calls: price })}</span></Button>
          </>
        )}
      {phone && (
        <div className="order-3 grid w-full grid-cols-2 gap-2">
          <Button variant="outline" className="h-11 min-w-0" onClick={() => void ask(draft.picked)} data-testid="creator-reroll-one"><ArrowClockwise className="size-4" aria-hidden="true" /><span className="truncate">{t('characters.create.anotherNamed', { name: shortName(concept?.name ?? '') })}</span></Button>
          <Button variant="outline" className="h-11 min-w-0" onClick={() => void ask()} data-testid="creator-reroll-all">{t('characters.create.rerollAll')}</Button>
        </div>
      )}
    </>
  ) : (
    <>
      <Button variant="outline" className={cn(second, 'max-md:order-2')} disabled={busy !== null} onClick={() => save('editor', onClose)} data-testid="creator-save">{t('characters.create.saveEdit')}</Button>
      <Button className={primary} disabled={busy !== null} onClick={() => save('chat', onClose)} data-testid="creator-save-chat">
        {busy === 'saving' ? spinner : <Chat className="size-4" aria-hidden="true" />}{t('characters.create.saveChat')}
      </Button>
    </>
  )

  const at = { idea: 1, concepts: 2, card: 3 }[step]
  const note = `${t('characters.create.stepOf', { n: at })} · ${step === 'card' ? t('characters.create.notSavedShort') : spent.replace(/\.$/, '')}`
  const phoneTitle = open && draft.written ? partTitle(t, open, draft.written) : step === 'card' ? draftName(draft) || t('characters.create.unnamed') : t(step === 'idea' ? 'characters.new.title' : 'characters.create.stepConcepts')

  return (
    <>
      <WindowHead steps={{ step, open: { idea: true, concepts: has, card: !!draft.written }, onStep: go }} phone={{ title: phoneTitle, note, onBack: back }} />

      <div ref={body} className={cn('flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain', step === 'card' && 'md:overflow-hidden')} data-testid={`creator-step-${step}`}>
        {problem && (
          <div role="alert" className="m-4 mb-0 flex shrink-0 flex-col gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm" data-testid="creator-problem">
            <p>{problem.text}</p>
            {problem.noModel && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className={SMALL} onClick={openModels} data-testid="creator-open-models">{t('characters.create.openModels')}</Button>
                <Button variant="ghost" className={SMALL} onClick={onBlank}>{t('characters.new.blank')}</Button>
              </div>
            )}
          </div>
        )}
        <div className="min-h-0 flex-1">
          {step === 'idea' && <IdeaStep draft={draft} pinDraft={pinDraft} onDraft={setPinDraft} onModels={openModels} />}
          {step === 'concepts' && <ConceptsStep draft={draft} minor={minor} calls={calls} />}
          {step === 'card' && <CreatorCard draft={draft} part={part} onPart={setPart} onClose={onClose} />}
        </div>
      </div>

      {(!open || running) && (
        <footer className="flex shrink-0 items-center gap-2.5 border-t border-border bg-card px-4.5 py-3 max-md:flex-wrap max-md:px-3.5 max-md:pb-4.5" data-testid="creator-footer">
          {!phone && (
            <Button variant="ghost" className="h-10" onClick={back} disabled={busy === 'saving'} data-testid="creator-back">
              <CaretLeft className="size-4" aria-hidden="true" />{t(step === 'idea' ? 'characters.create.waysBack' : step === 'concepts' ? 'characters.create.stepIdea' : 'characters.create.stepConcepts')}
            </Button>
          )}
          {running ? (
            <>
              <p role="status" className="flex min-w-0 flex-1 items-center gap-2 text-base" data-testid="creator-writing">
                {spinner}
                <span className="min-w-0"><span className="block font-medium">{status}</span><span className="block text-xs text-muted-foreground">{t('characters.create.canClose')}</span></span>
              </p>
              <Button variant="outline" className="h-10 max-md:h-11" onClick={stop} data-testid="creator-stop">{t('characters.create.stop')}</Button>
            </>
          ) : (
            <>
              {!phone && <p className="min-w-0 flex-1 text-base text-muted-foreground" data-testid="creator-spent">{spent}{draft.calls > 0 && ` ${t(step === 'card' ? 'characters.create.keptIfBack' : 'characters.create.backFree')}`}</p>}
              {stepButtons}
            </>
          )}
        </footer>
      )}
    </>
  )
}
