// The last step of the New character wizard (#629): the written card, every part of it editable before it is saved.

import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import { ArrowsLeftRight, CaretLeft, CaretRight, CheckCircle, CircleNotch, MagicWand, Trash, Warning } from '@phosphor-icons/react'
import { CommaInput } from '@/components/create/creator-parts'
import { ProfileForm } from '@/components/profile/profile-form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { TONES, type ToneName } from '@/components/ui/tone'
import { useIsMobile } from '@/hooks/use-mobile'
import { useT } from '@/hooks/use-t'
import { profileOf } from '@/lib/creator/build'
import { dialogueBehind, editCard, editWritten, renameCard, swapWritten, type CreatorDraft } from '@/lib/creator/draft'
import type { CrLoreEntry } from '@/lib/creator/packs/character.js'
import { missingPins } from '@/lib/creator/pins'
import { useCreator } from '@/lib/creator/wizard'
import { compileProfileText, type Profile } from '@/lib/profile'
import { useApp } from '@/lib/store'
import { estimateTokens, formatTokens } from '@/lib/tokens'
import { cn } from '@/lib/utils'

export type PartId = 'who' | 'scenario' | 'first' | 'dialogue' | 'lore'
const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium">{label}</span>
      {children}
      {hint && <span className="text-caption text-muted-foreground">{hint}</span>}
    </label>
  )
}

function LoreEntryRow({ e, onChange, onRemove }: { e: CrLoreEntry; onChange: (patch: Partial<CrLoreEntry>) => void; onRemove: () => void }) {
  const t = useT()
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3" data-testid="creator-lore-entry">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{e.title}</span>
        {e.secret && <span className={cn('rounded-full border px-2 text-caption', TONES.amber.chip)}>{t('characters.create.loreSecret')}</span>}
        {e.constant && <span className={cn('rounded-full border px-2 text-caption', TONES.sky.chip)}>{t('characters.create.loreConstant')}</span>}
        <Button variant="ghost" size="icon" className="max-md:size-11" onClick={onRemove} aria-label={t('characters.create.loreRemove', { title: e.title })}><Trash className="size-4" aria-hidden="true" /></Button>
      </div>
      {!e.constant && <Field label={t('characters.create.loreKeys')}><CommaInput value={e.keys} onChange={(keys) => onChange({ keys })} className="h-9 text-base max-md:h-11 md:text-sm" /></Field>}
      <Field label={t('characters.create.loreText')}><Textarea value={e.content} rows={3} onChange={(ev) => onChange({ content: ev.target.value })} className="text-base md:text-sm" /></Field>
    </li>
  )
}

/** The part being edited. */
function PartBody({ part, draft }: { part: PartId; draft: CreatorDraft }) {
  const t = useT()
  const { busy, edit, writeDialogue, writeBook } = useCreator()
  const w = draft.written
  if (!w) return null
  const { card, book } = w
  if (part === 'who') return (
    <>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t('characters.create.name')}><Input value={card.name} maxLength={80} onChange={(e) => { const v = e.target.value; edit((d) => renameCard(d, v)) }} className="h-9 text-base max-md:h-11 md:text-sm" data-testid="creator-name" /></Field>
        <Field label={t('characters.create.tags')} hint={t('characters.create.tagsHint')}><CommaInput value={card.tags} onChange={(tags) => edit((d) => editCard(d, { tags }))} className="h-9 text-base max-md:h-11 md:text-sm" /></Field>
      </div>
      {/* the stored profile itself, not profileOf: that one fills an emptied first name in again */}
      <ProfileForm p={card.profile as Profile} save={(p: Profile) => edit((d) => editCard(d, { profile: p as Record<string, unknown> }))} mode="character" fold />
    </>
  )
  if (part === 'scenario') return <Field label={t('characters.create.scenarioTitle')} hint={t('characters.create.scenarioHint')}><Textarea value={card.scenario} rows={8} onChange={(e) => { const v = e.target.value; edit((d) => editCard(d, { scenario: v })) }} className="text-base md:text-sm" data-testid="creator-scenario" /></Field>
  if (part === 'first') return <Field label={t('characters.create.firstMessage')} hint={t('characters.create.firstHint')}><Textarea value={card.first_mes} rows={16} onChange={(e) => { const v = e.target.value; edit((d) => editCard(d, { first_mes: v })) }} className="text-base md:text-sm" data-testid="creator-first" /></Field>
  if (part === 'dialogue') {
    const running = busy === 'dialogue'
    return (
      <>
        <Field label={t('characters.create.dialogue')} hint={t('characters.create.dialogueHint')}><Textarea value={w.dialogue} rows={14} disabled={running} placeholder={t('characters.create.dialogueNone')} onChange={(e) => { const v = e.target.value; edit((d) => editWritten(d, { dialogue: v })) }} className="text-base md:text-sm" data-testid="creator-dialogue" /></Field>
        {dialogueBehind(w) && !running && <p className="flex items-center gap-2 text-xs"><Warning className={cn('size-4 shrink-0', TONES.amber.ink)} aria-hidden="true" />{t('characters.create.dialogueBehind')}</p>}
        <Button variant="outline" className="h-9 w-fit max-md:h-11" disabled={busy !== null} onClick={() => void writeDialogue()} data-testid="creator-dialogue-write">
          {running ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <MagicWand className="size-4" aria-hidden="true" />}
          {t(running ? 'characters.create.writingDialogue' : w.dialogue.trim() ? 'characters.create.writeOneAgain' : 'characters.create.writeOne')}
        </Button>
      </>
    )
  }
  const running = busy === 'lorebook'
  const setEntries = (fn: (es: CrLoreEntry[]) => CrLoreEntry[]) => edit((d) => {
    const b = d.written?.book
    if (!b) return d
    const entries = fn(b.entries)
    return editWritten(d, { book: entries.length ? { ...b, entries } : null })
  })
  return (
    <>
      <p className="text-sm text-muted-foreground">{card.lore.needed && card.lore.reason ? t('characters.create.loreNeeded', { reason: card.lore.reason }) : t('characters.create.loreNotNeeded')}</p>
      {book && <Field label={t('characters.create.loreName')}><Input value={book.name} maxLength={120} placeholder={card.name} onChange={(e) => { const name = e.target.value; edit((d) => (d.written?.book ? editWritten(d, { book: { ...d.written.book, name } }) : d)) }} className="h-9 text-base max-md:h-11 md:text-sm" /></Field>}
      {book && <ul className="flex flex-col gap-2">{book.entries.map((e, i) => (
        <LoreEntryRow key={`${i}|${e.title}`} e={e} onChange={(patch) => setEntries((es) => es.map((x, j) => (j === i ? { ...x, ...patch } : x)))} onRemove={() => setEntries((es) => es.filter((_, j) => j !== i))} />
      ))}</ul>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" className="h-9 max-md:h-11" disabled={busy !== null} onClick={() => void writeBook()} data-testid="creator-lore-write">
          {running ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <MagicWand className="size-4" aria-hidden="true" />}
          {t(running ? 'characters.create.writingLore' : book ? 'characters.create.writeOneAgain' : 'characters.create.writeOne')}
        </Button>
        {book && <Button variant="ghost" className="h-9 max-md:h-11" disabled={busy !== null} onClick={() => edit((d) => editWritten(d, { book: null }))}>{t('characters.create.loreDrop')}</Button>}
      </div>
    </>
  )
}

/** What will be saved, in a few lines, with what the app checked itself. */
function Glance({ draft, className }: { draft: CreatorDraft; className?: string }) {
  const t = useT()
  const { busy, edit } = useCreator()
  const w = useDeferredValue(draft.written)
  const name = w?.card.name.trim() ?? ''
  const taken = useApp((s) => !!name && s.characters.some((c) => c.id !== draft.ids.char && c.name.trim().toLowerCase() === name.toLowerCase()))
  const text = useMemo(() => (w ? [w.card.name, compileProfileText(profileOf(w.card)), w.card.scenario, w.card.first_mes, w.dialogue].join('\n') : ''), [w])
  const lost = useMemo(() => missingPins(draft.pins, text), [draft.pins, text])
  if (!w) return null
  const line = w.card.scenario.trim() || w.card.first_mes.trim()
  return (
    <aside aria-label={t('characters.create.glance')} className={cn('flex min-w-0 flex-col gap-3', className)} data-testid="creator-glance">
      <div>
        <h3 className="break-words text-lg font-bold leading-tight">{name || t('characters.create.unnamed')}</h3>
        <p className="text-xs text-muted-foreground tabular-nums">{t('characters.create.tokens', { n: formatTokens(estimateTokens(text)) })}</p>
      </div>
      {w.card.tags.length > 0 && <div className="flex flex-wrap gap-1.5">{w.card.tags.map((tg) => <span key={tg} className="rounded-full border border-border px-2 text-caption text-muted-foreground">{tg}</span>)}</div>}
      {line && <p className="line-clamp-5 text-xs text-muted-foreground max-md:hidden">{line}</p>}
      {(draft.pins.length > 0 || taken) && (
        <div className="flex flex-col gap-1.5 text-xs">
          <h4 className="font-semibold">{t('characters.create.checks')}</h4>
          {draft.pins.length > 0 && (lost.length
            ? <p role="alert" className="flex items-start gap-1.5" data-testid="creator-pins-lost"><Warning className={cn('mt-px size-4 shrink-0', TONES.amber.ink)} aria-hidden="true" />{t('characters.create.pinsLost', { pins: lost.join('; ') })}</p>
            : <p className="flex items-start gap-1.5" data-testid="creator-pins-ok"><CheckCircle className={cn('mt-px size-4 shrink-0', TONES.emerald.ink)} aria-hidden="true" />{t('characters.create.pinsOk')}</p>)}
          {taken && <p className="flex items-start gap-1.5" data-testid="creator-name-taken"><Warning className={cn('mt-px size-4 shrink-0', TONES.amber.ink)} aria-hidden="true" />{t('characters.create.nameTaken', { name })}</p>}
        </div>
      )}
      {draft.before && (
        <div className="flex flex-col gap-1.5">
          <Button variant="outline" className="h-9 w-fit max-w-full max-md:h-11" disabled={busy !== null} onClick={() => edit(swapWritten)} data-testid="creator-before"><ArrowsLeftRight className="size-4" aria-hidden="true" /><span className="truncate">{t('characters.create.before')}</span></Button>
          <p className="text-caption text-muted-foreground">{t('characters.create.beforeHint')}</p>
        </div>
      )}
    </aside>
  )
}

export function CreatorCard({ draft }: { draft: CreatorDraft }) {
  const t = useT()
  const phone = useIsMobile()
  const busy = useCreator((s) => s.busy)
  const [part, setPart] = useState<PartId | null>(null)
  const w = draft.written
  if (!w) return null
  const words = (s: string) => (s.trim() ? t('characters.create.words', { n: wordCount(s) }) : t('characters.create.emptyPart'))
  const parts: { id: PartId; title: string; state: string; tone: ToneName; running?: boolean }[] = [
    { id: 'who', title: t('characters.create.who'), state: t('characters.create.whoHint'), tone: 'emerald' },
    { id: 'scenario', title: t('characters.create.scenarioTitle'), state: words(w.card.scenario), tone: w.card.scenario.trim() ? 'emerald' : 'neutral' },
    { id: 'first', title: t('characters.create.firstMessage'), state: words(w.card.first_mes), tone: w.card.first_mes.trim() ? 'emerald' : 'amber' },
    { id: 'dialogue', title: t('characters.create.dialogue'), state: busy === 'dialogue' ? t('characters.create.writingDialogue') : words(w.dialogue), tone: dialogueBehind(w) ? 'amber' : w.dialogue.trim() ? 'emerald' : 'neutral', running: busy === 'dialogue' },
    { id: 'lore', title: t('characters.create.loreTitle'), state: busy === 'lorebook' ? t('characters.create.writingLore') : w.book ? t('characters.create.loreCount', { n: w.book.entries.length }) : t(w.card.lore.needed ? 'characters.create.loreSuggested' : 'characters.create.loreOptional'), tone: w.book ? 'emerald' : w.card.lore.needed ? 'sky' : 'neutral', running: busy === 'lorebook' },
  ]
  const shown = part ?? (phone ? null : 'who')
  const list = (
    <nav aria-label={t('characters.create.partsAria')} className="flex flex-col gap-1">
      {parts.map((p) => (
        <button key={p.id} type="button" aria-current={shown === p.id ? 'true' : undefined} onClick={() => setPart(p.id)} className={cn('flex min-h-13 w-full items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 max-md:min-h-14', shown === p.id ? 'border-cta bg-cta/10' : 'border-transparent hover:bg-accent/50 max-md:border-border')} data-testid={`creator-part-${p.id}`}>
          {p.running ? <CircleNotch className="size-3 shrink-0 animate-spin" aria-hidden="true" /> : <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', TONES[p.tone].square)} />}
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{p.title}</span>
            <span className="block truncate text-caption text-muted-foreground">{p.state}</span>
          </span>
          <CaretRight className="size-4 shrink-0 text-muted-foreground md:hidden" aria-hidden="true" />
        </button>
      ))}
    </nav>
  )
  if (phone) return shown ? (
    <div className="flex flex-col gap-4 p-4" data-testid="creator-review">
      <Button variant="ghost" className="-ml-2 h-11 w-fit" onClick={() => setPart(null)} data-testid="creator-parts-back"><CaretLeft className="size-4" aria-hidden="true" />{t('characters.create.allParts')}</Button>
      <PartBody part={shown} draft={draft} />
    </div>
  ) : (
    <div className="flex flex-col gap-4 p-4" data-testid="creator-review">
      <Glance draft={draft} />
      {list}
    </div>
  )
  return (
    <div className="grid min-h-full grid-cols-[13rem_minmax(0,1fr)] grid-rows-[auto_1fr] lg:grid-cols-[13rem_minmax(0,1fr)_15rem]" data-testid="creator-review">
      <div className="border-border p-3 lg:row-span-2 lg:border-r">{list}</div>
      <div className="col-start-2 row-span-2 row-start-1 flex min-w-0 flex-col gap-4 p-4 max-lg:border-l max-lg:border-border">{shown && <PartBody part={shown} draft={draft} />}</div>
      <Glance draft={draft} className="px-5 pb-4 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:border-l lg:border-border lg:bg-card/50 lg:p-4" />
    </div>
  )
}
