import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ArrowCounterClockwise, ArrowsClockwise, BookOpenText, Check, CircleNotch, DotsThree, GitBranch, PencilSimple, Trash, TrendUp, Warning, X } from '@phosphor-icons/react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Empty, EmptyDescription, EmptyHeader } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useConfirm } from '@/components/ui/confirm'
import { useT } from '@/hooks/use-t'
import { ChatPicker, type PickerChat } from '@/components/canvas/chat-picker'
import { type MsgKey, resolveLanguage } from '@/lib/i18n'
import { useApp } from '@/lib/store'
import type { Character } from '@/lib/types'
import {
  type GrowthEntry,
  type GrowthFields,
  type GrowthKind,
  type GrowthPatch,
  type GrowthSection,
  type GrowthView,
  GROWTH_BASIS_MAX,
  GROWTH_TOWARD_MAX,
  GROWTH_MAX_TOKENS,
  GROWTH_MIN_TOKENS,
  GROWTH_TEXT_MAX,
  GROWTH_TITLE_MAX,
  growthActs,
  growthReach,
  loadGrowth,
  locateAllGrowth,
  locateGrowth,
  putGrowth,
  updateGrowthFromStory,
} from './memory-api'
import { growthTwins } from '@/lib/growth-twins'
import { AddButton, Block } from './memory-block'
import { type FindInCard, GrowthCiteBox } from './memory-growth-cite'
import { ReplacePick } from './memory-growth-replace'
import { LostSentences, PlaceBadge, StorySummary, growthRowId, lostGrowth } from './memory-growth-summary'
import { type CardChat, WhereChip, WhereDialog } from './memory-growth-where'
import { TokenField } from './memory-token-field'

type T = ReturnType<typeof useT>
/** Runs one change on the server; true when it went through (a failure is already a toast). */
type Act = (patch: GrowthPatch) => Promise<boolean>

export const SECTION_ORDER: GrowthSection[] = ['background', 'relationships', 'personality', 'cognition', 'behaviors', 'goals', 'trauma', 'closeness', 'sexuality', 'other']
const KINDS: GrowthKind[] = ['changed', 'except', 'added']

/** A block longer than this is folded behind "Show more" (about six lines at the width the tab has). */
export const FOLD_CHARS = 420
export const FOLD_LINES = 6
export const isLong = (text: string) => text.length > FOLD_CHARS || text.split(/\r?\n/).length > FOLD_LINES

/** The list split the way the block shows it: proposals first, then the accepted ones. */
export function splitGrowth(entries: GrowthEntry[]) {
  return { proposed: entries.filter((e) => e.state === 'proposed'), accepted: entries.filter((e) => e.state !== 'proposed') }
}

/** The accepted blocks under their section, in the portrait's order (the server's list when it sends one); a section nobody knows goes to "other"; empty sections are left out. */
export function groupBySection(accepted: GrowthEntry[], order: readonly string[] = SECTION_ORDER) {
  const known = new Set(order)
  return order
    .map((section) => ({ section, entries: accepted.filter((e) => (known.has(e.section) ? e.section : 'other') === section) }))
    .filter((g) => g.entries.length > 0)
}

/** The accepted block a proposal takes the place of: it revises it, or says it anew in its own story (`over`). Null for a new block, or when the block is gone. */
export function revisedBlock(e: GrowthEntry, entries: GrowthEntry[]): GrowthEntry | null {
  const id = e.revises ?? e.over
  if (e.state !== 'proposed' || !id) return null
  return entries.find((x) => x.id === id && x.state === 'accepted') ?? null
}

/** A short name of a block for a label read aloud: its title, else the start of its text. */
export const growthLabel = (e: GrowthEntry, max = 50) => {
  const base = (e.title || e.text).trim()
  return base.length > max ? `${base.slice(0, max - 1).trimEnd()}…` : base
}

/** The body of an edit call: the title only belongs to an "added" block, an empty title or basis is sent as such (the server removes it). */
export const editPatch = (id: string, v: GrowthFields): GrowthPatch => ({
  op: 'edit',
  id,
  section: v.section,
  kind: v.kind,
  title: v.kind === 'added' ? (v.title ?? '').trim() : '',
  text: v.text.trim(),
  basis: (v.basis ?? '').trim(),
  ...(v.of !== undefined ? { of: v.of } : {}),
  ...(v.kind === 'except' ? { toward: (v.toward ?? '').trim() } : {}),
})

/** The body of an add call: only what is filled in is sent; `forChat` writes it for that chat's story only (#542). */
export const addPatch = (v: GrowthFields, forChat?: string): GrowthPatch => {
  const title = v.kind === 'added' ? (v.title ?? '').trim() : ''
  const basis = (v.basis ?? '').trim()
  return { op: 'add', section: v.section, kind: v.kind, text: v.text.trim(), ...(title ? { title } : {}), ...(basis ? { basis } : {}), ...(v.of ? { of: v.of } : {}), ...(v.kind === 'except' ? { toward: (v.toward ?? '').trim() } : {}), ...(forChat ? { scope: 'story' as const, chatId: forChat } : {}) }
}

/** The form's value for "the card as a whole" (a Select cannot hold an empty one). */
const CARD_ITSELF = '_card'

const sectionLabel = (t: T, s: string) => t(`mem.grow.sec.${SECTION_ORDER.includes(s as GrowthSection) ? s : 'other'}` as MsgKey)

/** The hand button "Update from the story": the chat it reads (null = the card has none), whether a read is running, and the click. */
export interface StoryRead { title: string | null; reading: boolean; onRead: () => void; /** the chat was picked above, not the newest one */ chosen?: boolean }

/** The chat the block is narrowed to (#540): null = every chat. `chats` are the picker's rows; `onPick` chooses one, `onAll` goes back. */
export interface ChatView {
  chatId: string | null; title: string; chats: PickerChat[]; onPick: (id: string) => void; onAll: () => void
  /** the list shows only the chats that have blocks (remembered for every card) */
  onlyWith?: boolean; onOnlyWith?: (on: boolean) => void
}

/** The newest message's text, for a chat whose list preview is empty (an opened chat holds its messages instead). */
const lastLine = (msgs: { swipes: { content: string }[]; activeSwipe: number }[]) => {
  const m = msgs[msgs.length - 1]
  return m ? (m.swipes[m.activeSwipe]?.content ?? '').slice(0, 160) : ''
}

/** The chat the Memory tab last showed for a card, per viewer (a small choice, not a setting). */
const CHAT_KEY = (cardId: string) => `rp-mem-grow-chat:${cardId}`
const readChatChoice = (cardId: string): string | null => {
  try { return localStorage.getItem(CHAT_KEY(cardId)) } catch { return null }
}
const ONLY_KEY = 'rp-mem-grow-chat-only'
const readOnlyWith = () => { try { return localStorage.getItem(ONLY_KEY) === '1' } catch { return false } }
const keepOnlyWith = (on: boolean) => { try { if (on) localStorage.setItem(ONLY_KEY, '1'); else localStorage.removeItem(ONLY_KEY) } catch { /* private mode */ } }
const keepChatChoice = (cardId: string, chatId: string | null) => {
  try { if (chatId) localStorage.setItem(CHAT_KEY(cardId), chatId); else localStorage.removeItem(CHAT_KEY(cardId)) } catch { /* private mode */ }
}

/** The button and the line under it that says which chat it reads (or why it cannot). */
function ReadStory({ story, name, t }: { story: StoryRead; name: string; t: T }) {
  return (
    <div className="flex flex-col gap-1" data-testid="mem-grow-update">
      <Button variant="outline" size="sm" className="w-fit max-md:h-10" onClick={story.onRead} disabled={story.title === null || story.reading} data-testid="mem-grow-update-btn">
        {story.reading ? <CircleNotch className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <BookOpenText aria-hidden="true" />}
        {story.reading ? t('mem.grow.update.busy') : t('mem.grow.update')}
      </Button>
      <p className="text-caption text-muted-foreground">{story.title === null ? t('mem.grow.update.noChat', { name }) : t(story.chosen ? 'mem.grow.update.hint.chosen' : 'mem.grow.update.hint', { title: story.title })}</p>
    </div>
  )
}

/** The card's "How they changed" portrait: what an agent proposed and what the user accepted or wrote. Loads and saves on its own
 *  (the agents plugin keeps the file), and every change acts at once, like the rest of the Memory tab. */
export function GrowthBlock({ card }: { card: Character }) {
  const t = useT()
  const [data, setData] = useState<GrowthView | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(0)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  // the chats of this card: its own and those of a group it is in (#450); temporary chats are left out
  const chats = useApp((st) => st.chats)
  const characters = useApp((st) => st.characters)
  const groups = new Map(characters.filter((c) => c.isGroup && c.members?.includes(card.id)).map((c) => [c.id, c.name]))
  const ofCard = chats.filter((c) => (c.characterId === card.id || groups.has(c.characterId)) && !c.temporary).sort((x, y) => y.updatedAt - x.updatedAt)
  // the chat the block is narrowed to (#540), remembered per card; a chat that is gone means every chat
  const [picked, setPicked] = useState<string | null>(() => readChatChoice(card.id))
  useEffect(() => { setPicked(readChatChoice(card.id)) }, [card.id])
  const chosen = picked && ofCard.length > 1 ? (ofCard.find((c) => c.id === picked) ?? null) : null
  const chatId = chosen?.id ?? null
  // a card with one chat has nothing to pick, and its numbers and its Summary are that chat's
  const askFor = chatId ?? (ofCard.length === 1 ? ofCard[0]!.id : undefined)
  const pick = (id: string | null) => { setPicked(id); keepChatChoice(card.id, id) }
  const [onlyWith, setOnlyWith] = useState(readOnlyWith)

  const load = useCallback(() => {
    setLoadError(null)
    loadGrowth(card.id, askFor)
      .then((v) => { if (alive.current) setData(v) })
      .catch((e) => { if (alive.current) setLoadError(e instanceof Error && e.message ? e.message : String(e)) })
  }, [card.id, askFor])
  // a new card starts from the loading state; another chat of the same card keeps the list until its answer comes
  useEffect(() => { setData(null) }, [card.id])
  useEffect(() => { load() }, [load])

  const act: Act = async (patch) => {
    setBusy((n) => n + 1)
    try {
      const v = await putGrowth(card.id, patch, askFor)
      if (alive.current) setData(v)
      return true
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : String(e))
      return false
    } finally {
      if (alive.current) setBusy((n) => n - 1)
    }
  }

  const findInCard: FindInCard = async (id) => {
    try {
      const v = await locateGrowth(card.id, id, askFor)
      if (alive.current) setData(v)
      if (v.found) toast.success(t('mem.grow.cite.found'))
      return v.found
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : String(e))
      return null
    }
  }

  const [finding, setFinding] = useState(false)
  const findAll = async () => {
    if (finding) return
    setFinding(true)
    try {
      const v = await locateAllGrowth(card.id, askFor)
      if (alive.current) setData(v)
      if (v.found) toast.success(t('mem.grow.lost.done', { n: v.found, all: v.asked }))
      else toast(t('mem.grow.lost.none'))
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : String(e))
    } finally {
      if (alive.current) setFinding(false)
    }
  }

  // the hand button reads the chosen chat, else the newest chat this card is in: alone, or in a group (the blocks are about this card only)
  const storyChat = chosen ?? ofCard[0] ?? null
  const [reading, setReading] = useState(false)
  const readStory = async () => {
    if (!storyChat || reading) return
    setReading(true)
    try {
      const v = await updateGrowthFromStory(card.id, storyChat.id)
      // the answer is about the whole card: read it again for the chosen chat, so the numbers are that chat's
      if (alive.current) { setData(v); if (askFor) load() }
      if (v.added > 0) toast.success(t('mem.grow.update.done', { n: v.added }))
      else if (!v.refused?.length) toast(t('mem.grow.update.none'))
      // what was left out and why (a repeat, a full list, no member named): the plugin's own words, so a quiet "nothing" is never a guess
      if (v.refused?.length) toast(t('mem.grow.update.skipped', { n: v.refused.length, why: v.refused[0]!.replace(/^growth:\s*/, '') }))
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : String(e))
    } finally {
      if (alive.current) setReading(false)
    }
  }

  if (!data) {
    return (
      <Block tone="sky" icon={TrendUp} title={t('mem.grow')}>
        <div className="flex flex-col gap-3 text-body text-muted-foreground" role="status" data-testid="mem-grow-loading">
          {loadError ? (
            <>
              <p className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-foreground">
                <Warning className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden="true" />
                {t('mem.grow.loadError', { error: loadError })}
              </p>
              <Button variant="outline" size="sm" className="w-fit max-md:h-10" onClick={load}>
                <ArrowsClockwise aria-hidden="true" />{t('mem.retry')}
              </Button>
            </>
          ) : (
            <p className="flex items-center gap-2"><CircleNotch className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />{t('mem.grow.loading')}</p>
          )}
        </div>
      </Block>
    )
  }
  // the chats the "Where it acts" dialog lists (#450), and the picker's rows (#540): two chats or more, or there is nothing to pick
  const cardChats: CardChat[] = ofCard.map((c) => ({ id: c.id, title: c.title, updatedAt: c.updatedAt }))
  const view: ChatView | undefined = ofCard.length > 1
    ? {
        chatId,
        title: chosen ? chosen.title || t('mem.untitled') : '',
        // the card's own chats lead with their title (the card's name would repeat on every row); a group chat says the group
        chats: ofCard.map((c) => ({ id: c.id, title: c.title || t('mem.untitled'), name: groups.get(c.characterId) ?? '', updatedAt: c.updatedAt, preview: c.preview || lastLine(c.messages) })),
        onPick: (id) => pick(id),
        onAll: () => pick(null),
        onlyWith,
        onOnlyWith: (on) => { setOnlyWith(on); keepOnlyWith(on) },
      }
    : undefined
  return <GrowthBody card={card} data={data} t={t} act={act} onFind={findInCard} onFindAll={() => void findAll()} finding={finding} busy={busy > 0} chats={cardChats} view={view} story={{ title: storyChat ? storyChat.title || t('mem.untitled') : null, reading, onRead: () => void readStory(), chosen: !!chosen }} />
}

/** The block itself, from a loaded list. Split from `GrowthBlock` so it renders without a server. */
export function GrowthBody({ card, data, t, act, busy, story, chats = [], view, onFind, onFindAll, finding = false }: { card: Pick<Character, 'id' | 'name'>; data: GrowthView; t: T; act: Act; busy: boolean; story?: StoryRead; chats?: CardChat[]; view?: ChatView; onFind?: FindInCard; /** looks for every sentence the card no longer says, in one request */ onFindAll?: () => void; finding?: boolean }) {
  const [confirm, confirmDialog] = useConfirm()
  // the block whose "Where it acts" dialog is open (read again from the list, so it shows what is saved)
  const [whereId, setWhereId] = useState<string | null>(null)
  // the add form sits under the list; a block being edited opens in a dialog
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<GrowthEntry | null>(null)
  // a switch moves at once; the server's answer settles it, and a failure drops the entry so it springs back
  const [pending, setPending] = useState<Record<string, boolean>>({})

  const lang = resolveLanguage(useApp((s) => s.settings.language))
  const { growth, tokens } = data
  const entries = growth.entries
  // narrowed to one chat (#540): only the blocks that act there (the server's reasons when it sent them for that chat)
  const here = view?.chatId ?? null
  const actsIn = (e: GrowthEntry, chat: string) => growthActs((chat === here ? data.reach?.[e.id] : undefined) ?? growthReach(e, chat))
  const shown = here ? entries.filter((e) => actsIn(e, here)) : entries
  const hidden = entries.length - shown.length
  const { proposed, accepted } = splitGrowth(shown)
  const allAccepted = here ? splitGrowth(entries).accepted : accepted
  const blocksIn = (chat: string | null) => (chat ? allAccepted.filter((e) => actsIn(e, chat)).length : allAccepted.length)
  const countIn = (chat: string | null) => t('mem.grow.chat.count', { n: blocksIn(chat) })
  const withBlocks = view ? view.chats.filter((c) => blocksIn(c.id) > 0).length : 0
  // chats of the card that share a title (the default title is the card's name): a block's origin line then also gives its date
  const titles = new Map<string, number>()
  for (const c of chats) titles.set(c.title, (titles.get(c.title) ?? 0) + 1)
  const fromWhen = (e: GrowthEntry) => (e.from && (titles.get(e.from.title) ?? 0) > 1 && e.from.at ? new Date(e.from.at).toLocaleDateString(lang, { day: 'numeric', month: 'short' }) : '')
  // a card that voices several characters shows a portrait for each: the card's own blocks first, then one heading per character (#450)
  const ofs = [...new Set([...(accepted.some((e) => !e.of) ? [''] : []), ...(data.cast ?? []), ...accepted.map((e) => e.of ?? '')])].filter((o) => accepted.some((e) => (e.of ?? '') === o))
  const byOf = ofs.map((o) => ({ of: o, groups: groupBySection(accepted.filter((e) => (e.of ?? '') === o), data.sections?.length ? data.sections : SECTION_ORDER) }))
  const named = byOf.some((o) => o.of !== '')
  const none = entries.length === 0

  // "does not fit" is only true of a real prompt: one chat picked, or a card with no chats to tell apart
  const leftOut = new Set(growth.inject.enabled && (here || !view) ? (data.left ?? []) : [])
  const cutOf = (e: GrowthEntry) => (cut: boolean) => void act({ op: 'cut', id: e.id, cut })
  const twins = growthTwins(entries.map((e) => ({ ...e, on: pending[e.id] ?? e.on })))
  /** Keeps the newest of a doubled block: the older ones are switched off, one after another. */
  const keepOnly = async (older: string[]) => {
    for (const id of older) if (!(await act({ op: 'on', id, on: false }))) return
    toast.success(t('mem.grow.twin.done'))
  }

  const setOn = (e: GrowthEntry, on: boolean) => {
    setPending((p) => ({ ...p, [e.id]: on }))
    void act({ op: 'on', id: e.id, on }).finally(() => setPending(({ [e.id]: _gone, ...rest }) => rest))
  }
  const accept = async (e: GrowthEntry) => {
    if (await act({ op: 'accept', id: e.id })) toast.success(t(revisedBlock(e, entries) ? 'mem.grow.updated' : 'mem.grow.accepted'))
  }
  const dismiss = async (e: GrowthEntry) => {
    if (await act({ op: 'delete', id: e.id })) toast.success(t('mem.grow.dismissed'))
  }
  const remove = async (e: GrowthEntry) => {
    const sure = await confirm({ title: t('mem.grow.remove.title'), description: t('mem.grow.remove.text', { block: growthLabel(e, 90), name: card.name }), actionLabel: t('mem.grow.remove.action') })
    if (sure && (await act({ op: 'delete', id: e.id }))) toast.success(t('mem.grow.removed'))
  }
  const revert = async (e: GrowthEntry) => {
    if (await act({ op: 'revert', id: e.id })) toast.success(t('mem.grow.reverted'))
  }
  /** Saves the add form: for the picked chat's story only, or for every chat (#542). */
  const add = async (v: GrowthFields, story: boolean) => {
    const ok = await act(addPatch(v, story && here ? here : undefined))
    if (ok) { setAdding(false); toast.success(t('mem.grow.added')) }
    return ok
  }
  /** Saves the edit dialog; a proposal can be saved and accepted in the same go. */
  const save = async (e: GrowthEntry, v: GrowthFields, thenAccept: boolean) => {
    let ok = await act(editPatch(e.id, v))
    if (ok && thenAccept) ok = await act({ op: 'accept', id: e.id })
    if (ok) { setEditing(null); toast.success(t(thenAccept ? (revisedBlock(e, entries) ? 'mem.grow.updated' : 'mem.grow.accepted') : 'mem.grow.saved')) }
    return ok
  }

  return (
    <Block tone="sky" icon={TrendUp} title={t('mem.grow')} count={accepted.length}>
      <p className="text-caption text-muted-foreground">{t('mem.grow.hint', { name: card.name })}</p>

      {view && (
        <div className="flex flex-col gap-1" data-testid="mem-grow-chat">
          <span className="text-caption font-medium" aria-hidden="true">{t('mem.grow.chat')}</span>
          <ChatPicker
            chats={view.chats}
            value={view.chatId}
            onChange={view.onPick}
            onAll={view.onAll}
            allLabel={t('mem.grow.chat.all')}
            note={countIn}
            label={t('mem.grow.chat')}
            searchPlaceholder={t('mem.grow.chat.search')}
            narrow={view.onOnlyWith ? { label: t('mem.grow.chat.onlyWith', { n: withBlocks }), on: !!view.onlyWith, onChange: view.onOnlyWith, test: (id) => blocksIn(id) > 0, empty: t('mem.grow.chat.noneWith') } : undefined}
            testId="mem-grow-chat-picker"
            className="h-10 w-full sm:w-80"
          />
          <p className="text-caption text-muted-foreground">{t('mem.grow.chat.hint')}</p>
        </div>
      )}

      {growth.inject.enabled && data.summary && data.summary.count > 0 && (view && !here
        ? <p className="text-caption text-muted-foreground" data-testid="mem-grow-summary-pick">{t('mem.grow.sum.pick')}</p>
        : <StorySummary cardId={card.id} summary={data.summary} t={t} />)}
      {onFindAll && <LostSentences n={lostGrowth(data).length} busy={finding} onFind={onFindAll} t={t} />}

      {proposed.length > 0 && (
        <section className="flex flex-col gap-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-2.5" aria-labelledby={`${card.id}-grow-waiting`} data-testid="mem-grow-waiting">
          <header>
            <h4 id={`${card.id}-grow-waiting`} className="flex items-center gap-1.5 text-body font-medium">
              <Warning className="size-4 shrink-0 text-amber-700 dark:text-amber-300" weight="fill" aria-hidden="true" />{t('mem.grow.waiting', { n: proposed.length })}
            </h4>
            <p className="text-caption text-muted-foreground">{t('mem.grow.waiting.hint')}</p>
          </header>
          <ul className="flex flex-col gap-2">
            {proposed.map((e) => {
              const target = revisedBlock(e, entries)
              return (
                <li key={e.id} className="flex flex-col gap-2 rounded-md border border-border bg-card p-2.5" data-testid="mem-grow-proposal">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Chips e={e} t={t} section />
                    <Cost n={data.cost?.[e.id]} t={t} proposed />
                  </div>
                  {e.title && <span className="break-words text-body font-medium">{e.title}</span>}
                  <FoldText text={e.text} t={t} />
                  {e.basis && <p className="break-words text-caption text-muted-foreground">{basisLine(e, t)}</p>}
                  <GrowthCiteBox e={e} cite={data.cites?.[e.id]} t={t} busy={busy} onCut={cutOf(e)} onFind={onFind} />
                  {target && (
                    <div className="flex flex-col gap-1 rounded-md border border-dashed border-border bg-muted/40 p-2" data-testid="mem-grow-current">
                      <span className="text-caption font-medium text-muted-foreground">{t('mem.grow.current')}</span>
                      <FoldText text={target.text} t={t} muted />
                    </div>
                  )}
                  <ReplacePick e={e} target={target} entries={entries} t={t} busy={busy} onPick={(id) => void act({ op: 'replace', id: e.id, ...(id ? { target: id } : {}) })} />
                  <span className="break-words text-caption text-muted-foreground">{origin(e, t, fromWhen(e))}</span>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" className="max-md:h-10" disabled={busy} onClick={() => void accept(e)}><Check aria-hidden="true" />{t(target ? 'mem.grow.accept.update' : 'mem.grow.accept')}</Button>
                    <Button size="sm" variant="outline" className="max-md:h-10" disabled={busy} onClick={() => setEditing(e)}><PencilSimple aria-hidden="true" />{t('mem.grow.edit')}</Button>
                    <Button size="sm" variant="ghost" className="max-md:h-10" disabled={busy} onClick={() => void dismiss(e)}><X aria-hidden="true" />{t('mem.grow.delete')}</Button>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {(none || shown.length === 0) && !adding ? (
        <Empty className="gap-3 border border-dashed border-border p-5" data-testid="mem-grow-empty">
          <EmptyHeader>
            <EmptyDescription>{none ? t('mem.grow.empty', { name: card.name }) : t('mem.grow.chat.empty', { title: view?.title ?? '' })}</EmptyDescription>
          </EmptyHeader>
          <AddButton onClick={() => setAdding(true)} label={t('mem.grow.add')} primary />
          {story && <ReadStory story={story} name={card.name} t={t} />}
          {!none && view && <Button variant="outline" size="sm" className="w-fit max-md:h-10" onClick={view.onAll} data-testid="mem-grow-show-all">{t('mem.grow.chat.showAll')}</Button>}
        </Empty>
      ) : (
        <>
          {byOf.map((o, oi) => (
          <div key={o.of} className={named ? 'flex flex-col gap-3 border-t border-border pt-3 first:border-t-0 first:pt-0' : 'flex flex-col gap-3'} data-testid={named ? 'mem-grow-character' : undefined}>
          {named && <h3 className="text-body font-semibold text-sky-700 dark:text-sky-300" data-testid="mem-grow-character-name">{o.of || t('mem.grow.of.card', { name: card.name })}</h3>}
          {o.groups.map((g) => (
            <section key={g.section} className="flex flex-col" aria-labelledby={`${card.id}-grow-sec-${oi}-${g.section}`} data-testid={`mem-grow-section-${g.section}`}>
              <h4 id={`${card.id}-grow-sec-${oi}-${g.section}`} className="text-body font-medium">{sectionLabel(t, g.section)}</h4>
              <ul className="flex flex-col">
                {g.entries.map((e) => {
                  const on = pending[e.id] ?? e.on
                  const older = e.prev?.length ?? 0
                  return (
                    <li key={e.id} id={growthRowId(card.id, e.id)} tabIndex={-1} className="flex scroll-mt-14 items-start gap-3 rounded-md border-t border-border py-2 outline-none first:border-t-0 focus:ring-2 focus:ring-ring/60" data-testid="mem-grow-entry">
                      <Switch checked={on} onCheckedChange={(v) => setOn(e, v)} aria-label={t('mem.grow.use', { name: growthLabel(e) })} className="mt-1.5 max-md:mt-3 max-md:after:-inset-y-4" />
                      <div className="flex min-w-0 flex-1 flex-col gap-1 py-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                          {e.title && <span className={`break-words text-body font-medium${on ? '' : ' text-muted-foreground'}`}>{e.title}</span>}
                          <Chips e={e} t={t} />
                          {on && (here || !view) && <PlaceBadge id={e.id} data={data} t={t} />}
                          <Cost n={data.cost?.[e.id]} t={t} />
                        </div>
                        <FoldText text={e.text} t={t} muted={!on} />
                        {leftOut.has(e.id) && <Badge variant="outline" className="w-fit border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300" data-testid="mem-grow-left">{t('mem.grow.left')}</Badge>}
                        {twins.older.has(e.id) && <Badge variant="outline" className="h-auto w-fit whitespace-normal border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300" data-testid="mem-grow-twin-older">{t('mem.grow.twin.older')}</Badge>}
                        {twins.keep.has(e.id) && (
                          <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-2" data-testid="mem-grow-twin">
                            <p className="min-w-[12rem] flex-1 text-caption text-amber-800 dark:text-amber-200">{t('mem.grow.twin.newest', { n: twins.keep.get(e.id)!.length })}</p>
                            <Button size="sm" variant="outline" className="max-md:h-10" disabled={busy} onClick={() => void keepOnly(twins.keep.get(e.id)!)} data-testid="mem-grow-twin-keep">{t('mem.grow.twin.keep')}</Button>
                          </div>
                        )}
                        {e.basis && <p className="break-words text-caption text-muted-foreground">{basisLine(e, t)}</p>}
                        <GrowthCiteBox e={{ ...e, on }} cite={data.cites?.[e.id]} t={t} busy={busy} onCut={cutOf(e)} onFind={onFind} />
                        <span className="break-words text-caption text-muted-foreground">{origin(e, t, fromWhen(e))}</span>
                        <WhereChip entry={e} name={card.name} label={growthLabel(e)} t={t} onOpen={() => setWhereId(e.id)} />
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="max-md:size-10" aria-label={t('mem.grow.menu', { name: growthLabel(e) })} />}>
                          <DotsThree className="size-5" weight="bold" aria-hidden="true" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-40">
                          <DropdownMenuItem className="max-md:min-h-10" onClick={() => setEditing(e)}><PencilSimple aria-hidden="true" />{t('mem.grow.edit')}</DropdownMenuItem>
                          <DropdownMenuItem className="max-md:min-h-10" onClick={() => setWhereId(e.id)}><GitBranch aria-hidden="true" />{t('mem.grow.where')}</DropdownMenuItem>
                          {older > 0 && <DropdownMenuItem className="max-md:min-h-10" disabled={busy} onClick={() => void revert(e)}><ArrowCounterClockwise aria-hidden="true" />{t('mem.grow.revert', { n: older })}</DropdownMenuItem>}
                          <DropdownMenuItem className="text-destructive max-md:min-h-10" onClick={() => void remove(e)}><Trash aria-hidden="true" />{t('mem.grow.delete')}</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
          </div>
          ))}
          {here && hidden > 0 && view && (
            <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-2.5 sm:flex-row sm:items-center sm:justify-between" data-testid="mem-grow-hidden">
              <p className="text-caption text-muted-foreground">{t('mem.grow.chat.hidden', { n: hidden })}</p>
              <Button variant="outline" size="sm" className="w-fit shrink-0 max-md:h-10" onClick={view.onAll} data-testid="mem-grow-show-all">{t('mem.grow.chat.showAll')}</Button>
            </div>
          )}
          {adding ? (
            <GrowthForm key="new" t={t} sections={data.sections} cast={data.cast} initial={{ section: 'personality', kind: 'changed', title: '', text: '', basis: '', of: '' }} submitLabel={t('mem.grow.form.add')} where={view ? { chatTitle: here ? view.title : null, name: card.name } : undefined} onCancel={() => setAdding(false)} onSubmit={(v, _accept, story) => add(v, story)} />
          ) : (
            <div className="flex flex-col gap-3">
              <AddButton onClick={() => setAdding(true)} label={t('mem.grow.add')} />
              {story && <ReadStory story={story} name={card.name} t={t} />}
            </div>
          )}
        </>
      )}

      {!none && (
        <div className="flex flex-col gap-3 border-t border-border pt-3" data-testid="mem-grow-room">
          <label className="flex min-h-8 items-center gap-3 text-body max-md:min-h-10">
            <Switch checked={growth.inject.enabled} onCheckedChange={(v) => void act({ op: 'inject', enabled: v })} aria-label={t('mem.grow.inject.switch')} className="max-md:after:-inset-y-4" />
            {t('mem.grow.inject.switch')}
          </label>
          <TokenField
            id={`mem-grow-budget-${card.id}`}
            label={t('mem.grow.inject.tokens')}
            unit={t('mem.grow.inject.unit')}
            value={growth.inject.maxTokens}
            min={GROWTH_MIN_TOKENS}
            max={GROWTH_MAX_TOKENS}
            step={100}
            onCommit={(v) => act({ op: 'inject', maxTokens: v })}
          />
          <p className="text-caption text-muted-foreground">{t('mem.grow.inject.hint')}</p>
          <label className="flex min-h-8 items-start gap-3 text-body max-md:min-h-10" data-testid="mem-grow-remind">
            <Switch checked={growth.inject.remind === true} onCheckedChange={(v) => void act({ op: 'inject', remind: v })} aria-label={t('mem.grow.remind')} className="mt-0.5 max-md:after:-inset-y-4" disabled={!growth.inject.enabled} />
            <span className="flex flex-col">
              <span>{t('mem.grow.remind')}</span>
              <span className="text-caption text-muted-foreground">{t('mem.grow.remind.hint')}</span>
            </span>
          </label>
          <p className="text-caption text-muted-foreground" data-testid="mem-grow-cost">
            {!growth.inject.enabled
              ? t('mem.grow.inject.off')
              : here
                ? t('mem.grow.cost.chat', { used: tokens.used, room: tokens.room })
                : view
                  ? t('mem.grow.cost.all', { used: tokens.used, room: tokens.room })
                  : t('mem.grow.cost', { used: tokens.used, room: tokens.room })}
            {growth.inject.enabled && (here || !view) && !!data.placed?.length && ` ${t('mem.grow.cost.placed', { n: data.placed.length })}`}
          </p>
          {/* with every chat shown the numbers add up all the stories, so "does not fit" would be about no real chat */}
          {growth.inject.enabled && tokens.omitted > 0 && (here || !view) && (
            <p className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-caption text-foreground" role="status" data-testid="mem-grow-omitted">
              <Warning className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" weight="fill" aria-hidden="true" />
              <span>{t('mem.grow.omitted', { n: tokens.omitted })} {t('mem.grow.omitted.hint')}</span>
            </p>
          )}
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => { if (!o) setEditing(null) }}>
        <DialogContent className="sm:max-w-lg" data-testid="mem-grow-edit-dialog">
          <DialogTitle>{t('mem.grow.edit.title')}</DialogTitle>
          <DialogDescription className="sr-only">{t('mem.grow.edit.title')}</DialogDescription>
          {editing && (
            <GrowthForm
              key={editing.id}
              t={t}
              sections={data.sections}
              bare
              cast={data.cast} initial={{ section: editing.section, kind: editing.kind, title: editing.title ?? '', text: editing.text, toward: editing.toward ?? '', basis: editing.quote ?? editing.basis ?? '', of: editing.of ?? '' }}
              submitLabel={t('mem.grow.form.save')}
              acceptLabel={editing.state === 'proposed' ? t(revisedBlock(editing, entries) ? 'mem.grow.form.saveUpdate' : 'mem.grow.form.saveAccept') : undefined}
              onCancel={() => setEditing(null)}
              onSubmit={(v, thenAccept) => save(editing, v, thenAccept)}
            />
          )}
        </DialogContent>
      </Dialog>
      {(() => {
        const where = whereId ? entries.find((x) => x.id === whereId && x.state === 'accepted') : undefined
        return where ? <WhereDialog entry={where} name={card.name} label={growthLabel(where, 40)} chats={chats} t={t} act={act} busy={busy} onClose={() => setWhereId(null)} /> : null
      })()}
      {confirmDialog}
    </Block>
  )
}

/** Who wrote a block, and from which chat; `when` (the date it was written) is added when several chats of the card share that title (#540). */
const origin = (e: GrowthEntry, t: T, when = '') => {
  if (e.origin === 'user') return e.scope === 'story' && e.from?.title ? t('mem.grow.by.user.chat', { title: e.from.title }) : t('mem.grow.by.user')
  if (!e.from?.title) return t('mem.grow.from.agent')
  const story = e.state === 'proposed' && e.scope === 'story'
  if (when) return t(story ? 'mem.grow.from.chat.storyDate' : 'mem.grow.from.chatDate', { title: e.from.title, date: when })
  return t(story ? 'mem.grow.from.chat.story' : 'mem.grow.from.chat', { title: e.from.title })
}

/** What one block takes of the room, beside its tags. */
function Cost({ n, t, proposed }: { n?: number; t: T; proposed?: boolean }) {
  if (n === undefined) return null
  return <span className="whitespace-nowrap text-caption tabular-nums text-muted-foreground" data-testid="mem-grow-cost-block">{t(proposed ? 'mem.grow.cost.proposed' : 'mem.grow.cost.block', { n })}</span>
}

/** The colour of a block's kind: an update, an exception with one person, something new. */
const KIND_TONE: Record<GrowthKind, string> = {
  changed: 'border-sky-500/50 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  except: 'border-violet-500/50 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  added: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
}

/** What a block says it is about in the card, in words the card does not have: what it replaces, or what it is an exception to. */
const basisLine = (e: GrowthEntry, t: T) => t(e.kind === 'except' ? 'mem.grow.exceptionTo' : 'mem.grow.replaces', { basis: e.basis ?? '' })

/** The small tags of a block: its section (in a proposal, where no section heading is above it) and whether it updates the card, is an exception with one person or adds to it. */
function Chips({ e, t, section }: { e: GrowthEntry; t: T; section?: boolean }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {section && e.of && <Badge variant="outline" className="w-fit" data-testid="mem-grow-chip-of">{e.of}</Badge>}
      {section && <Badge variant="secondary" className="w-fit" data-testid="mem-grow-chip-section">{sectionLabel(t, e.section)}</Badge>}
      <Badge variant="outline" className={`h-auto w-fit max-w-full whitespace-normal break-words ${KIND_TONE[e.kind] ?? KIND_TONE.changed}`} data-testid="mem-grow-chip-kind">
        {e.kind === 'except' ? t('mem.grow.kind.except.with', { name: e.toward ?? '' }) : t(e.kind === 'added' ? 'mem.grow.kind.added' : 'mem.grow.kind.changed')}
      </Badge>
    </span>
  )
}

/** A paragraph in full; past about six lines it folds behind "Show more" (a button, so it works without hover). */
function FoldText({ text, t, muted }: { text: string; t: T; muted?: boolean }) {
  const [open, setOpen] = useState(false)
  const long = isLong(text)
  return (
    <div className="flex min-w-0 flex-col">
      <p className={`break-words text-body whitespace-pre-line${long && !open ? ' line-clamp-6' : ''}${muted ? ' text-muted-foreground' : ''}`} data-testid="mem-grow-text">{text}</p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="mt-0.5 flex min-h-6 w-fit items-center rounded-md px-0.5 text-caption text-muted-foreground underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 max-md:min-h-10"
        >
          {open ? t('mem.grow.less') : t('mem.grow.more')}
        </button>
      )}
    </div>
  )
}

/** The form for one block: add (under the list) and edit (in the dialog). It is not a <form>: Enter makes a new line in the text,
 *  Ctrl+Enter or the button saves, Esc cancels. A proposal can also be saved and accepted at once (`acceptLabel`). */
/**
 * The add and edit form. `where` (adding, on a card with two or more chats, #542): with a chat picked above, a choice between that
 * chat's story (the default) and every chat; with all chats shown, one line that the block goes into every chat.
 */
export function GrowthForm({ t, sections, cast, initial, submitLabel, acceptLabel, onCancel, onSubmit, bare, where }: { t: T; sections?: readonly string[]; cast?: readonly string[]; initial: GrowthFields; submitLabel: string; acceptLabel?: string; onCancel: () => void; onSubmit: (v: GrowthFields, thenAccept: boolean, story: boolean) => Promise<boolean>; bare?: boolean; where?: { chatTitle: string | null; name: string } }) {
  const uid = useId()
  const [v, setV] = useState<GrowthFields>(initial)
  const [story, setStory] = useState(true)
  const [busy, setBusy] = useState(false)
  const missing = !v.text.trim() || (v.kind === 'except' && !(v.toward ?? '').trim())
  const list = (sections?.length ? sections : SECTION_ORDER) as GrowthSection[]
  const submit = async (thenAccept: boolean) => {
    if (missing || busy) return
    setBusy(true)
    try { await onSubmit(v, thenAccept, !!where?.chatTitle && story) } finally { setBusy(false) }
  }
  const keys = (e: React.KeyboardEvent, multi: boolean) => {
    if (e.key === 'Escape') { e.stopPropagation(); onCancel() }
    else if (e.key === 'Enter' && (!multi || e.ctrlKey || e.metaKey)) { e.preventDefault(); if (e.ctrlKey || e.metaKey) void submit(false) }
  }
  return (
    <div className={bare ? 'flex flex-col gap-3' : 'flex flex-col gap-3 rounded-md border border-border bg-muted/30 p-2.5'} data-testid="mem-grow-form">
      {cast && cast.length > 0 && (
        <label className="flex flex-col gap-1 text-caption font-medium">
          {t('mem.grow.form.of')}
          <Select value={v.of || CARD_ITSELF} onValueChange={(x) => x && setV({ ...v, of: String(x) === CARD_ITSELF ? '' : String(x) })}>
            <SelectTrigger className="w-full max-md:h-10" data-testid="mem-grow-select-of"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={CARD_ITSELF} className="max-md:min-h-10">{t('mem.grow.form.ofCard')}</SelectItem>
              {cast.map((n) => <SelectItem key={n} value={n} className="max-md:min-h-10">{n}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-caption font-medium">
          {t('mem.grow.form.section')}
          <Select value={v.section} onValueChange={(x) => x && setV({ ...v, section: String(x) as GrowthSection })}>
            <SelectTrigger className="w-full max-md:h-10" data-testid="mem-grow-select-section"><SelectValue /></SelectTrigger>
            <SelectContent>
              {list.map((s) => <SelectItem key={s} value={s} className="max-md:min-h-10">{sectionLabel(t, s)}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-caption font-medium">
          {t('mem.grow.form.kind')}
          <Select value={v.kind} onValueChange={(x) => x && setV({ ...v, kind: String(x) as GrowthKind })}>
            <SelectTrigger className="w-full max-md:h-10" data-testid="mem-grow-select-kind"><SelectValue /></SelectTrigger>
            <SelectContent>
              {KINDS.map((k) => <SelectItem key={k} value={k} className="max-md:min-h-10">{t(`mem.grow.kind.${k}` as MsgKey)}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
      </div>
      {v.kind === 'except' && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-toward`} className="text-caption font-medium">{t('mem.grow.form.toward')}</label>
          <Input id={`${uid}-toward`} value={v.toward ?? ''} maxLength={GROWTH_TOWARD_MAX} placeholder={t('mem.grow.form.toward.ph')} className="max-md:h-10" onChange={(e) => setV({ ...v, toward: e.target.value })} onKeyDown={(e) => keys(e, false)} data-testid="mem-grow-form-toward" />
          <span className="text-caption text-muted-foreground">{t('mem.grow.form.toward.hint')}</span>
        </div>
      )}
      {v.kind === 'added' && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-title`} className="text-caption font-medium">{t('mem.grow.form.title')}</label>
          <Input id={`${uid}-title`} value={v.title ?? ''} maxLength={GROWTH_TITLE_MAX} placeholder={t('mem.grow.form.title.ph')} className="max-md:h-10" onChange={(e) => setV({ ...v, title: e.target.value })} onKeyDown={(e) => keys(e, false)} />
        </div>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-text`} className="text-caption font-medium">{t('mem.grow.form.text')}</label>
        <Textarea
          id={`${uid}-text`}
          value={v.text}
          rows={5}
          maxLength={GROWTH_TEXT_MAX}
          placeholder={t('mem.grow.form.text.ph')}
          className="min-h-28 text-body"
          onChange={(e) => setV({ ...v, text: e.target.value })}
          onKeyDown={(e) => keys(e, true)}
        />
        <span className="flex flex-wrap justify-between gap-x-3 text-caption text-muted-foreground">
          <span>{t('mem.grow.form.text.hint')}</span>
          <span className="tabular-nums" aria-live="polite">{t('mem.grow.form.count', { n: v.text.length, max: GROWTH_TEXT_MAX })}</span>
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-basis`} className="text-caption font-medium">{t(v.kind === 'except' ? 'mem.grow.form.basis.except' : 'mem.grow.form.basis')}</label>
        <Input id={`${uid}-basis`} value={v.basis ?? ''} maxLength={GROWTH_BASIS_MAX} placeholder={t(v.kind === 'except' ? 'mem.grow.form.basis.ph.except' : 'mem.grow.form.basis.ph')} className="max-md:h-10" onChange={(e) => setV({ ...v, basis: e.target.value })} onKeyDown={(e) => keys(e, false)} />
        {v.kind === 'changed' && <span className="text-caption text-muted-foreground">{t('mem.grow.form.basis.hint')}</span>}
      </div>
      {where && (where.chatTitle !== null ? (
        <fieldset className="flex flex-col gap-2" data-testid="mem-grow-form-where">
          <legend className="mb-1 text-caption font-medium">{t('mem.grow.where')}</legend>
          {([
            { id: 'story', on: true, title: t('mem.grow.form.where.story', { title: where.chatTitle }), hint: t('mem.grow.form.where.story.hint') },
            { id: 'card', on: false, title: t('mem.grow.where.mode.card', { name: where.name }), hint: t('mem.grow.where.mode.card.hint') },
          ] as const).map((m) => (
            <label key={m.id} className="flex min-h-10 cursor-pointer items-start gap-3 rounded-md border border-border p-2.5 has-[:checked]:border-primary has-[:checked]:bg-primary/5">
              <input type="radio" name={`${uid}-where`} className="mt-1 size-4 accent-primary" checked={story === m.on} onChange={() => setStory(m.on)} data-testid={`mem-grow-form-where-${m.id}`} />
              <span className="min-w-0">
                <span className="block break-words text-body font-medium">{m.title}</span>
                <span className="block text-caption text-muted-foreground">{m.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="text-caption text-muted-foreground" data-testid="mem-grow-form-where-all">{t('mem.grow.form.where.all', { name: where.name })}</p>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" className="max-md:h-10" disabled={missing || busy} onClick={() => void submit(false)}>{submitLabel}</Button>
        {acceptLabel && <Button size="sm" variant="outline" className="max-md:h-10" disabled={missing || busy} onClick={() => void submit(true)}>{acceptLabel}</Button>}
        <Button size="sm" variant="outline" className="max-md:h-10" disabled={busy} onClick={onCancel}>{t('home.cancel')}</Button>
        {missing && <span className="text-caption text-muted-foreground">{t(v.text.trim() ? 'mem.grow.form.need.toward' : 'mem.grow.form.need')}</span>}
      </div>
    </div>
  )
}
