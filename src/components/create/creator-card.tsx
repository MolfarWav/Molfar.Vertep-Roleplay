// The last step of the New character wizard (#629): the written card, every part of it editable before it is saved.

import { useDeferredValue, useMemo, useState } from 'react'
import { ArrowsLeftRight, CaretRight, CircleNotch, LockSimple, Plus, Warning, Check } from '@phosphor-icons/react'
import { CTA_INK, Chip, Face, SMALL } from '@/components/create/creator-parts'
import { PartBody, partTitle } from '@/components/create/creator-sections'
import { Button } from '@/components/ui/button'
import { TONES, type ToneName } from '@/components/ui/tone'
import { useIsMobile } from '@/hooks/use-mobile'
import { useT } from '@/hooks/use-t'
import { layerCard } from '@/lib/creator/build'
import { ageClash } from '@/lib/creator/checks'
import { PARTS, dialogueBehind, hasPart, swapWritten, type CreatorDraft, type PartId, type WrittenCard } from '@/lib/creator/draft'
import { missingPins } from '@/lib/creator/pins'
import { useCreator } from '@/lib/creator/wizard'
import { SECTION_IDS, type Profile } from '@/lib/profile'
import { useApp } from '@/lib/store'
import { estimateTokens, formatTokens } from '@/lib/tokens'
import { cn } from '@/lib/utils'

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length
const PART_TONE: Record<PartId, ToneName> = { who: 'sky', summary: 'violet', bond: 'pink', people: 'red', first: 'amber', dialogue: 'emerald', lore: 'neutral', portrait: 'neutral', opening: 'neutral' }
/** The parts under the line: a card is whole without them. */
const EXTRA: readonly PartId[] = ['lore', 'portrait', 'opening']

/** The Profile's sections that say something, identity among them. */
const filledSections = (p: Record<string, unknown>): number => ['identity', 'lists', ...SECTION_IDS].filter((k) => {
  const v = p[k]
  return !!v && typeof v === 'object' && Object.values(v).some((x) => (Array.isArray(x) ? x.length > 0 : typeof x === 'string' && !!x.trim()))
}).length

/** One line under a part's name: what is in it, or what it takes to have it. */
function usePartNote(w: WrittenCard, draft: CreatorDraft) {
  const t = useT()
  const phone = useIsMobile()
  const { card } = w
  return (id: PartId): string => {
    if (id !== 'portrait' && w.kept.includes(id)) return t('characters.create.keptSub')
    switch (id) {
      case 'who': { const n = filledSections(card.profile); return t(n === 1 ? 'characters.create.whoSub1' : 'characters.create.whoSubN', { n }) }
      case 'summary': return t(card.summary?.trim() ? 'characters.create.summarySub' : 'characters.create.summaryAdd')
      case 'bond': return phone && card.bond?.who.trim() ? card.bond.who : t('characters.create.bondSub')
      case 'people': {
        const people = card.people ?? []
        if (!people.length) return t('characters.create.peopleAdd')
        const n = t(people.length === 1 ? 'characters.create.ties1' : 'characters.create.tiesN', { n: people.length })
        return people.every((p) => p.back.trim()) ? t('characters.create.bothWays', { n }) : n
      }
      case 'first': return card.first_mes.trim() ? t('characters.create.words', { n: wordCount(card.first_mes) }) : t('characters.create.emptyPart')
      case 'dialogue': {
        if (!w.dialogue.trim()) return t('characters.create.dialogueAdd')
        const n = w.dialogue.split(/<START>/i).filter((s) => s.trim()).length
        return t(n === 1 ? 'characters.create.scenes1' : 'characters.create.scenesN', { n })
      }
      case 'lore': return w.book ? t('characters.create.loreCount', { n: w.book.entries.length }) : t(card.lore.needed ? 'characters.create.loreSuggested' : 'characters.create.loreOptional')
      case 'portrait': return t(draft.portrait ? 'characters.create.portraitSub' : 'characters.create.portraitAdd')
      case 'opening': return w.opening.trim() ? t('characters.create.words', { n: wordCount(w.opening) }) : t('characters.create.openingAdd')
    }
  }
}

function PartState({ id, w, draft, busy }: { id: PartId; w: WrittenCard; draft: CreatorDraft; busy: boolean }) {
  const t = useT()
  if (busy) return <CircleNotch className="size-4 shrink-0 animate-spin" aria-hidden="true" />
  if (id !== 'portrait' && w.kept.includes(id)) return <LockSimple className={cn('size-4 shrink-0', CTA_INK)} aria-hidden="true" />
  if (id === 'portrait' ? draft.portrait : hasPart(w, id)) return id === 'dialogue' && dialogueBehind(w)
    ? <Warning className={cn('size-4 shrink-0', TONES.amber.ink)} aria-label={t('characters.create.dialogueBehind')} />
    : <Check className={cn('size-4 shrink-0', TONES.emerald.ink)} aria-hidden="true" />
  return <Plus className={cn('size-4 shrink-0', TONES.amber.ink)} aria-hidden="true" />
}

function PartList({ draft, w, shown, onPart }: { draft: CreatorDraft; w: WrittenCard; shown: PartId | null; onPart: (id: PartId) => void }) {
  const t = useT()
  const busy = useCreator((s) => s.busy)
  const note = usePartNote(w, draft)
  return (
    <nav aria-label={t('characters.create.partsAria')} className="flex flex-col gap-0.75 max-md:gap-0 max-md:border-t max-md:border-border">
      {PARTS.map((id) => (
        <div key={id} className="contents">
          {id === EXTRA[0] && <div aria-hidden="true" className="mx-2.5 my-2 h-px bg-border max-md:hidden" />}
          <button type="button" aria-current={shown === id ? 'true' : undefined} onClick={() => onPart(id)} className={cn('flex min-h-13 w-full items-center gap-2.5 rounded-[10px] border px-2.5 py-1.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60 max-md:min-h-14 max-md:gap-3 max-md:rounded-none max-md:border-0 max-md:border-b max-md:border-border max-md:px-3.5 max-md:py-2', shown === id ? 'border-cta bg-cta/15' : 'border-transparent hover:bg-muted/60')} data-testid={`creator-part-${id}`}>
            <span aria-hidden="true" className={cn('size-2.25 shrink-0 rounded-full', TONES[PART_TONE[id]].square)} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm leading-tight font-semibold max-md:text-body">{partTitle(t, id, w)}</span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground max-md:text-base">{note(id)}</span>
            </span>
            {/* the part that is open says so by its frame */}
            {(shown !== id || busy === id) && <PartState id={id} w={w} draft={draft} busy={busy === id} />}
            <CaretRight className="size-4 shrink-0 text-muted-foreground md:hidden" aria-hidden="true" />
          </button>
        </div>
      ))}
    </nav>
  )
}

interface Finding { id: string; ok?: boolean; text: string; places?: { part: PartId; text: string }[] }

/** What the app checked itself, without a model. */
function useChecks(draft: CreatorDraft): { checks: Finding[]; tokens: number } {
  const t = useT()
  const w = useDeferredValue(draft.written)
  const name = w?.card.name.trim() ?? ''
  const taken = useApp((s) => !!name && s.characters.some((c) => c.id !== draft.ids.char && c.name.trim().toLowerCase() === name.toLowerCase()))
  const text = useMemo(() => { if (!w) return ''; const c = layerCard(w.card); return [c.name, c.description, c.personality, c.scenario, c.first_mes, w.dialogue].join('\n') }, [w])
  // the Summary stands in for the Profile's lists: a fact that is only in the lists is in the card and not in the chats
  const unread = useMemo(() => missingPins(draft.pins, text), [draft.pins, text])
  const lost = useMemo(() => (unread.length && w ? missingPins(unread, JSON.stringify(w.card.profile)) : []), [unread, w])
  const behind = unread.filter((p) => !lost.includes(p))
  const tokens = useMemo(() => estimateTokens(text), [text])
  const checks: Finding[] = []
  if (!w) return { checks, tokens }
  if (lost.length) checks.push({ id: 'pins-lost', text: t('characters.create.pinsLost', { pins: lost.join('; ') }) })
  if (behind.length) checks.push({ id: 'pins-unread', text: t('characters.create.pinsUnread', { pins: behind.join('; ') }), places: [{ part: 'summary', text: t('characters.create.openSummary') }] })
  if (draft.pins.length && !unread.length) checks.push({ id: 'pins-ok', ok: true, text: t('characters.create.pinsOk') })
  const age = (w.card.profile as Profile).identity?.age
  const found = ([['first', w.card.first_mes], ['first', w.card.scenario], ['summary', w.card.summary ?? ''], ['opening', w.opening]] as const).map(([part, s]) => ({ part, clash: ageClash(age, s) })).find((x) => x.clash)
  if (found) {
    const quote = found.clash!.quote
    const where = partTitle(t, found.part, w)
    checks.push({ id: 'age', text: t('characters.create.ageDiffers', { age: age ?? '', quote, where }), places: [{ part: 'who', text: t('characters.create.ageProfile', { age: age ?? '' }) }, { part: found.part, text: t('characters.create.agePlace', { quote, where }) }] })
  } else if (/\d/.test(age ?? '')) checks.push({ id: 'age-ok', ok: true, text: t('characters.create.ageOk') })
  if (dialogueBehind(w)) checks.push({ id: 'dialogue', text: t('characters.create.dialogueOld'), places: [{ part: 'dialogue', text: t('characters.create.openDialogue') }] })
  if (taken) checks.push({ id: 'name-taken', text: t('characters.create.nameTaken', { name }) })
  return { checks, tokens }
}

function CheckList({ checks, onPart }: { checks: Finding[]; onPart: (id: PartId) => void }) {
  const t = useT()
  const [places, setPlaces] = useState(false)
  return (
    <ul className="flex flex-col gap-2 text-base" data-testid="creator-checks">
      {checks.map((c) => (
        <li key={c.id} className="flex items-start gap-2" data-testid={`creator-${c.id}`}>
          {c.ok ? <Check className={cn('mt-0.5 size-4 shrink-0', TONES.emerald.ink)} aria-hidden="true" /> : <Warning className={cn('mt-0.5 size-4 shrink-0', TONES.amber.ink)} aria-hidden="true" />}
          <div className="flex min-w-0 flex-col items-start gap-1">
            <span className="break-words">{c.text}</span>
            {c.places && c.places.length > 1 && !places && <Button variant="link" className={cn('h-auto p-0 text-base underline max-md:min-h-10', CTA_INK)} onClick={() => setPlaces(true)} data-testid="creator-places">{t('characters.create.showPlaces')}</Button>}
            {c.places && (c.places.length === 1 || places) && c.places.map((p) => <Button key={p.part} variant="link" className={cn('h-auto justify-start p-0 text-left text-base whitespace-normal underline max-md:min-h-10', CTA_INK)} onClick={() => onPart(p.part)} data-testid={`creator-place-${p.part}`}>{p.text}</Button>)}
          </div>
        </li>
      ))}
    </ul>
  )
}

/** The person as they will be saved, with what the app checked. */
function Glance({ draft, w, onPart, phone, className }: { draft: CreatorDraft; w: WrittenCard; onPart: (id: PartId) => void; phone: boolean; className?: string }) {
  const t = useT()
  const { busy, edit } = useCreator()
  const { checks, tokens } = useChecks(draft)
  const [shown, setShown] = useState(false)
  const identity = (w.card.profile as Profile).identity ?? {}
  const meta = [identity.occupation, identity.age, identity.pronouns].map((s) => s?.trim()).filter((s): s is string => !!s && s.length < 60).join(' · ')
  const chips = (
    <div className="flex flex-wrap gap-1.5">
      <Chip tone="sky">{t('characters.create.single')}</Chip>
      <Chip tone="amber" className="tabular-nums">{t('characters.create.tokens', { n: formatTokens(tokens) })}</Chip>
    </div>
  )
  const before = draft.before && (
    <div className="flex flex-col items-start gap-1">
      <Button variant="outline" className={cn(SMALL, 'max-w-full')} disabled={busy !== null} onClick={() => edit(swapWritten)} title={t('characters.create.beforeHint')} data-testid="creator-before"><ArrowsLeftRight className="size-4" aria-hidden="true" /><span className="truncate">{t('characters.create.before')}</span></Button>
      <p className="text-xs text-muted-foreground">{t('characters.create.beforeHint')}</p>
    </div>
  )
  const warnings = checks.filter((c) => !c.ok).length
  if (phone) return (
    <aside aria-label={t('characters.create.glance')} className={cn('flex flex-col gap-3 p-3.5', className)} data-testid="creator-glance">
      <div className="flex items-center gap-3.5">
        <Face at={draft.picked} src={draft.portrait} className="h-26 w-21" />
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          {meta && <p className="text-sm">{meta}</p>}
          {chips}
          {warnings > 0 && <Button variant="link" aria-expanded={shown} className={cn('h-auto min-h-10 p-0 text-base underline', CTA_INK)} onClick={() => setShown(!shown)} data-testid="creator-warnings"><Warning className={cn('size-4', TONES.amber.ink)} aria-hidden="true" />{t(warnings === 1 ? 'characters.create.toCheck1' : 'characters.create.toCheckN', { n: warnings })}</Button>}
        </div>
      </div>
      {shown && <CheckList checks={checks} onPart={onPart} />}
      {before}
    </aside>
  )
  return (
    <aside aria-label={t('characters.create.glance')} className={cn('flex min-w-0 flex-col gap-3 bg-card p-4', className)} data-testid="creator-glance">
      <button type="button" onClick={() => onPart('portrait')} aria-label={t('characters.create.portraitTitle')} className="block w-full rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-ring/60"><Face at={draft.picked} src={draft.portrait} className="h-47.5 w-full rounded-[10px]" /></button>
      <div>
        <h3 className="text-lg leading-snug font-bold break-words">{w.card.name.trim() || t('characters.create.unnamed')}</h3>
        {meta && <p className="text-base text-muted-foreground">{meta}</p>}
      </div>
      {chips}
      {checks.length > 0 && <div className="flex flex-col gap-2"><h4 className="text-xs font-semibold text-muted-foreground">{t('characters.create.checks')}</h4><CheckList checks={checks} onPart={onPart} /></div>}
      {before}
      <p className="mt-auto text-xs text-muted-foreground">{t('characters.create.notSaved')}</p>
    </aside>
  )
}

export function CreatorCard({ draft, part, onPart, onClose }: { draft: CreatorDraft; part: PartId | null; onPart: (id: PartId | null) => void; onClose: () => void }) {
  const phone = useIsMobile()
  const w = draft.written
  if (!w) return null
  if (phone) return part ? <PartBody id={part} draft={draft} w={w} phone onClose={onClose} /> : (
    <div className="flex flex-col" data-testid="creator-review">
      <Glance draft={draft} w={w} onPart={onPart} phone />
      <PartList draft={draft} w={w} shown={null} onPart={onPart} />
    </div>
  )
  const shown = part ?? 'who'
  // each column scrolls by itself, so the list and the person stay in sight while a long part is read
  return (
    <div className="grid h-full grid-cols-[16rem_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] lg:grid-cols-[16rem_minmax(0,1fr)_18.125rem]" data-testid="creator-review">
      <div className="overflow-y-auto overscroll-contain border-r border-border px-2.5 py-3.5">
        <PartList draft={draft} w={w} shown={shown} onPart={onPart} />
        <Glance draft={draft} w={w} onPart={onPart} phone={false} className="mt-3 rounded-xl border border-border lg:hidden" />
      </div>
      <div key={shown} className="min-w-0 overflow-y-auto overscroll-contain"><PartBody id={shown} draft={draft} w={w} phone={false} onClose={onClose} /></div>
      <Glance draft={draft} w={w} onPart={onPart} phone={false} className="overflow-y-auto overscroll-contain border-l border-border max-lg:hidden" />
    </div>
  )
}
