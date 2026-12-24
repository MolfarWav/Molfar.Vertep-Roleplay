import { useEffect, useRef, useState } from 'react'
import { ArrowsClockwise, CaretLeft, CaretRight, ChatCircle, CircleNotch, MagicWand, PushPin, X } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { CreatorCard } from '@/components/create/creator-card'
import { ConceptCard, QuestionBox, StepLine, type Key } from '@/components/create/creator-parts'
import { ModelPicker } from '@/components/settings/model-picker'
import { useIsMobile } from '@/hooks/use-mobile'
import { useT } from '@/hooks/use-t'
import { cardFresh, conceptIn, conceptsFresh, pickedConcept, showVersion, togglePin, worthKeeping, writeCalls, type CreatorDraft, type CreatorStep } from '@/lib/creator/draft'
import { CR_DEPTHS, crIsMinor, type CrDepth } from '@/lib/creator/packs/character.js'
import { addPin } from '@/lib/creator/pins'
import { useCreator } from '@/lib/creator/wizard'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'

const IDEA_MAX = 1500
const WISH_MAX = 300
const PINS_MAX = 12
const EXAMPLES = ['characters.create.example1', 'characters.create.example2', 'characters.create.example3'] as const
const depthKey = (d: CrDepth) => `characters.create.depth.${d}` as Key

/** The pinned facts, with a field to add one when `onDraft` is given. */
function Pins({ draft, pinDraft, onDraft }: { draft: CreatorDraft; pinDraft?: string; onDraft?: (v: string) => void }) {
  const t = useT()
  const edit = useCreator((s) => s.edit)
  const add = () => { const fact = pinDraft ?? ''; edit((d) => ({ ...d, pins: addPin(d.pins, fact) })); onDraft?.('') }
  return (
    <>
      {onDraft && (
        <div className="flex gap-2">
          <Input value={pinDraft} maxLength={120} onChange={(e) => onDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} placeholder={t('characters.create.pinPlaceholder')} aria-label={t('characters.create.pinsTitle')} className="h-9 text-base max-md:h-11 md:text-sm" data-testid="creator-pin-input" />
          <Button variant="outline" className="h-9 max-md:h-11" disabled={!pinDraft?.trim() || draft.pins.length >= PINS_MAX} onClick={add}><PushPin className="size-4" aria-hidden="true" />{t('characters.create.pinAdd')}</Button>
        </div>
      )}
      {draft.pins.length > 0 && (
        <div className="flex flex-wrap gap-1.5" data-testid="creator-pins">
          {draft.pins.map((p) => (
            <span key={p} className="flex min-h-8 items-center gap-1 rounded-full border border-cta/50 bg-cta/10 pl-2.5 text-xs">
              <PushPin weight="fill" className="size-3 shrink-0" aria-hidden="true" />{p}
              <button type="button" onClick={() => edit((d) => (onDraft ? { ...d, pins: d.pins.filter((x) => x !== p) } : togglePin(d, p)))} aria-label={t('characters.create.pinRemove', { pin: p })} className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground max-md:size-10"><X className="size-3.5" aria-hidden="true" /></button>
            </span>
          ))}
        </div>
      )}
    </>
  )
}

function IdeaStep({ draft, pinDraft, onDraft }: { draft: CreatorDraft; pinDraft: string; onDraft: (v: string) => void }) {
  const t = useT()
  const { edit, models, setModels } = useCreator()
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 p-4">
      <div className="flex flex-col gap-2">
        <Textarea value={draft.idea} maxLength={IDEA_MAX} onChange={(e) => { const idea = e.target.value; edit((d) => ({ ...d, idea })) }} rows={5} placeholder={t('characters.create.ideaPlaceholder')} aria-label={t('characters.create.ideaLabel')} className="min-h-32 text-base md:text-sm" data-testid="creator-idea" />
        {!draft.idea.trim() && (
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLES.map((k) => (
              <button key={k} type="button" onClick={() => edit((d) => ({ ...d, idea: t(k) }))} className="min-h-9 rounded-full border border-border px-3 py-1 text-left text-xs text-muted-foreground transition-colors hover:text-foreground max-md:min-h-11">{t(k)}</button>
            ))}
          </div>
        )}
      </div>
      <section className="flex flex-col gap-2">
        <div>
          <h3 className="text-sm font-semibold">{t('characters.create.pinsTitle')}</h3>
          <p className="text-xs text-muted-foreground">{t('characters.create.pinsHint')}</p>
        </div>
        <Pins draft={draft} pinDraft={pinDraft} onDraft={onDraft} />
      </section>
      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold">{t('characters.create.wishTitle')}</span>
        <Textarea value={draft.wish} maxLength={WISH_MAX} onChange={(e) => { const wish = e.target.value; edit((d) => ({ ...d, wish })) }} rows={2} placeholder={t('characters.create.wishPlaceholder')} className="text-base md:text-sm" />
      </label>
      <details className="rounded-xl border border-border p-3">
        <summary className="cursor-pointer text-sm font-medium max-md:min-h-11 max-md:content-center">{t('characters.create.modelsTitle')}</summary>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs">{t('characters.create.modelIdeas')}</span>
            <ModelPicker value={models.ideas} onChange={(v) => setModels({ ...models, ideas: v })} allowChatDefault chatDefaultLabel={t('characters.create.modelDefault')} ariaLabel={t('characters.create.modelIdeas')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs">{t('characters.create.modelWriting')}</span>
            <ModelPicker value={models.writing} onChange={(v) => setModels({ ...models, writing: v })} allowChatDefault chatDefaultLabel={t('characters.create.modelDefault')} ariaLabel={t('characters.create.modelWriting')} />
          </div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{t('characters.create.modelsHint')}</p>
      </details>
    </div>
  )
}

function ConceptsStep({ draft, minor }: { draft: CreatorDraft; minor: boolean }) {
  const t = useT()
  const phone = useIsMobile()
  const { busy, edit, ask } = useCreator()
  const n = draft.slots.length
  const card = (i: number) => (
    <ConceptCard
      key={i} slot={draft.slots[i]!} picked={draft.picked === i} busy={busy === i || busy === 'concepts'} disabled={busy !== null} pins={draft.pins} phone={phone}
      onPick={() => edit((d) => ({ ...d, picked: i }))} onAnother={() => void ask(i)} onVersion={(by) => edit((d) => showVersion(d, i, by))} onTrait={(tr) => edit((d) => togglePin(d, tr))}
    />
  )
  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="flex flex-col gap-2">
        <p className="line-clamp-2 text-sm font-semibold">{draft.idea}</p>
        <Pins draft={draft} />
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 basis-64 text-xs text-muted-foreground">{t('characters.create.keepTrait')}</p>
          <Button variant="outline" className="h-9 max-md:h-11" disabled={busy !== null} onClick={() => void ask()} data-testid="creator-reroll-all">
            {busy === 'concepts' ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <ArrowsClockwise className="size-4" aria-hidden="true" />}{t('characters.create.rerollAll')}
          </Button>
        </div>
      </div>
      {phone ? (
        <div className="flex flex-col gap-2">
          {n > 1 && (
            <div className="flex items-center justify-between">
              <Button variant="outline" size="icon" className="size-11" disabled={draft.picked === 0} onClick={() => edit((d) => ({ ...d, picked: d.picked - 1 }))} aria-label={t('characters.create.conceptBefore')}><CaretLeft className="size-5" aria-hidden="true" /></Button>
              <span className="text-sm font-medium tabular-nums" aria-live="polite">{t('characters.create.versionOf', { n: draft.picked + 1, total: n })}</span>
              <Button variant="outline" size="icon" className="size-11" disabled={draft.picked >= n - 1} onClick={() => edit((d) => ({ ...d, picked: d.picked + 1 }))} aria-label={t('characters.create.conceptNext')} data-testid="creator-concept-next"><CaretRight className="size-5" aria-hidden="true" /></Button>
            </div>
          )}
          {card(draft.picked)}
        </div>
      ) : (
        <section aria-label={t('characters.create.conceptsAria')} className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{draft.slots.map((_, i) => card(i))}</section>
      )}
      {draft.questions.length > 0 && (
        <section className="flex flex-col gap-2" aria-labelledby="creator-questions">
          <h3 id="creator-questions" className="text-sm font-semibold">{t('characters.create.questionsTitle')}</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {draft.questions.map((q, i) => <QuestionBox key={q.q} q={q} value={draft.answers[i] ?? ''} onChange={(a) => edit((d) => ({ ...d, answers: { ...d.answers, [i]: a } }))} />)}
          </div>
        </section>
      )}
      <section className="grid items-start gap-4 border-t border-border pt-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <span id="creator-depth" className="text-sm font-semibold">{t('characters.create.depthTitle')}</span>
          <div role="radiogroup" aria-labelledby="creator-depth" className="grid grid-cols-3 gap-1.5">
            {CR_DEPTHS.map((d) => (
              <button key={d} type="button" role="radio" aria-checked={draft.depth === d} onClick={() => edit((x) => ({ ...x, depth: d }))} className={cn('flex min-h-14 flex-col items-start justify-center rounded-lg border px-2.5 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/60', draft.depth === d ? 'border-cta bg-cta/10' : 'border-border text-muted-foreground hover:text-foreground')} data-testid={`creator-depth-${d}`}>
                <span className="text-sm font-semibold text-foreground">{t(depthKey(d))}</span>
                <span className="text-caption">{t(`${depthKey(d)}Hint` as Key)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{t('characters.create.langTitle')}</span>
            <Input value={draft.lang} maxLength={40} onChange={(e) => { const lang = e.target.value; edit((d) => ({ ...d, lang })) }} placeholder={t('characters.create.langPlaceholder')} className="h-9 text-base max-md:h-11 md:text-sm" data-testid="creator-lang" />
          </label>
          <label className={cn('flex min-h-11 items-center justify-between gap-3', minor && 'opacity-60')}>
            <span className="flex flex-col">
              <span className="text-sm font-semibold">{t('characters.create.adult')}</span>
              <span className="text-caption text-muted-foreground">{t(minor ? 'characters.create.adultMinor' : 'characters.create.adultHint')}</span>
            </span>
            <Switch checked={draft.adult && !minor} disabled={minor} onCheckedChange={(v) => edit((d) => ({ ...d, adult: !!v }))} aria-label={t('characters.create.adult')} />
          </label>
        </div>
      </section>
    </div>
  )
}

/** "From an idea" (#629): the Creator's wizard for a new character. An idea (with pinned facts) becomes three concepts to
 *  compare; the chosen one is written out as a whole card, which can be changed part by part and then saved, into the
 *  editor or straight into a chat. The draft and the calls live in lib/creator/wizard.ts, so moving between the steps and
 *  closing the popup cost nothing. */
export function CharacterCreator({ onBack, onClose, onBlank }: { onBack: () => void; onClose: () => void; onBlank: () => void }) {
  const t = useT()
  const { draft, busy, problem, edit, ask, write, stop, save } = useCreator()
  const [pinDraft, setPinDraft] = useState('')
  const body = useRef<HTMLDivElement>(null)
  const step = draft?.step ?? 'idea'
  // each step starts at its top
  useEffect(() => { if (body.current) body.current.scrollTop = 0 }, [step])
  if (!draft) return null

  const go = (s: CreatorStep) => edit((d) => ({ ...d, step: s }))
  const concept = pickedConcept(draft)
  const minor = !!concept && crIsMinor(concept.ageBand, '')
  const running = busy !== null && busy !== 'saving'
  const has = draft.slots.length > 0
  const price = writeCalls(draft.depth)
  const calls = price === 1 ? t('characters.create.calls1') : t('characters.create.callsN', { n: price })
  /** a fact still in the field counts as pinned */
  const askAll = () => { if (pinDraft.trim()) { edit((d) => ({ ...d, pins: addPin(d.pins, pinDraft) })); setPinDraft('') } void ask() }
  const back = () => { if (step === 'idea') onBack(); else go(step === 'card' ? 'concepts' : 'idea') }
  const openModels = () => { onClose(); useApp.getState().setView('models') }

  const spent = t(draft.calls === 0 ? 'characters.create.spent0' : draft.calls === 1 ? 'characters.create.spent1' : 'characters.create.spentN', { n: draft.calls })
  const status = busy === 'card' ? t('characters.create.writingCard', { name: concept?.name ?? '' })
    : busy === 'dialogue' ? t('characters.create.writingDialogue')
      : busy === 'lorebook' ? t('characters.create.writingLore')
        : running ? t('characters.create.writingConcepts') : ''
  const fresh = conceptsFresh(draft) && !pinDraft.trim()
  const primary = 'h-11 max-md:h-12 max-md:w-full max-md:text-base'
  const second = 'h-11 max-md:w-full'

  return (
    <>
      <header className="flex shrink-0 flex-col gap-1.5 border-b border-border p-4 md:pr-24">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <DialogTitle className="max-md:basis-full max-md:pr-12">{t('characters.new.title')}</DialogTitle>
          <StepLine step={step} open={{ idea: true, concepts: has, card: !!draft.written }} onStep={go} />
        </div>
        <DialogDescription className="max-md:hidden">{t(step === 'idea' ? 'characters.create.ideaHint' : step === 'concepts' ? 'characters.create.conceptsHint' : 'characters.create.notSaved')}</DialogDescription>
      </header>

      <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain" data-testid={`creator-step-${step}`}>
        {problem && (
          <div role="alert" className="m-4 mb-0 flex flex-col gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm" data-testid="creator-problem">
            <p>{problem.text}</p>
            {problem.noModel && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="h-9 max-md:h-11" onClick={openModels} data-testid="creator-open-models">{t('characters.create.openModels')}</Button>
                <Button variant="ghost" className="h-9 max-md:h-11" onClick={onBlank}>{t('characters.new.blank')}</Button>
              </div>
            )}
          </div>
        )}
        {step === 'idea' && <IdeaStep draft={draft} pinDraft={pinDraft} onDraft={setPinDraft} />}
        {step === 'concepts' && <ConceptsStep draft={draft} minor={minor} />}
        {step === 'card' && <CreatorCard draft={draft} />}
      </div>

      <footer className="flex shrink-0 items-center gap-2 border-t border-border p-3 max-md:flex-wrap" data-testid="creator-footer">
        <Button variant="ghost" className="h-11" onClick={back} disabled={busy === 'saving'} data-testid="creator-back">
          <CaretLeft className="size-4" aria-hidden="true" />{t('characters.create.back')}
        </Button>
        {running ? (
          <>
            <p role="status" className="flex min-w-0 flex-1 items-center gap-2 text-xs" data-testid="creator-writing">
              <CircleNotch className="size-4 shrink-0 animate-spin" aria-hidden="true" />
              <span className="min-w-0"><span className="block font-medium">{status}</span><span className="block text-muted-foreground max-md:hidden">{t('characters.create.canClose')}</span></span>
            </p>
            <Button variant="outline" className="h-11" onClick={stop} data-testid="creator-stop">{t('characters.create.stop')}</Button>
          </>
        ) : (
          <>
            <p className={cn('min-w-0 flex-1 text-xs text-muted-foreground', step === 'card' && 'max-md:hidden')} data-testid="creator-spent">{worthKeeping(draft) && spent}{draft.calls > 0 && ` ${t(step === 'card' ? 'characters.create.keptIfBack' : 'characters.create.backFree')}`}</p>
            {step === 'idea' && (
              <>
                {has && !fresh && <Button variant="outline" className={second} onClick={() => go('concepts')} data-testid="creator-to-concepts">{t('characters.create.toConcepts')}</Button>}
                {has && fresh
                  ? <Button className={primary} onClick={() => go('concepts')} data-testid="creator-to-concepts">{t('characters.create.toConcepts')}</Button>
                  : <Button className={primary} disabled={!draft.idea.trim()} onClick={askAll} data-testid="creator-ask"><MagicWand className="size-4" aria-hidden="true" />{t(has ? 'characters.create.askAgain' : 'characters.create.ask')}</Button>}
              </>
            )}
            {step === 'concepts' && (cardFresh(draft)
              ? <Button className={primary} onClick={() => go('card')} data-testid="creator-to-card">{t('characters.create.toCard')}</Button>
              : (
                <>
                  {draft.written && <Button variant="outline" className={second} onClick={() => go('card')} data-testid="creator-to-card">{t('characters.create.toCard')}</Button>}
                  <Button className={cn(primary, 'min-w-0 max-w-full')} disabled={!concept} onClick={() => void write()} data-testid="creator-write"><MagicWand className="size-4" aria-hidden="true" /><span className="truncate">{draft.written ? t('characters.create.writeAgain', { calls }) : t('characters.create.write', { name: conceptIn(draft.slots[draft.picked])?.name ?? '', calls })}</span></Button>
                </>
              ))}
            {step === 'card' && (
              <>
                <Button variant="outline" className="h-11 max-md:flex-1" disabled={busy !== null} onClick={() => save('editor', onClose)} data-testid="creator-save">{t('characters.create.saveEdit')}</Button>
                <Button className={primary} disabled={busy !== null} onClick={() => save('chat', onClose)} data-testid="creator-save-chat">
                  {busy === 'saving' ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <ChatCircle className="size-4" aria-hidden="true" />}{t('characters.create.saveChat')}
                </Button>
              </>
            )}
          </>
        )}
      </footer>
    </>
  )
}
