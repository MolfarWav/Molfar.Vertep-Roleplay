import { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ArrowsClockwise, BookOpen, CaretLeft, CircleNotch, MagicWand, PushPin, X } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ModelPicker } from '@/components/settings/model-picker'
import { useT } from '@/hooks/use-t'
import { useApp } from '@/lib/store'
import { uid } from '@/lib/tokens'
import { cn } from '@/lib/utils'
import { expandConcept, fetchConcepts, fetchDialogue, fetchLorebook, type CreateFail } from '@/lib/creator/api'
import { buildCharacter, buildLorebook, layerCard, profileOf } from '@/lib/creator/build'
import { loadCreatorModels, saveCreatorModels, type CreatorModels } from '@/lib/creator/models'
import { addPin, missingPins } from '@/lib/creator/pins'
import { compileProfileText } from '@/lib/profile'
import { CR_DEPTHS, crIsMinor, type CrConcept, type CrDepth, type CrExpansion, type CrLoreEntry, type CrQuestion } from '@/lib/creator/packs/character.js'

const IDEA_MAX = 1500
const WISH_MAX = 300
const EXAMPLES = ['characters.create.example1', 'characters.create.example2', 'characters.create.example3'] as const

type Step = 'idea' | 'concepts' | 'shape' | 'writing' | 'review'
type Key = Parameters<ReturnType<typeof useT>>[0]
const depthKey = (d: CrDepth) => `characters.create.depth.${d}` as Key

/** Chips: a radiogroup of short answers, one at a time, tapped again to clear. */
function Chips({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-1.5">
      <span className="text-xs">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={value === o}
            onClick={() => onChange(value === o ? '' : o)}
            className={cn('min-h-9 rounded-full border px-3 py-1 text-xs max-md:min-h-11', value === o ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:text-foreground')}
          >{o}</button>
        ))}
      </div>
    </div>
  )
}

/** "From an idea" (#629): the Creator's wizard for a new character. An idea (with pinned facts) becomes three concepts to
 *  compare; the chosen one is written out as a whole card at the depth picked (Quick, Full, Deep), with example dialogue
 *  and, when the card needs one, its own lorebook. Nothing is saved until Save: the card and the book keep ids reserved
 *  when the wizard opened, so a second Save writes the same records. */
export function CharacterCreator({ onBack, onClose, onBlank }: { onBack: () => void; onClose: () => void; onBlank: () => void }) {
  const t = useT()
  const [step, setStep] = useState<Step>('idea')
  const [idea, setIdea] = useState('')
  const [wish, setWish] = useState('')
  const [pins, setPins] = useState<string[]>([])
  const [pinDraft, setPinDraft] = useState('')
  const [models, setModelsState] = useState<CreatorModels>(() => loadCreatorModels())
  const [concepts, setConcepts] = useState<CrConcept[]>([])
  const [questions, setQuestions] = useState<CrQuestion[]>([])
  const [at, setAt] = useState(0)
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState<null | 'concepts' | number | 'card' | 'dialogue' | 'lorebook' | 'saving'>(null)
  const [problem, setProblem] = useState<{ text: string; noModel: boolean } | null>(null)
  const [depth, setDepth] = useState<CrDepth>('full')
  const [lang, setLang] = useState('')
  const [adult, setAdult] = useState(false)
  const [card, setCard] = useState<CrExpansion | null>(null)
  const [dialogue, setDialogue] = useState('')
  const [book, setBook] = useState<{ name: string; entries: CrLoreEntry[] } | null>(null)
  const abort = useRef<AbortController | null>(null)
  // ids reserved up front: saving twice writes one card and one book
  const ids = useRef({ char: uid('char'), book: uid('book'), entries: [] as string[] })

  const setModels = (m: CreatorModels) => { setModelsState(m); saveCreatorModels(m) }
  const concept = concepts[at]
  const minor = !!concept && crIsMinor(concept.ageBand, card?.profile && (card.profile as { identity?: { age?: string } }).identity?.age)
  const fail = (r: CreateFail) => setProblem({ text: r.error, noModel: r.code === 'no-model' })
  const start = () => { setProblem(null); const ac = new AbortController(); abort.current = ac; return ac }

  const pin = () => { setPins((p) => addPin(p, pinDraft)); setPinDraft('') }

  /** Three concepts (or, with `slot`, a new one in that place). The others on screen go along as "avoid". */
  const askConcepts = async (slot?: number) => {
    const ac = start()
    setBusy(slot === undefined ? 'concepts' : slot)
    try {
      const avoid = concepts.filter((_, i) => i !== slot).map((c) => `${c.angle}: ${c.name}`)
      const r = await fetchConcepts({ idea: idea.trim(), ...(wish.trim() ? { wish: wish.trim() } : {}), pins, ...(avoid.length ? { avoid } : {}), ...(slot === undefined ? {} : { count: 1 as const }), ...(lang.trim() ? { lang: lang.trim() } : {}) }, models.ideas, ac.signal)
      if (!r.ok) { fail(r); return }
      if (slot === undefined) { setConcepts(r.concepts); setQuestions(r.questions); setAt(0); setAnswers({}) } else {
        setConcepts((cs) => cs.map((c, i) => (i === slot ? r.concepts[0]! : c)))
      }
      setStep('concepts')
    } catch { /* cancelled */ } finally { setBusy(null) }
  }

  /** The chosen concept as a whole card, then (Full, Deep) its example dialogue. */
  const write = async () => {
    if (!concept) return
    const ac = start()
    setStep('writing')
    setBusy('card')
    setCard(null); setDialogue(''); setBook(null)
    let got: CrExpansion | null = null
    try {
      const qa = questions.flatMap((q, i) => (answers[i] ? [{ q: q.q, a: answers[i]! }] : []))
      const r = await expandConcept({ concept, idea: idea.trim(), answers: qa, pins, depth, ...(lang.trim() ? { lang: lang.trim() } : {}), ...(wish.trim() ? { wish: wish.trim() } : {}), adult: adult && !crIsMinor(concept.ageBand, '') }, models.writing, ac.signal)
      if (!r.ok) { fail(r); setStep('shape'); return }
      got = r.card
      setCard(r.card)
      if (depth !== 'quick') {
        setBusy('dialogue')
        const d = await fetchDialogue(layerCard(r.card), models.writing, ac.signal)
        if (d.ok) setDialogue(d.mes_example)
        else toast.error(t('characters.create.dialogueFailed', { error: d.error }))
      }
      setStep('review')
    } catch { setStep(got ? 'review' : 'shape') } finally { setBusy(null) }
  }

  const writeBook = async () => {
    if (!card) return
    const ac = start()
    setBusy('lorebook')
    try {
      const r = await fetchLorebook(layerCard(card), card.lore.reason, models.writing, ac.signal)
      if (!r.ok) { fail(r); return }
      setBook(r.lorebook)
    } catch { /* cancelled */ } finally { setBusy(null) }
  }

  const save = () => {
    if (!card) return
    setBusy('saving')
    const app = useApp.getState()
    const id = ids.current
    const now = Date.now()
    const withBook = !!book?.entries.length
    while (id.entries.length < (book?.entries.length ?? 0)) id.entries.push(uid('we'))
    const char = buildCharacter(id.char, now, card, { exampleDialogue: dialogue, bookId: withBook ? id.book : null })
    const saveCard = () => app.saveNewCharacter(char, (ok) => {
      setBusy(null)
      if (!ok) return
      toast.success(t('characters.create.saved', { name: char.name }))
      onClose()
      useApp.getState().openCharacterOnTab(char.id, 'core')
    })
    if (withBook && book) {
      app.saveNewLorebook(buildLorebook(id.book, book.name || card.name, book.entries, id.char, (i) => id.entries[i]!), (ok) => { if (ok) saveCard(); else setBusy(null) })
    } else saveCard()
  }

  const cardText = useMemo(() => (card ? [compileProfileText(profileOf(card)), card.scenario, card.first_mes, dialogue].join('\n') : ''), [card, dialogue])
  const lost = card ? missingPins(pins, `${card.name}\n${cardText}`) : []

  const title = { idea: t('characters.create.ideaTitle'), concepts: t('characters.create.conceptsTitle'), shape: t('characters.create.shapeTitle'), writing: t('characters.create.writingTitle'), review: t('characters.create.reviewTitle') }[step]
  const hint = { idea: t('characters.create.ideaHint'), concepts: t('characters.create.conceptsHint'), shape: t('characters.create.shapeHint'), writing: t('characters.create.writingHint'), review: t('characters.create.reviewHint') }[step]
  const back = () => {
    abort.current?.abort()
    if (step === 'idea') onBack()
    else if (step === 'concepts') setStep('idea')
    else if (step === 'shape' || step === 'writing') setStep('concepts')
    else setStep('shape')
  }
  const waiting = busy !== null && busy !== 'saving'

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{hint}</DialogDescription>
      </DialogHeader>

      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto" data-testid={`creator-step-${step}`}>
        {step === 'idea' && (
          <>
            <Textarea value={idea} onChange={(e) => setIdea(e.target.value.slice(0, IDEA_MAX))} rows={5} placeholder={t('characters.create.ideaPlaceholder')} aria-label={t('characters.create.ideaLabel')} className="text-base md:text-sm" data-testid="creator-idea" />
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((k) => (
                <button key={k} type="button" onClick={() => setIdea(t(k))} className="min-h-9 rounded-full border border-border px-3 py-1 text-left text-xs text-muted-foreground transition-colors hover:text-foreground max-md:min-h-11">{t(k)}</button>
              ))}
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium">{t('characters.create.pinsTitle')}</span>
              <span className="text-caption text-muted-foreground">{t('characters.create.pinsHint')}</span>
              <div className="flex gap-2">
                <Input value={pinDraft} onChange={(e) => setPinDraft(e.target.value.slice(0, 120))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); pin() } }} placeholder={t('characters.create.pinPlaceholder')} aria-label={t('characters.create.pinsTitle')} className="h-11 text-base md:h-8 md:text-sm" data-testid="creator-pin-input" />
                <Button variant="outline" className="h-11 md:h-8" disabled={!pinDraft.trim() || pins.length >= 12} onClick={pin}><PushPin className="size-4" aria-hidden="true" />{t('characters.create.pinAdd')}</Button>
              </div>
              {pins.length > 0 && (
                <div className="flex flex-wrap gap-1.5" data-testid="creator-pins">
                  {pins.map((p) => (
                    <span key={p} className="flex min-h-9 items-center gap-1 rounded-full border border-primary/50 bg-primary/10 pl-3 text-xs">
                      {p}
                      <button type="button" onClick={() => setPins((ps) => ps.filter((x) => x !== p))} aria-label={t('characters.create.pinRemove', { pin: p })} className="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground max-md:size-11"><X className="size-3.5" aria-hidden="true" /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium">{t('characters.create.wishTitle')}</span>
              <Textarea value={wish} onChange={(e) => setWish(e.target.value.slice(0, WISH_MAX))} rows={2} placeholder={t('characters.create.wishPlaceholder')} aria-label={t('characters.create.wishTitle')} className="text-base md:text-sm" />
            </div>
            <details className="rounded-lg border border-border p-3">
              <summary className="cursor-pointer text-xs font-medium max-md:min-h-11 max-md:content-center">{t('characters.create.modelsTitle')}</summary>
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
              <p className="mt-2 text-caption text-muted-foreground">{t('characters.create.modelsHint')}</p>
            </details>
          </>
        )}

        {step === 'concepts' && (
          <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-2">
              <div role="tablist" aria-label={t('characters.create.conceptsAria')} className="flex gap-1.5 overflow-x-auto">
                {concepts.map((c, i) => (
                  <button key={`${i}|${c.name}`} type="button" role="tab" aria-selected={i === at} onClick={() => setAt(i)} className={cn('flex min-h-11 min-w-0 flex-1 flex-col items-start rounded-lg border px-2.5 py-1 text-left', i === at ? 'border-primary bg-primary/10' : 'border-border text-muted-foreground hover:text-foreground')} data-testid="creator-concept-tab">
                    <span className="max-w-full truncate text-caption uppercase tracking-wider">{c.angle}</span>
                    <span className="max-w-full truncate text-sm font-semibold text-foreground">{c.name}</span>
                  </button>
                ))}
              </div>
              {concept && (
                <div role="tabpanel" className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3" data-testid="creator-concept">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="text-caption uppercase tracking-wider text-muted-foreground">{concept.angle}{concept.arc && ` · ${t(`characters.create.arc.${concept.arc}` as Key)}`}{concept.ageBand && ` · ${concept.ageBand}`}</span>
                      <h3 className="text-lg font-bold">{concept.name}{concept.pronouns && <span className="ml-2 text-xs font-normal text-muted-foreground">{concept.pronouns}</span>}</h3>
                    </div>
                    <Button variant="ghost" className="h-11 shrink-0 md:h-8" disabled={busy !== null} onClick={() => void askConcepts(at)} data-testid="creator-reroll-one">
                      {busy === at ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <ArrowsClockwise className="size-4" aria-hidden="true" />}{t('characters.create.rerollOne')}
                    </Button>
                  </div>
                  <p className="text-sm">{concept.summary}</p>
                  {concept.traits.length > 0 && <div className="flex flex-wrap gap-1.5">{concept.traits.map((tr) => <span key={tr} className="rounded-full border border-border px-2 py-0.5 text-caption text-muted-foreground">{tr}</span>)}</div>}
                  <dl className="grid gap-1 text-xs">
                    {concept.pressure && <div><dt className="inline font-medium">{t('characters.create.pressure')}: </dt><dd className="inline text-muted-foreground">{concept.pressure}</dd></div>}
                    {concept.contradiction && <div><dt className="inline font-medium">{t('characters.create.contradiction')}: </dt><dd className="inline text-muted-foreground">{concept.contradiction}</dd></div>}
                    {concept.hook && <div><dt className="inline font-medium">{t('characters.create.hook')}: </dt><dd className="inline text-muted-foreground">{concept.hook}</dd></div>}
                    {concept.look && <div><dt className="inline font-medium">{t('characters.create.look')}: </dt><dd className="inline text-muted-foreground">{concept.look}</dd></div>}
                  </dl>
                </div>
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              {questions.length > 0 && <h4 className="text-sm font-semibold">{t('characters.create.questionsTitle')}</h4>}
              {questions.map((q, qi) => <Chips key={q.q} label={q.q} options={q.options} value={answers[qi] ?? ''} onChange={(v) => setAnswers((a) => ({ ...a, [qi]: v }))} />)}
              {pins.length > 0 && <p className="text-caption text-muted-foreground">{t('characters.create.pinsKept', { n: pins.length })}</p>}
            </div>
          </div>
        )}

        {step === 'shape' && (
          <>
            <div className="flex flex-col gap-1.5">
              <h4 className="text-sm font-semibold">{t('characters.create.depthTitle')}</h4>
              <div role="radiogroup" aria-label={t('characters.create.depthTitle')} className="grid grid-cols-3 gap-1.5">
                {CR_DEPTHS.map((d) => (
                  <button key={d} type="button" role="radio" aria-checked={depth === d} onClick={() => setDepth(d)} className={cn('flex min-h-14 flex-col items-start justify-center rounded-lg border px-2.5 py-1.5 text-left', depth === d ? 'border-primary bg-primary/10' : 'border-border text-muted-foreground hover:text-foreground')} data-testid={`creator-depth-${d}`}>
                    <span className="text-sm font-semibold text-foreground">{t(depthKey(d))}</span>
                    <span className="text-caption">{t(`${depthKey(d)}Hint` as Key)}</span>
                  </button>
                ))}
              </div>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium">{t('characters.create.langTitle')}</span>
              <Input value={lang} onChange={(e) => setLang(e.target.value.slice(0, 40))} placeholder={t('characters.create.langPlaceholder')} className="h-11 text-base md:h-8 md:text-sm" />
            </label>
            <label className={cn('flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border px-3', minor && 'opacity-60')}>
              <span className="flex flex-col">
                <span className="text-sm">{t('characters.create.adult')}</span>
                <span className="text-caption text-muted-foreground">{minor ? t('characters.create.adultMinor') : t('characters.create.adultHint')}</span>
              </span>
              <Switch checked={adult && !minor} disabled={minor} onCheckedChange={(v) => setAdult(!!v)} aria-label={t('characters.create.adult')} />
            </label>
          </>
        )}

        {step === 'writing' && (
          <p role="status" className="flex items-center gap-2 text-sm" data-testid="creator-writing">
            <CircleNotch className="size-4 animate-spin" aria-hidden="true" />
            {busy === 'dialogue' ? t('characters.create.writingDialogue') : t('characters.create.writingCard', { name: concept?.name ?? '' })}
          </p>
        )}

        {step === 'review' && card && (
          <div className="flex flex-col gap-3" data-testid="creator-review">
            <div className="rounded-xl border border-border bg-card p-3">
              <h3 className="text-lg font-bold">{card.name}</h3>
              {card.tags.length > 0 && <div className="mt-1 flex flex-wrap gap-1.5">{card.tags.map((tg) => <span key={tg} className="rounded-full border border-border px-2 py-0.5 text-caption text-muted-foreground">{tg}</span>)}</div>}
              {card.scenario && <p className="mt-2 text-xs text-muted-foreground">{card.scenario}</p>}
            </div>
            {lost.length > 0 && (
              <div role="alert" className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-xs" data-testid="creator-pins-lost">
                {t('characters.create.pinsLost', { pins: lost.join('; ') })}
              </div>
            )}
            <details open className="rounded-lg border border-border p-3">
              <summary className="cursor-pointer text-sm font-medium max-md:min-h-11 max-md:content-center">{t('characters.create.firstMessage')}</summary>
              <p className="mt-2 whitespace-pre-wrap text-sm">{card.first_mes}</p>
            </details>
            <details className="rounded-lg border border-border p-3">
              <summary className="cursor-pointer text-sm font-medium max-md:min-h-11 max-md:content-center">{t('characters.create.profileText')}</summary>
              <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">{compileProfileText(profileOf(card))}</p>
            </details>
            {dialogue && (
              <details className="rounded-lg border border-border p-3">
                <summary className="cursor-pointer text-sm font-medium max-md:min-h-11 max-md:content-center">{t('characters.create.dialogue')}</summary>
                <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">{dialogue}</p>
              </details>
            )}
            <div className="flex flex-col gap-2 rounded-lg border border-border p-3" data-testid="creator-lore">
              <div className="flex items-center gap-2">
                <BookOpen className="size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 text-sm font-medium">{t('characters.create.loreTitle')}</span>
                {!book && depth !== 'quick' && (
                  <Button variant="outline" className="h-11 md:h-8" disabled={busy !== null} onClick={() => void writeBook()} data-testid="creator-lore-write">
                    {busy === 'lorebook' && <CircleNotch className="size-4 animate-spin" aria-hidden="true" />}{t('characters.create.loreWrite')}
                  </Button>
                )}
                {book && <Button variant="ghost" className="h-11 md:h-8" onClick={() => setBook(null)}>{t('characters.create.loreDrop')}</Button>}
              </div>
              {!book && <p className="text-xs text-muted-foreground">{depth === 'quick' ? t('characters.create.loreQuick') : card.lore.needed ? t('characters.create.loreNeeded', { reason: card.lore.reason }) : t('characters.create.loreNotNeeded')}</p>}
              {book && (
                <ul className="flex flex-col gap-1.5">
                  {book.entries.map((e) => (
                    <li key={e.title} className="flex items-start gap-2 text-xs">
                      <span className="min-w-0 flex-1"><span className="font-medium">{e.title}</span> <span className="text-muted-foreground">· {e.keys.join(', ')}{e.secret ? ` · ${t('characters.create.loreSecret')}` : ''}{e.constant ? ` · ${t('characters.create.loreConstant')}` : ''}</span></span>
                      <button type="button" onClick={() => setBook((b) => (b ? { ...b, entries: b.entries.filter((x) => x !== e) } : b))} aria-label={t('characters.create.loreRemove', { title: e.title })} className="flex size-9 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground max-md:size-11"><X className="size-3.5" aria-hidden="true" /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {problem && (
          <div role="alert" className="flex flex-col gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm" data-testid="creator-problem">
            <p>{problem.noModel ? t('characters.create.noModel') : t('characters.create.failed', { error: problem.text })}</p>
            {problem.noModel && <Button variant="outline" className="h-11 w-fit md:h-8" onClick={onBlank}>{t('characters.new.blank')}</Button>}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-xs text-muted-foreground max-md:basis-full">{t('characters.create.foot')}</span>
        <Button variant="ghost" className="h-11 md:h-8" onClick={back} disabled={busy === 'saving'}>
          <CaretLeft className="size-4" aria-hidden="true" />{t('characters.create.back')}
        </Button>
        {waiting ? (
          <Button variant="outline" className="h-11 md:h-8" onClick={() => abort.current?.abort()} data-testid="creator-stop">{t('characters.create.stop')}</Button>
        ) : (
          <>
            <Button variant="ghost" className="h-11 md:h-8" onClick={() => { abort.current?.abort(); onClose() }}>{t('characters.create.cancel')}</Button>
            {step === 'idea' && <Button className="h-11 md:h-8" disabled={!idea.trim()} onClick={() => void askConcepts()} data-testid="creator-ask"><MagicWand className="size-4" aria-hidden="true" />{t('characters.create.ask')}</Button>}
            {step === 'concepts' && (
              <>
                <Button variant="outline" className="h-11 md:h-8" onClick={() => void askConcepts()} data-testid="creator-reroll-all"><ArrowsClockwise className="size-4" aria-hidden="true" />{t('characters.create.rerollAll')}</Button>
                <Button className="h-11 md:h-8" disabled={!concept} onClick={() => setStep('shape')} data-testid="creator-pick">{t('characters.create.pick')}</Button>
              </>
            )}
            {step === 'shape' && <Button className="h-11 md:h-8" onClick={() => void write()} data-testid="creator-write">{t('characters.create.write')}</Button>}
            {step === 'review' && <Button className="h-11 md:h-8" disabled={busy === 'saving'} onClick={save} data-testid="creator-save">{busy === 'saving' && <CircleNotch className="size-4 animate-spin" aria-hidden="true" />}{t('characters.create.save')}</Button>}
          </>
        )}
      </div>
    </>
  )
}
