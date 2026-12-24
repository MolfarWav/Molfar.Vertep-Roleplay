import { createContext, useContext, useEffect, useId, useState } from 'react'
import type { MsgKey } from '@/lib/i18n'
import { toast } from 'sonner'
import { CircleNotch, MagicWand, Warning } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Segmented } from '@/components/ui/setting-row'
import { useT } from '@/hooks/use-t'
import { j } from '@/lib/engine'
import type { CardTasksState } from '@/components/character/use-card-tasks'
import type { Member } from '@/components/character/structure-draft'
import {
  LISTS,
  acceptSummary,
  castOf,
  originalVersion,
  personName,
  sectionOn,
  setSummaryCover,
  summaryContext,
  summaryFits,
  summaryOn,
  summarySource,
  summaryStale,
  summaryStamp,
  summaryTakes,
  summaryText,
  summaryWants,
  withSummary,
  type Profile,
  type SummaryCover,
  type SummaryDraft,
  type SummaryKind,
} from '@/lib/profile'
import { estimateTokens, formatTokens } from '@/lib/tokens'
import { cn } from '@/lib/utils'
import type { Character } from '@/lib/types'
import { useApp } from '@/lib/store'
import { type GrowthView, growthActs, growthReach, loadGrowth } from '@/components/character/memory-api'

/** What the Summary block needs from the card's editor; without it (a persona, the Creator) the block is not shown. */
export interface SummaryControl {
  /** the proposal waiting for this character, or null */
  draft: SummaryDraft | null
  busy: boolean
  /** another model call of the tab is running */
  blocked: boolean
  /** the card's task model, short name ('' = none set) */
  model: string
  /** when the author's text was put aside, or null when the card's Versions hold none */
  originalAt: number | null
  /** Free write is on: the profile writes nothing, neither the lists nor the Summary */
  free: boolean
  /** another character of the card without a name yet: the model could not find it in the text */
  nameless: boolean
  /** what "How they changed" does to this text: the stories that say some of it anew, and the changes whose sentence the text on screen lost */
  stories: { changed: number; lost: number }
  /** opens the card's Memory tab, where that is seen and edited */
  openMemory?: () => void
  run: () => void
  accept: (text: string) => void
  drop: () => void
}
/** The two of them: `summary` under the Personality lists, `intimacy` under Closeness and Sexuality. */
export type SummaryControls = Partial<Record<SummaryKind, SummaryControl>>
export const SummaryContext = createContext<SummaryControls | null>(null)

/** The words that differ between the two: `ps.*` speak of the lists, `pi.*` of Closeness and Sexuality. */
const INTIMACY_WORDS = {
  title: 'pi.title', hint: 'pi.hint', lists: 'pi.lists', text: 'pi.text', stale: 'pi.stale', free: 'pi.free', nothing: 'pi.nothing', notes: 'pi.notes',
  coverHint: 'pi.coverHint', fromBoth: 'pi.fromBoth', fromLists: 'pi.fromLists', proposal: 'pi.proposal', proposalNote: 'pi.proposalNote', size: 'pi.size',
} as const satisfies Record<string, MsgKey>
type Word = keyof typeof INTIMACY_WORDS
const word = (kind: SummaryKind, w: Word): MsgKey => (kind === 'intimacy' ? INTIMACY_WORDS[w] : `ps.${w}`)

/** The stories of the card that say a sentence of `text` anew, and the blocks whose sentence is in none of `all` (the card's Summaries on screen). */
export function summaryStories(v: Pick<GrowthView, 'growth' | 'placed' | 'cites'> | null, chats: string[], text: string, all: string[]): { changed: number; lost: number } {
  if (!v || !v.growth.inject.enabled) return { changed: 0, lost: 0 }
  const placed = v.growth.entries.filter((e) => v.placed?.includes(e.id))
  const quote = (id: string) => v.cites?.[id]?.quote ?? ''
  const here = placed.filter((e) => text.includes(quote(e.id)))
  return {
    changed: chats.filter((id) => here.some((e) => growthActs(growthReach(e, id)))).length,
    lost: placed.filter((e) => !all.some((x) => x.includes(quote(e.id)))).length,
  }
}

/** What the stories did to the saved card; only read here, the Memory tab changes it. */
export function useCardGrowth(cardId: string, live: boolean): GrowthView | null {
  const [growth, setGrowth] = useState<GrowthView | null>(null)
  useEffect(() => {
    let alive = true
    setGrowth(null)
    if (!live) return
    loadGrowth(cardId).then((v) => { if (alive) setGrowth(v) }).catch(() => { /* no plugin: no line */ })
    return () => { alive = false }
  }, [cardId, live])
  return growth
}

/** One Summary's model call and its filed proposal, for the character the form shows (0 = the card's own, n = the cast's n-th). */
export function useProfileSummary({ kind = 'summary', c, p, shown, at, member, tasks, up, blocked, model, onOpenMemory, growth, writing, setWriting }: {
  kind?: SummaryKind
  c: Character
  p: Profile | null
  shown: Profile | null
  at: number
  member?: Member
  tasks: Pick<CardTasksState, 'requestFor'>
  up: (patch: Partial<Character>) => void
  blocked: boolean
  model: string
  onOpenMemory?: () => void
  growth: GrowthView | null
  /** Which text is being written (character and kind): held by the tab, one call at a time for both Summaries, and a switch to another character must not show its spinner there. */
  writing: string | null
  setWriting: (key: string | null) => void
}): SummaryControl | undefined {
  const t = useT()
  const [draft, setDraft] = useState<SummaryDraft | null>(null)
  const key = `${c.id}|${at}|${kind}`
  const query = `/profile/summary-draft?characterId=${encodeURIComponent(c.id)}${at > 0 ? `&member=${at}` : ''}${kind === 'intimacy' ? '&part=intimacy' : ''}`
  const live = !!p

  // `writing` is read too: a proposal filed while another character was on screen is picked up on the way back
  useEffect(() => {
    let alive = true
    setDraft(null)
    if (!live) return
    j<{ draft: SummaryDraft | null }>(query).then((r) => { if (alive) setDraft(r.draft) }).catch(() => { /* no plugin: no draft */ })
    return () => { alive = false }
  }, [query, live, writing])

  const chats = useApp((s) => s.chats)
  const characters = useApp((s) => s.characters)

  if (!p || !shown) return undefined
  const groups = new Set(characters.filter((x) => x.isGroup && x.members?.includes(c.id)).map((x) => x.id))
  const ofCard = chats.filter((x) => (x.characterId === c.id || groups.has(x.characterId)) && !x.temporary).map((x) => x.id)
  const told = summaryStories(growth, ofCard, summaryText(shown, kind), [p, ...castOf(p)].flatMap((m) => [summaryText(m), summaryText(m, 'intimacy')]))
  // a lost sentence could have stood in either text: it is said once, under the first one the character has
  const stories = kind === 'intimacy' && summaryText(shown) ? { ...told, lost: 0 } : told
  const original = originalVersion(c.versions)
  const run = async () => {
    const covers = summaryTakes(shown, kind)
    const fields = summarySource(shown, covers, kind)
    const own = original ? { description: original.snapshot.description ?? '', personality: original.snapshot.personality ?? '' } : undefined
    // the notes belong to the whole card, so another character of it reads them too
    const rest = summaryContext(shown, covers, p.notes, kind)
    setWriting(key)
    try {
      const r = await j<{ ok?: boolean; draft?: SummaryDraft; error?: string }>('/profile/summary', {
        method: 'POST',
        body: JSON.stringify({
          characterId: c.id,
          ...(kind === 'intimacy' ? { part: kind } : {}),
          name: personName(shown) || c.name,
          fields,
          covers,
          from: summaryStamp(shown, covers, kind),
          ...(own ? { original: own } : {}),
          rest,
          ...(member ? { member } : {}),
          ...tasks.requestFor('summary', `${own?.description ?? ''}\n${own?.personality ?? ''}\n${fields}\n${rest}`),
        }),
      })
      if (!r.ok || !r.draft) toast.error(t('ps.fail', { error: r.error ?? '—' }))
    } catch (e) {
      toast.error(t('ps.fail', { error: String((e as Error).message ?? e) }))
    } finally {
      setWriting(null)
    }
  }
  const drop = () => { setDraft(null); void j(query, { method: 'DELETE' }).catch(() => { /* stays filed: offered again */ }) }
  // a proposal for somebody who stood in this place before is not this character's
  const mine = draft && (!draft.name || draft.name === personName(shown)) ? draft : null
  return {
    draft: mine,
    busy: writing === key,
    blocked: blocked || (writing !== null && writing !== key),
    model,
    originalAt: original?.savedAt ?? null,
    free: !!p.free,
    nameless: at > 0 && !member,
    stories,
    openMemory: onOpenMemory,
    run: () => { void run() },
    accept: (text) => {
      if (!mine) return
      const patch = acceptSummary(c, { ...mine, part: kind, text })
      if (!patch) return
      up(patch)
      drop()
      toast.success(t(p.free ? 'ps.usedFree' : 'ps.used'))
    },
    drop,
  }
}

const size = (text: string) => formatTokens(estimateTokens(text))
/** What the lists alone write (or the two sections, as chats would get them), for the token count beside them. */
const listsText = (p: Profile, kind: SummaryKind) => summarySource(p, kind === 'summary' ? { cognition: false, behaviors: false } : { closeness: true, sexuality: true }, kind)
const listsFilled = (p: Profile) => LISTS.some(([k]) => (p.lists?.[k] ?? []).some((x) => x.trim()))

/** The proposal: the text, editable, with what choosing it does. */
function Proposal({ p, s, draft, kind }: { p: Profile; s: SummaryControl; draft: SummaryDraft; kind: SummaryKind }) {
  const t = useT()
  const [text, setText] = useState(draft.text)
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 p-3" data-testid="summary-draft">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h4 className="text-sm font-semibold">{t(word(kind, 'proposal'))}</h4>
        <span className="text-xs tabular-nums text-muted-foreground">{t(word(kind, 'size'), { a: size(listsText(p, kind)), b: size(text) })}</span>
      </div>
      <p className="text-xs text-muted-foreground">{t(word(kind, 'proposalNote'))}</p>
      {draft.cut && <p className="text-xs text-amber-700 dark:text-amber-300">{t('ps.cut')}</p>}
      {!!draft.grew && <p className="text-xs text-amber-700 dark:text-amber-300">{t('ps.grew', { n: draft.grew })}</p>}
      {draft.read && <p className="text-xs text-muted-foreground">{t('ps.read', { used: draft.read.used.toLocaleString(), total: draft.read.total.toLocaleString() })}</p>}
      <Textarea aria-label={t(word(kind, 'proposal'))} rows={12} value={text} onChange={(e) => setText(e.target.value)} className="max-h-[60vh] text-sm" />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" className="max-md:h-11" disabled={!text.trim()} onClick={() => s.accept(text)}>{t('ps.use')}</Button>
        <Button size="sm" variant="outline" className="max-md:h-11" onClick={s.drop}>{t('ps.discard')}</Button>
      </div>
    </div>
  )
}

/**
 * A Summary (Molfar.Vertep#678): free prose, and the choice of what chats get, the fields above or this text. One or the
 * other, never both (`compileProfile`). `summary` is at the bottom of Personality and stands in for its lists;
 * `intimacy` is at the bottom of Intimacy and stands in for Closeness and Sexuality.
 */
export function SummaryBlock({ p, save, id, kind = 'summary' }: { p: Profile; save: (next: Profile) => void; id: string; kind?: SummaryKind }) {
  const t = useT()
  const s = useContext(SummaryContext)?.[kind]
  const uid = useId()
  if (!s) return null
  const intimacy = kind === 'intimacy'
  const text = summaryText(p, kind)
  const on = summaryOn(p, kind)
  const want = summaryWants(p, kind)
  const from = summarySource(p, undefined, kind)
  // the closeness text is written from its fields only: the author's text alone is about the whole character
  const why = s.nameless ? t('ps.noName') : !from && (intimacy || s.originalAt === null) ? t(word(kind, 'nothing')) : ''
  // picked for chats, but it holds a section that is switched off since: the fields go instead
  const heldBack = intimacy && !!text && p.intimacy?.on === true && !on
  const cover = (which: SummaryCover, label: string) => {
    const off = intimacy && !sectionOn(p, which as 'closeness' | 'sexuality')
    return (
      <label className={cn('flex min-h-10 items-center gap-2 text-sm md:min-h-0', off && 'text-muted-foreground')}>
        <Switch checked={want[which] === true && !off} disabled={off} onCheckedChange={(v) => save(setSummaryCover(p, which, v))} aria-label={label} />
        {label}
      </label>
    )
  }
  return (
    <section id={id} aria-label={t(word(kind, 'title'))} className={cn('flex min-w-0 scroll-mt-14 flex-col gap-3 rounded-lg border p-3', intimacy ? 'border-fuchsia-500/40 bg-fuchsia-500/5' : 'border-violet-500/40 bg-violet-500/5')} data-testid={intimacy ? 'intimacy-summary' : 'profile-summary'}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 className="text-sm font-semibold">{t(word(kind, 'title'))}</h3>
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-md:w-full">
          <span className="text-xs text-muted-foreground">{t('ps.sent')}</span>
          <Segmented
            label={t('ps.sent')}
            value={on ? 'summary' : 'lists'}
            disabled={s.free}
            className="max-md:w-full max-md:[&>button]:flex-1"
            options={[
              { id: 'lists', label: t(word(kind, 'lists'), { n: size(listsText(p, kind)) }) },
              { id: 'summary', label: text ? t(word(kind, 'text'), { n: size(text) }) : t('ps.title'), disabled: !text || heldBack || (intimacy && !from) },
            ]}
            onChange={(v) => save(withSummary(p, { on: v === 'summary' }, kind))}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t(word(kind, 'hint'))}</p>
      {s.free && <p className="text-xs text-muted-foreground">{t(word(kind, 'free'))}</p>}
      {(heldBack || summaryStale(p, kind)) && !s.draft && (
        <div className="flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3" data-testid="summary-stale">
          <p className="flex items-start gap-2 text-sm">
            <Warning className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden="true" />
            {t(heldBack ? 'pi.heldBack' : word(kind, 'stale'))}
          </p>
          <Button size="sm" variant="outline" className="w-fit max-md:h-11" disabled={intimacy && !from} onClick={() => save(summaryFits(p, kind))}>{t('ps.fits')}</Button>
        </div>
      )}
      {s.draft ? <Proposal key={s.draft.at} p={p} s={s} draft={s.draft} kind={kind} /> : (
        <Textarea
          aria-label={t(word(kind, 'title'))}
          rows={text ? 10 : 3}
          value={p[kind]?.text ?? ''}
          placeholder={t('ps.empty')}
          disabled={intimacy && !text && !from}
          onChange={(e) => save(withSummary(p, { text: e.target.value }, kind))}
          className="max-h-[60vh] text-sm"
        />
      )}
      <StoriesLine s={s} />
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          {intimacy ? cover('closeness', t('pi.coverCloseness')) : cover('cognition', t('ps.coverCognition'))}
          {intimacy ? cover('sexuality', t('pi.coverSexuality')) : cover('behaviors', t('ps.coverBehaviors'))}
        </div>
        <p className="text-xs text-muted-foreground">{t(word(kind, 'coverHint'))}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button size="sm" variant={text || s.draft ? 'outline' : 'default'} className="max-md:h-11" disabled={s.busy || s.blocked || !!why} onClick={s.run} aria-describedby={`${uid}-from`}>
            {s.busy ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <MagicWand className="size-4" aria-hidden="true" />}
            {s.busy ? t('ps.writing') : text || s.draft ? t('ps.rewrite') : t('ps.write')}
          </Button>
          {s.model && <span className="min-w-0 truncate text-xs text-muted-foreground">{t('ps.with', { model: s.model })}</span>}
        </div>
        <p id={`${uid}-from`} className="text-xs text-muted-foreground">
          {why || (s.originalAt !== null ? t(word(kind, 'fromBoth'), { date: new Date(s.originalAt).toLocaleDateString() }) : t(word(kind, 'fromLists')))}
          {!why && !intimacy && !listsFilled(p) ? ` ${t('ps.noLists')}` : ''}
        </p>
      </div>
    </section>
  )
}

/** What the stories did to this text ("How they changed"): how many say some of it anew, or that a rewrite took their sentences away. */
function StoriesLine({ s }: { s: SummaryControl }) {
  const t = useT()
  const { changed, lost } = s.stories
  if (!changed && !lost) return null
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground" data-testid="summary-stories">
      {lost > 0 ? t('ps.stories.lost', { n: lost }) : t('ps.stories', { n: changed })}
      {s.openMemory && <Button variant="link" size="sm" className="h-auto p-0 text-xs max-md:min-h-10" onClick={s.openMemory}>{t('ps.stories.open')}</Button>}
    </p>
  )
}

/** One line above the lists while chats get the Summary, so nobody edits a list and waits for it in a chat. */
export function ListsAreNotes({ p, target }: { p: Profile; target: string }) {
  const t = useT()
  if (!useContext(SummaryContext)?.summary || !summaryOn(p)) return null
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground" data-testid="lists-are-notes">
      {t('ps.notes')}
      <Button variant="link" size="sm" className="h-auto p-0 text-xs max-md:min-h-10" onClick={() => document.getElementById(target)?.scrollIntoView({ behavior: 'auto', block: 'start' })}>{t('ps.goto')}</Button>
    </p>
  )
}
