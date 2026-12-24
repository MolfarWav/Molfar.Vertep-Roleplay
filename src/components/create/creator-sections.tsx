// The parts of the written card in the New character wizard (#629): their names, their fields, and "Redo only this part".

import { useState, type ReactNode } from 'react'
import { ArrowClockwise, ArrowsLeftRight, CircleNotch, LockSimple, MagicWand, Plus, Trash, Warning } from '@phosphor-icons/react'
import { PictureBox } from '@/components/create/creator-idea'
import { Box, CTA_INK, CommaInput, Opt, SMALL, type Key } from '@/components/create/creator-parts'
import { CardPortraitDialog } from '@/components/portraits/portrait-dialogs'
import { ProfileForm } from '@/components/profile/profile-form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { TONES } from '@/components/ui/tone'
import { useT } from '@/hooks/use-t'
import { layerCard, pronounIn } from '@/lib/creator/build'
import { dialogueBehind, editCard, editWritten, hasPart, renameCard, swapPart, toggleKept, type CreatorDraft, type PartId, type WrittenCard, type WrittenPart } from '@/lib/creator/draft'
import { CR_CLASSES, type CrBond, type CrLoreEntry, type CrPerson } from '@/lib/creator/packs/character.js'
import { useCreator } from '@/lib/creator/wizard'
import { familiarityBand } from '@/lib/dashboard'
import { imageAsDataUrl } from '@/lib/engine'
import { openExtensionsAt } from '@/lib/extensions-tab'
import type { Profile } from '@/lib/profile'
import { useApp } from '@/lib/store'
import { estimateTokens, formatTokens } from '@/lib/tokens'
import { cn } from '@/lib/utils'

type T = ReturnType<typeof useT>

const TITLE_WORD = /^(the|a|an|old|sir|lady|lord|captain|doctor|dr|mr|mrs|ms|miss|saint|st|madame|father|mother|sister|brother|king|queen|prince|princess|капітан\p{L}*|пан\p{L}*|стар\p{L}*|лікар\p{L}*|отець|мати|король|королева)\.?$/iu
/** "Marta" of "Marta Sey"; a name that starts with a title or an article stays whole. */
export function shortName(name: string): string {
  const words = name.trim().split(/\s+/)
  return words.length > 1 && !TITLE_WORD.test(words[0]!) ? words[0]! : name.trim()
}
const nameIn = (w: WrittenCard) => shortName(w.card.name)
/** The wording that fits the character: she, he, or one that needs neither. */
const said = (w: WrittenCard, key: 'who' | 'people' | 'bondWho' | 'knows' | 'meets' | 'closer' | 'away' | 'personIs' | 'personBack') => `characters.create.${key}.${pronounIn(w.card.profile as Profile)}` as Key

export function partTitle(t: T, id: PartId, w: WrittenCard): string {
  switch (id) {
    case 'who': case 'people': return t(said(w, id))
    case 'bond': return t('characters.create.bondTitle', { name: nameIn(w) || t('characters.create.unnamed') })
    case 'summary': return t('characters.create.summaryTitle')
    case 'first': return t('characters.create.firstMessage')
    case 'dialogue': return t('characters.create.dialogue')
    case 'lore': return t('characters.create.loreTitle')
    case 'portrait': return t('characters.create.portraitTitle')
    case 'opening': return t('characters.create.openingTitle')
  }
}

function Field({ label, hint, children, group, className }: { label: string; hint?: string; className?: string; children: ReactNode; /** several controls, not one */ group?: boolean }) {
  const head = <span className="flex flex-wrap items-baseline gap-x-2"><span className="text-sm font-semibold">{label}</span>{hint && <span className="text-xs text-muted-foreground">{hint}</span>}</span>
  return group ? <div role="group" aria-label={label} className={cn('flex min-w-0 flex-col gap-1.5', className)}>{head}{children}</div> : <label className={cn('flex min-w-0 flex-col gap-1.5', className)}>{head}{children}</label>
}
const INPUT = 'h-10 bg-card text-base max-md:h-11 md:text-sm'
const AREA = 'bg-card text-base md:text-sm'

const KNOWS = [['barely', 5], ['little', 15], ['fair', 40], ['well', 70], ['through', 90]] as const
const NO_BOND: CrBond = { who: '', knows: null, class: '', closer: '', away: '' }

/** How it starts between the character and the user. */
function BondBody({ w }: { w: WrittenCard }) {
  const t = useT()
  const edit = useCreator((s) => s.edit)
  const bond = w.card.bond ?? NO_BOND
  const set = (patch: Partial<CrBond>) => edit((d) => editCard(d, { bond: { ...(d.written?.card.bond ?? NO_BOND), ...patch } }))
  const band = bond.knows === null ? null : familiarityBand(bond.knows)
  return (
    <>
      <Field label={t(said(w, 'bondWho'))} hint={t('characters.create.bondWhoHint')}><Input value={bond.who} maxLength={200} onChange={(e) => set({ who: e.target.value })} placeholder={t('characters.create.bondWhoPlaceholder')} className={INPUT} data-testid="creator-bond-who" /></Field>
      <Field group label={t(said(w, 'knows'))} hint={t('characters.create.knowsHint')}>
        <div className="flex flex-wrap gap-1.5">{KNOWS.map(([id, at]) => <Opt key={id} on={band === id} onClick={() => set({ knows: band === id ? null : at })} data-testid={`creator-knows-${id}`}>{t(`dash.knows.${id}`)}</Opt>)}</div>
      </Field>
      <Field group label={t(said(w, 'meets'))}>
        <div className="flex flex-wrap gap-1.5">{CR_CLASSES.map((c) => <Opt key={c} on={bond.class === c} onClick={() => set({ class: bond.class === c ? '' : c })} data-testid={`creator-class-${c}`}>{t(`soul.class.${c}`)}</Opt>)}</div>
      </Field>
      <Field group label={t('characters.create.changesTitle')} hint={t('characters.create.changesHint')}>
        <div className="grid gap-2.5 md:grid-cols-2">
          {([['closer', TONES.emerald.ink], ['away', TONES.red.ink]] as const).map(([k, ink]) => (
            <label key={k} className="flex flex-col gap-1 rounded-xl border border-border bg-card p-3.5 focus-within:border-cta">
              <span className={cn('text-xs font-semibold', ink)}>{t(said(w, k))}</span>
              <Textarea value={bond[k]} maxLength={300} rows={2} onChange={(e) => set({ [k]: e.target.value })} className="min-h-0 resize-none rounded-none border-0 bg-transparent p-0 text-base shadow-none focus-visible:ring-0 dark:bg-transparent" data-testid={`creator-bond-${k}`} />
            </label>
          ))}
        </div>
      </Field>
    </>
  )
}

function PeopleBody({ w }: { w: WrittenCard }) {
  const t = useT()
  const edit = useCreator((s) => s.edit)
  const people = w.card.people ?? []
  const set = (fn: (p: CrPerson[]) => CrPerson[]) => edit((d) => editCard(d, { people: fn(d.written?.card.people ?? []) }))
  const change = (i: number, patch: Partial<CrPerson>) => set((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  return (
    <>
      <p className="text-base text-muted-foreground">{t('characters.create.peopleHint')}</p>
      {people.map((p, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a person has no id, and the name is being typed
        <Box key={i} className="flex flex-col gap-3" data-testid="creator-person">
          <div className="flex items-end gap-2">
            <Field className="flex-1" label={t('characters.create.name')}><Input value={p.name} maxLength={80} onChange={(e) => change(i, { name: e.target.value })} className={INPUT} /></Field>
            <Button variant="ghost" size="icon" className="size-10 max-md:size-11" onClick={() => set((ps) => ps.filter((_, j) => j !== i))} aria-label={t('characters.create.personRemove', { name: p.name })}><Trash className="size-4" aria-hidden="true" /></Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={t(said(w, 'personIs'))}><Input value={p.relation} maxLength={80} onChange={(e) => change(i, { relation: e.target.value })} className={INPUT} /></Field>
            <Field label={t(said(w, 'personBack'))}><Input value={p.back} maxLength={40} onChange={(e) => change(i, { back: e.target.value })} className={INPUT} /></Field>
          </div>
          <Field label={t('characters.create.personNotes')}><Textarea value={p.notes} maxLength={400} rows={2} onChange={(e) => change(i, { notes: e.target.value })} className={AREA} /></Field>
        </Box>
      ))}
      <Button variant="outline" className={cn(SMALL, 'w-fit')} disabled={people.length >= 12} onClick={() => set((ps) => [...ps, { name: '', relation: '', notes: '', back: '' }])} data-testid="creator-person-add"><Plus className="size-4" aria-hidden="true" />{t('characters.create.personAdd')}</Button>
    </>
  )
}

function LoreEntryRow({ e, onChange, onRemove }: { e: CrLoreEntry; onChange: (patch: Partial<CrLoreEntry>) => void; onRemove: () => void }) {
  const t = useT()
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3.5" data-testid="creator-lore-entry">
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

function LoreBody({ w }: { w: WrittenCard }) {
  const t = useT()
  const { busy, edit } = useCreator()
  const { card, book } = w
  const setEntries = (fn: (es: CrLoreEntry[]) => CrLoreEntry[]) => edit((d) => {
    const b = d.written?.book
    if (!b) return d
    const entries = fn(b.entries)
    return editWritten(d, { book: entries.length ? { ...b, entries } : null })
  })
  return (
    <>
      <p className="text-base text-muted-foreground">{card.lore.needed && card.lore.reason ? t('characters.create.loreNeeded', { reason: card.lore.reason }) : t('characters.create.loreNotNeeded')}</p>
      {book && (
        <div className="flex items-end gap-2">
          <Field className="flex-1" label={t('characters.create.loreName')}><Input value={book.name} maxLength={120} placeholder={card.name} onChange={(e) => { const name = e.target.value; edit((d) => (d.written?.book ? editWritten(d, { book: { ...d.written.book, name } }) : d)) }} className={INPUT} /></Field>
          <Button variant="ghost" className="h-10 max-md:h-11" disabled={busy !== null} onClick={() => edit((d) => editWritten(d, { book: null }))}>{t('characters.create.loreDrop')}</Button>
        </div>
      )}
      {book && <ul className="flex flex-col gap-2.5">{book.entries.map((e, i) => (
        <LoreEntryRow key={`${i}|${e.title}`} e={e} onChange={(patch) => setEntries((es) => es.map((x, j) => (j === i ? { ...x, ...patch } : x)))} onRemove={() => setEntries((es) => es.filter((_, j) => j !== i))} />
      ))}</ul>}
    </>
  )
}

function PortraitBody({ draft, w, onClose }: { draft: CreatorDraft; w: WrittenCard; onClose: () => void }) {
  const t = useT()
  const { edit } = useCreator()
  const draws = useApp((s) => !!s.settings.imageGen?.enabled)
  const [drawing, setDrawing] = useState(false)
  const use = (url: string) => { void imageAsDataUrl(url, 512).then((portrait) => edit((d) => ({ ...d, portrait })), () => {}) }
  return (
    <>
      <p className="text-base text-muted-foreground">{t(draws ? 'characters.create.portraitHint' : 'characters.create.portraitNoDraw')}</p>
      <PictureBox draft={draft} className="w-full max-w-72">
        {draws
          ? <Button variant="outline" className={SMALL} onClick={() => setDrawing(true)} data-testid="creator-portrait-draw"><MagicWand className="size-4" aria-hidden="true" />{t('characters.create.portraitDraw')}</Button>
          : <Button variant="outline" className={SMALL} onClick={() => { onClose(); openExtensionsAt('image-gen', useApp.getState().setView) }}>{t('characters.create.portraitSetUp')}</Button>}
        {draft.portrait && <Button variant="ghost" className={SMALL} onClick={() => edit((d) => ({ ...d, portrait: '' }))}><Trash className="size-4" aria-hidden="true" />{t('characters.create.portraitRemove')}</Button>}
      </PictureBox>
      {draws && <CardPortraitDialog open={drawing} onOpenChange={setDrawing} characterId={draft.ids.char} name={w.card.name} card={layerCard(w.card)} onGenerated={() => {}} onUse={use} />}
    </>
  )
}

/** "What should be different?" and one call for this part alone. The version before it stays one press away. */
function RedoBox({ w, id }: { w: WrittenCard; id: WrittenPart }) {
  const t = useT()
  const { busy, edit, redo } = useCreator()
  const [wish, setWish] = useState('')
  const kept = w.kept.includes(id)
  const there = hasPart(w, id)
  const go = () => { void redo(id, wish).then((ok) => { if (ok) setWish('') }) }
  return (
    <Box className="mt-auto flex flex-col gap-2" data-testid="creator-redo">
      <h3 className="text-sm font-semibold">{t(there ? 'characters.create.redoTitle' : 'characters.create.writeTitle')}</h3>
      <div className="flex gap-2 max-md:flex-col">
        <Input value={wish} maxLength={300} disabled={kept} onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && busy === null && !kept) { e.preventDefault(); go() } }} placeholder={t(there ? 'characters.create.redoPlaceholder' : 'characters.create.writePlaceholder')} aria-label={t(there ? 'characters.create.redoPlaceholder' : 'characters.create.writePlaceholder')} className="h-10 flex-1 text-base max-md:h-11 max-md:flex-none md:text-sm" data-testid="creator-redo-wish" />
        <Button variant={there ? 'outline' : 'tonal'} className="h-10 max-md:h-11" disabled={busy !== null || kept} onClick={go} data-testid="creator-redo-go">
          {busy === id ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : there ? <ArrowClockwise className="size-4" aria-hidden="true" /> : <MagicWand className="size-4" aria-hidden="true" />}{t(there ? 'characters.create.redo' : 'characters.create.writeOne')}
        </Button>
      </div>
      {there && <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-xs text-muted-foreground">{t(kept ? 'characters.create.keptNote' : 'characters.create.locksNote')}</p>
        {w.prior[id] && !kept && <Button variant="ghost" className="ml-auto h-8 text-xs max-md:h-11" disabled={busy !== null} onClick={() => edit((d) => swapPart(d, id))} data-testid="creator-part-before"><ArrowsLeftRight className="size-3.5" aria-hidden="true" />{t('characters.create.partBefore')}</Button>}
      </div>}
    </Box>
  )
}

/** The part being edited: its name, "Keep as is", its fields and the way to write it again. */
export function PartBody({ id, draft, w, phone, onClose }: { id: PartId; draft: CreatorDraft; w: WrittenCard; /** the window's head names the part */ phone: boolean; onClose: () => void }) {
  const t = useT()
  const { busy, edit } = useCreator()
  const { card } = w
  const kept = id !== 'portrait' && w.kept.includes(id)
  const body = () => {
    switch (id) {
      case 'who': return (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label={t('characters.create.name')}><Input value={card.name} maxLength={80} onChange={(e) => { const v = e.target.value; edit((d) => renameCard(d, v)) }} className={INPUT} data-testid="creator-name" /></Field>
            <Field label={t('characters.create.tags')} hint={t('characters.create.tagsHint')}><CommaInput value={card.tags} onChange={(tags) => edit((d) => editCard(d, { tags }))} className={INPUT} /></Field>
          </div>
          {/* the stored profile itself, not profileOf: that one fills an emptied first name in again */}
          <ProfileForm p={card.profile as Profile} save={(p: Profile) => edit((d) => editCard(d, { profile: p as Record<string, unknown> }))} mode="character" fold skip={['relationships']} />
        </>
      )
      case 'summary': return (
        <Field label={t('characters.create.summaryLabel')} hint={card.summary?.trim() ? t('characters.create.tokens', { n: formatTokens(estimateTokens(card.summary)) }) : undefined}>
          <Textarea value={card.summary ?? ''} rows={12} onChange={(e) => { const v = e.target.value; edit((d) => editCard(d, { summary: v })) }} placeholder={t('characters.create.summaryNone')} className={cn(AREA, 'min-h-40')} data-testid="creator-summary" />
          <span className="text-xs text-muted-foreground">{t('characters.create.summaryHint')}</span>
        </Field>
      )
      case 'bond': return <BondBody w={w} />
      case 'people': return <PeopleBody w={w} />
      case 'first': return (
        <>
          <Field label={t('characters.create.scenarioTitle')} hint={t('characters.create.scenarioHint')}><Textarea value={card.scenario} rows={4} onChange={(e) => { const v = e.target.value; edit((d) => editCard(d, { scenario: v })) }} className={AREA} data-testid="creator-scenario" /></Field>
          <Field label={t('characters.create.firstMessage')} hint={t('characters.create.firstHint')}><Textarea value={card.first_mes} rows={14} onChange={(e) => { const v = e.target.value; edit((d) => editCard(d, { first_mes: v })) }} className={AREA} data-testid="creator-first" /></Field>
        </>
      )
      case 'dialogue': return (
        <>
          <Field label={t('characters.create.dialogueLabel')} hint={t('characters.create.dialogueHint')}><Textarea value={w.dialogue} rows={16} disabled={busy === 'dialogue'} placeholder={t('characters.create.dialogueNone')} onChange={(e) => { const v = e.target.value; edit((d) => editWritten(d, { dialogue: v })) }} className={cn(AREA, 'min-h-40')} data-testid="creator-dialogue" /></Field>
          {dialogueBehind(w) && busy !== 'dialogue' && <p className="flex items-center gap-2 text-xs"><Warning className={cn('size-4 shrink-0', TONES.amber.ink)} aria-hidden="true" />{t('characters.create.dialogueBehind')}</p>}
        </>
      )
      case 'lore': return <LoreBody w={w} />
      case 'portrait': return <PortraitBody draft={draft} w={w} onClose={onClose} />
      case 'opening': return <Field label={t('characters.create.openingLabel')} hint={t('characters.create.openingHint')}><Textarea value={w.opening} rows={14} disabled={busy === 'opening'} placeholder={t('characters.create.openingNone')} onChange={(e) => { const v = e.target.value; edit((d) => editWritten(d, { opening: v })) }} className={cn(AREA, 'min-h-40')} data-testid="creator-opening" /></Field>
    }
  }
  const title = partTitle(t, id, w)
  return (
    <section aria-label={title} className="flex min-h-full min-w-0 flex-col gap-4.5 p-4.5 md:px-5">
      {(!phone || id !== 'portrait') && (
        <div className="flex min-h-9 items-center gap-2.5">
          {!phone && <h2 className="min-w-0 flex-1 font-heading text-2xl leading-tight">{title}</h2>}
          {id !== 'portrait' && hasPart(w, id) && (
            <Button variant="outline" aria-pressed={kept} className={cn(SMALL, phone && 'ml-auto', kept && cn('border-cta bg-cta/15 dark:border-cta dark:bg-cta/15', CTA_INK))} onClick={() => edit((d) => toggleKept(d, id))} data-testid="creator-keep"><LockSimple weight={kept ? 'fill' : 'regular'} className="size-4" aria-hidden="true" />{t(kept ? 'characters.create.keptOn' : 'characters.create.keep')}</Button>
          )}
        </div>
      )}
      {body()}
      {id !== 'portrait' && <RedoBox key={id} w={w} id={id} />}
    </section>
  )
}
