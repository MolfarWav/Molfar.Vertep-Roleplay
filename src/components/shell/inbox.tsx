import { useEffect, useMemo, useRef, useState } from 'react'
import { BellSimple, BellSlash, CaretRight, Check, EnvelopeSimple, Lightbulb, ListChecks, Scroll, Sparkle, TrendUp, Warning, X } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { dismissInboxRows as dismissStoreRows, useApp } from '@/lib/store'
import { dismissLetters, muteCard, openLetterReader, useLetters } from '@/lib/letters'
import { openLettersDialog } from '@/lib/letters-dialog'
import { useAttention, useInbox, inboxClosesOn, inboxRows, workerName, type InboxFilter, type InboxRow } from '@/lib/attention'
import { APP_VERSION, TIPS } from '@/lib/guide-tips'
import { tipText } from '@/lib/guide'
import { resolveLanguage, t as translate } from '@/lib/i18n'
import { useRelativeTime, useT } from '@/hooks/use-t'
import { useIsDesktop, useIsWideRail } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { NeedsYouBadge } from '@/components/shell/needs-you-badge'
import { LettersOffer } from '@/components/letters/letters-offer'
import { whyKey } from '@/components/library/ledger-proposals'

export { useInbox }

/** Dismiss rows of any kind: letters are deleted in the letters plugin, the rest go the way they did. */
async function dismissInboxRows(rows: InboxRow[]): Promise<number> {
  const letters = rows.filter((r): r is Extract<InboxRow, { kind: 'letter' }> => r.kind === 'letter')
  if (letters.length) void dismissLetters(letters.map((r) => r.letter.id))
  const rest = rows.filter((r) => r.kind !== 'letter')
  return rest.length ? dismissStoreRows(rest) : 0
}

/** The rows, the total and the failure count, from the sources and the per-kind switches. */
export function useInboxRows() {
  const litopys = useAttention((s) => s.litopys)
  const litNames = useAttention((s) => s.litNames)
  const litWhy = useAttention((s) => s.litWhy)
  const soul = useAttention((s) => s.soul)
  const waiting = useAttention((s) => s.waiting)
  const letters = useLetters((s) => s.letters)
  const failed = useAttention((s) => s.failed)
  const dismissed = useAttention((s) => s.dismissed)
  const settings = useApp((s) => s.settings.attention)
  const language = useApp((s) => s.settings.language)
  const chats = useApp((s) => s.chats)
  const characters = useApp((s) => s.characters)
  return inboxRows({
    settings,
    litopys,
    litWhy,
    soul,
    waiting,
    letters,
    failed,
    dismissed,
    lang: resolveLanguage(language),
    chatName: (chatId) => {
      const chat = chats.find((c) => c.id === chatId)
      return chat?.title || characters.find((c) => c.id === chat?.characterId)?.name || litNames[chatId] || ''
    },
    cardName: (id) => characters.find((c) => c.id === id)?.name ?? '',
  })
}

/** The number on the inbox button, and how many of it are failures (the badge turns red). */
export function useInboxBadge() {
  const { total, failures } = useInboxRows()
  return { total, failures }
}

/** The number on the inbox button. */
export const useInboxTotal = () => useInboxRows().total

/** A review for a card that is not in the library any more has nothing to open: dismiss it and say so. */
function dismissIfCardGone(row: InboxRow): boolean {
  const app = useApp.getState()
  // a letter's card may be gone too
  const id = row.kind === 'letter' ? row.letter.characterId : row.kind === 'soul' ? row.characterId : row.kind === 'failed' && row.item.worker === 'soul' ? row.item.ref : null
  if (!id || app.characters.some((c) => c.id === id)) return false
  void dismissInboxRows([row])
  toast.info(translate('inbox.cardGone', resolveLanguage(app.settings.language)))
  return true
}

function openRow(row: InboxRow) {
  // a letter opens in the reader first (letter-reader.tsx), over the inbox: read it whole, then reply or go on.
  // A letter whose card is gone still opens: its text is all there is left of it.
  if (row.kind === 'letter') {
    openLetterReader(row.letter.id)
    return
  }
  if (dismissIfCardGone(row)) return
  useInbox.getState().setOpen(false)
  const app = useApp.getState()
  if (row.kind === 'litopys') app.focusLibraryChat(row.chatId)
  else if (row.kind === 'proposal') openProposal(row)
  else if (row.kind === 'soul') app.openCharacterOnTab(row.characterId, 'soul')
  else {
    const f = row.item
    if (f.worker === 'world') app.focusWorldChat(f.ref)
    else if (f.worker === 'litopys') app.focusLibraryChat(f.ref)
    else if (f.worker === 'soul') app.openCharacterOnTab(f.ref, 'soul')
    else if (f.worker === 'letters') {
      app.setView('characters')
      openLettersDialog()
    } else {
      app.openChat(f.ref)
      app.openDashboard()
    }
  }
}

/** A proposal row opens the place its block lives in: the card's Memory tab, the chat's habits in the Library, the chat's Dashboard quests. */
function openProposal(row: Extract<InboxRow, { kind: 'proposal' }>) {
  const app = useApp.getState()
  if (row.what === 'growth' && row.cardId) app.openCharacterOnTab(row.cardId, 'memory')
  else if (row.what === 'habits') {
    useApp.setState({ ledgerTabRequest: 'habits' })
    app.focusLibraryChat(row.chatId)
  } else {
    app.openChat(row.chatId)
    app.openDashboard({ tab: 'quests' })
  }
}

/** Colour, icon and kind label of each row kind: a failure is red, a Library fact approval green, a soul review violet, a letter from a card teal (calm, never counted as a failure); portrait blocks, habits and quests wear the colour of their block (proposal-core.ts). */
const KIND_STYLE = {
  failed: {
    icon: Warning,
    row: 'border-destructive/40 bg-destructive/5 hover:bg-destructive/10',
    chip: 'bg-destructive/15 text-destructive',
    iconTone: 'text-destructive',
  },
  litopys: {
    icon: Scroll,
    row: 'border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10',
    chip: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    iconTone: 'text-emerald-600 dark:text-emerald-300',
  },
  soul: {
    icon: Sparkle,
    row: 'border-violet-500/30 bg-violet-500/5 hover:bg-violet-500/10',
    chip: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
    iconTone: 'text-violet-600 dark:text-violet-300',
  },
  letter: {
    icon: EnvelopeSimple,
    row: 'border-teal-500/30 bg-teal-500/5 hover:bg-teal-500/10',
    chip: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
    iconTone: 'text-teal-600 dark:text-teal-300',
  },
} as const

const PROPOSAL_STYLE = {
  growth: {
    icon: TrendUp,
    row: 'border-sky-500/30 bg-sky-500/5 hover:bg-sky-500/10',
    chip: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    iconTone: 'text-sky-600 dark:text-sky-300',
  },
  habits: {
    icon: ListChecks,
    row: 'border-violet-500/30 bg-violet-500/5 hover:bg-violet-500/10',
    chip: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
    iconTone: 'text-violet-600 dark:text-violet-300',
  },
  quests: {
    icon: Lightbulb,
    row: 'border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/10',
    chip: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    iconTone: 'text-amber-600 dark:text-amber-300',
  },
} as const

/** One inbox row: kind, name and what is waiting; the same row the drawer lists and Home's Waiting block repeats. */
export function InboxItem({ row, phone, selecting, selected, onToggle }: { row: InboxRow; phone?: boolean; selecting?: boolean; selected?: boolean; onToggle?: () => void }) {
  const t = useT()
  const when = useRelativeTime()
  const lang = resolveLanguage(useApp((s) => s.settings.language))
  const style = row.kind === 'proposal' ? PROPOSAL_STYLE[row.what] : KIND_STYLE[row.kind]
  const Icon = style.icon
  const name = row.name || '…'
  const kindLabel = t(row.kind === 'failed' ? 'inbox.kind.failed' : row.kind === 'litopys' ? 'inbox.kind.litopys' : row.kind === 'letter' ? (row.letter.why === 'meanwhile' ? 'inbox.kind.news' : 'inbox.kind.letter') : row.kind === 'proposal' ? (`inbox.kind.${row.what}` as const) : 'inbox.kind.soul')
  const what = row.kind === 'failed' ? row.reason : row.kind === 'litopys' ? t('inbox.lit', { n: row.count }) : row.kind === 'letter' ? row.letter.text : row.kind === 'proposal' ? t('inbox.waitingN', { n: row.count }) : t('inbox.soul', { n: row.count })
  // why the suggestions wait (#184 P5): a line of its own, so a phone can read all of it
  const whyText = row.kind === 'litopys' && row.why ? t('lit.whyWaits', { text: t(whyKey(row.why)) }) : ''
  const at = row.kind === 'failed' ? row.item.at : row.kind === 'soul' ? row.at : row.kind === 'letter' ? row.letter.at : 0
  const worker = row.kind === 'failed' ? workerName(row.item.worker, lang) : ''
  // a letter read in the reader stays until dismissed, calm: no colour, a "Read" mark, no number on the badge
  const read = row.kind === 'letter' && !!row.letter.readAt
  return (
    <li className="flex items-stretch gap-1" data-testid={`inbox-row-${row.kind}`}>
      <button
        type="button"
        onClick={selecting ? onToggle : () => openRow(row)}
        aria-pressed={selecting ? !!selected : undefined}
        aria-label={`${kindLabel}${worker ? `, ${worker}` : ''}: ${name}. ${what}. ${whyText ? `${whyText} ` : ''}${selecting ? t('inbox.select') : t('attn.open')}`}
        className={cn(
          'flex min-w-0 flex-1 items-start gap-3 rounded-lg border px-3 text-left transition-colors',
          read ? 'border-border bg-transparent hover:bg-accent/50' : style.row,
          selected && 'ring-2 ring-primary',
          phone ? 'min-h-14 py-2.5' : 'py-2',
        )}
      >
        {selecting && (
          <span className={cn('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border', selected ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground')} aria-hidden="true">
            {selected && <Check className="size-3.5" weight="bold" />}
          </span>
        )}
        <Icon className={cn('mt-0.5 size-5 shrink-0', read ? 'text-muted-foreground' : style.iconTone)} weight={row.kind === 'failed' ? 'fill' : 'regular'} aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-2">
            <span className={cn('shrink-0 rounded-full px-1.5 text-[10px] font-semibold uppercase leading-4 tracking-wide', style.chip)}>{kindLabel}</span>
            {worker && <span className="min-w-0 truncate text-[11px] text-muted-foreground">{worker}</span>}
            {read && <span className="text-xs text-muted-foreground" data-testid="inbox-letter-read">{t('inbox.letterRead')}</span>}
            {at > 0 && <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{when(at)}</span>}
          </span>
          <span className="truncate text-sm font-medium text-foreground">{name}</span>
          <span className={cn('text-xs', row.kind === 'letter' ? cn('whitespace-pre-line', read ? 'line-clamp-2 text-muted-foreground' : 'line-clamp-4 text-foreground/80') : 'text-muted-foreground', row.kind === 'failed' ? 'line-clamp-2' : row.kind !== 'letter' && 'truncate')}>{what}</span>
          {whyText && <span className="line-clamp-3 text-xs text-muted-foreground" data-testid="inbox-row-why">{whyText}</span>}
        </span>
        {!selecting && <CaretRight className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
      </button>
      {!selecting && row.kind === 'letter' && (
        <button
          type="button"
          onClick={() => { void muteCard(row.letter.characterId, true); toast.info(t('letters.muted', { name })) }}
          aria-label={t('letters.mute', { name })}
          title={t('letters.mute', { name })}
          className={cn('flex shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground', phone ? 'w-11' : 'w-10')}
        >
          <BellSlash className="size-4" aria-hidden="true" />
        </button>
      )}
      {!selecting && (
        <button
          type="button"
          onClick={() => void dismissInboxRows([row])}
          aria-label={`${t('inbox.dismiss')}: ${name}`}
          title={row.kind === 'soul' ? t('inbox.dismissSoul') : row.kind === 'litopys' ? t('inbox.dismissLit') : row.kind === 'letter' ? t('inbox.dismissLetter') : t('inbox.dismiss')}
          className={cn('flex shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground', phone ? 'w-11' : 'w-10')}
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </li>
  )
}

/** The current version's notes: the tips that came with it, as the in-app guide has them. */
function useNewTips() {
  return useMemo(() => TIPS.filter((tip) => tip.since === APP_VERSION), [])
}

function NewList() {
  const t = useT()
  const tips = useNewTips()
  const lang = resolveLanguage(useApp((s) => s.settings.language))
  return (
    <ul className="flex flex-col gap-2" data-testid="inbox-new">
      <li className="px-0.5 text-xs text-muted-foreground">{t('inbox.newIn', { v: APP_VERSION })}</li>
      {tips.map((tip) => (
        <li key={tip.id} className="rounded-lg border border-border bg-card px-3 py-2">
          <div className="text-sm font-medium text-foreground">{tipText(tip.title, lang)}</div>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{tipText(tip.body, lang)}</p>
        </li>
      ))}
    </ul>
  )
}

/** The filter chips: only the kinds that have something (plus All and What's new). Hidden when there is one choice. */
function FilterChips({ counts, hasNew, value, onChange, phone }: {
  counts: Record<'failed' | 'litopys' | 'soul' | 'letter' | 'proposal', number>
  hasNew: boolean
  value: InboxFilter
  onChange: (f: InboxFilter) => void
  phone?: boolean
}) {
  const t = useT()
  const chips: { key: InboxFilter; label: string; n?: number }[] = [{ key: 'all', label: t('inbox.filter.all') }]
  if (counts.failed) chips.push({ key: 'failed', label: t('inbox.filter.failed'), n: counts.failed })
  if (counts.litopys) chips.push({ key: 'litopys', label: t('inbox.filter.litopys'), n: counts.litopys })
  if (counts.soul) chips.push({ key: 'soul', label: t('inbox.filter.soul'), n: counts.soul })
  if (counts.proposal) chips.push({ key: 'proposal', label: t('inbox.filter.proposal'), n: counts.proposal })
  if (counts.letter) chips.push({ key: 'letter', label: t('inbox.filter.letter'), n: counts.letter })
  if (hasNew) chips.push({ key: 'new', label: t('inbox.filter.new') })
  if (chips.length < 2) return null
  return (
    <div role="group" aria-label={t('inbox.filterLabel')} className="flex flex-wrap gap-1" data-testid="inbox-filters">
      {chips.map((c) => {
        const on = value === c.key
        return (
          <button
            key={c.key}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(c.key)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors',
              phone ? 'h-10' : 'h-8',
              on
                ? c.key === 'failed' ? 'border-destructive bg-destructive text-destructive-foreground' : 'border-primary bg-primary text-primary-foreground'
                : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            {c.label}
            {c.n !== undefined && <span className={cn('tabular-nums', on ? 'opacity-90' : c.key === 'failed' ? 'text-destructive' : 'text-foreground')}>{c.n}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** The body of the drawer: chips, then the rows of the chosen kind. */
function InboxBody({ phone }: { phone?: boolean }) {
  const t = useT()
  const { rows } = useInboxRows()
  const filter = useInbox((s) => s.filter)
  const setFilter = useInbox((s) => s.setFilter)
  const hasNew = useNewTips().length > 0
  const counts = {
    failed: rows.filter((r) => r.kind === 'failed').length,
    litopys: rows.filter((r) => r.kind === 'litopys').length,
    soul: rows.filter((r) => r.kind === 'soul').length,
    letter: rows.filter((r) => r.kind === 'letter').length,
    proposal: rows.filter((r) => r.kind === 'proposal').length,
  }
  // a chip that emptied (the failure cleared, the last suggestion was settled) falls back to All
  const active: InboxFilter = filter === 'all' || filter === 'new' ? (filter === 'new' && !hasNew ? 'all' : filter) : counts[filter] > 0 ? filter : 'all'
  const shown = active === 'all' ? rows : rows.filter((r) => r.kind === active)
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [sure, setSure] = useState(false)
  // only rows still shown count: a row that was dismissed, or sits under another chip, drops out
  const chosen = shown.filter((r) => picked.has(r.key))
  const toggle = (key: string) => {
    setSure(false)
    setPicked((p) => {
      const n = new Set(p)
      if (n.has(key)) n.delete(key)
      else n.add(key)
      return n
    })
  }
  const endSelecting = () => { setSelecting(false); setPicked(new Set()); setSure(false) }
  const dismissChosen = () => {
    // Soul reviews are deleted in the engine, so that one asks twice
    if (chosen.some((r) => r.kind === 'soul') && !sure) { setSure(true); return }
    void dismissInboxRows(chosen)
    endSelecting()
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="px-4">
        <FilterChips counts={counts} hasNew={hasNew} value={active} onChange={(f) => { setSure(false); setFilter(f) }} phone={phone} />
      </div>
      {active === 'all' && <LettersOffer className="mx-4" />}
      {active !== 'new' && shown.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-4" data-testid="inbox-tools">
          {!selecting ? (
            <button type="button" onClick={() => setSelecting(true)} className={cn('ml-auto rounded-md border border-border px-2.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground', phone ? 'h-10' : 'h-8')}>
              {t('inbox.select')}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => { setSure(false); setPicked(chosen.length === shown.length ? new Set() : new Set(shown.map((r) => r.key))) }}
                className={cn('rounded-md border border-border px-2.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground', phone ? 'h-10' : 'h-8')}
              >
                {chosen.length === shown.length ? t('inbox.selectNone') : t('inbox.selectAll')}
              </button>
              <span className="text-xs text-muted-foreground" aria-live="polite">{t('inbox.selected', { n: chosen.length })}</span>
              <button
                type="button"
                disabled={!chosen.length}
                onClick={dismissChosen}
                className={cn('ml-auto rounded-md border px-2.5 text-xs font-medium disabled:opacity-40', sure ? 'border-destructive bg-destructive text-destructive-foreground' : 'border-border text-foreground hover:bg-accent', phone ? 'h-10' : 'h-8')}
              >
                {sure ? t('inbox.dismissSure', { n: chosen.length }) : t('inbox.dismissN', { n: chosen.length })}
              </button>
              <button type="button" onClick={endSelecting} className={cn('rounded-md px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground', phone ? 'h-10' : 'h-8')}>
                {t('inbox.selectDone')}
              </button>
            </>
          )}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3" data-testid="inbox-scroll">
        {active === 'new' ? (
          <NewList />
        ) : !shown.length ? (
          <Empty className="p-4">
            <EmptyHeader>
              <EmptyMedia variant="icon"><BellSimple aria-hidden="true" /></EmptyMedia>
              <EmptyTitle>{t('inbox.empty')}</EmptyTitle>
              <EmptyDescription>{t('inbox.emptyHint')}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="flex flex-col gap-1.5" data-testid="inbox-list">
            {shown.map((row) => <InboxItem key={row.key} row={row} phone={phone} selecting={selecting} selected={picked.has(row.key)} onToggle={() => toggle(row.key)} />)}
          </ul>
        )}
      </div>
    </div>
  )
}

/**
 * The inbox ("Waiting on you", #55) as a drawer. Desktop: a side sheet that comes out of the rail
 * (the rail stays live, like a section drawer); phones: a full-height sheet. One open flag serves both.
 */
export function InboxDrawer() {
  const t = useT()
  const open = useInbox((s) => s.open)
  const setOpen = useInbox((s) => s.setOpen)
  const isDesktop = useIsDesktop()
  const roomy = useIsWideRail()
  const collapsed = useApp((s) => s.railCollapsed)
  const wide = roomy && !collapsed
  const { total, failures } = useInboxBadge()
  // moving to another section closes it: the page you asked for is the one to see
  const view = useApp((s) => s.view)
  const drawer = useApp((s) => s.drawer)
  const first = useRef(true)
  const prev = useRef({ view, drawer })
  useEffect(() => {
    const was = prev.current
    prev.current = { view, drawer }
    if (first.current) { first.current = false; return }
    if (inboxClosesOn(was, { view, drawer })) useInbox.getState().setOpen(false)
  }, [view, drawer])
  const railOffset = wide ? 'left-[206px]' : 'left-12'
  return (
    <Sheet modal={!isDesktop} disablePointerDismissal={isDesktop} open={open} onOpenChange={setOpen}>
      <SheetContent
        side={isDesktop ? 'left' : 'bottom'}
        aria-label={t('inbox.title')}
        overlayClassName={isDesktop ? cn('bg-black/30', railOffset) : undefined}
        onOverlayClick={isDesktop ? () => setOpen(false) : undefined}
        className={cn(
          'gap-0',
          isDesktop
            ? cn('data-[side=left]:w-[min(420px,calc(100vw-60px))] data-[side=left]:border-r-2 data-[side=left]:border-primary data-[side=left]:sm:max-w-none', wide ? 'data-[side=left]:left-[206px]' : 'data-[side=left]:left-12')
            : 'data-[side=bottom]:h-dvh data-[side=bottom]:max-h-none data-[side=bottom]:border-t-0 pb-[env(safe-area-inset-bottom)]',
        )}
      >
        <SheetHeader className="flex-row items-center gap-2 border-b border-border pr-12">
          <SheetTitle className="font-heading text-[17px]">{t('inbox.title')}</SheetTitle>
          <NeedsYouBadge count={total} failed={failures > 0} />
          <SheetDescription className="sr-only">{t('inbox.emptyHint')}</SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col pt-3">
          {open && <InboxBody phone={!isDesktop} />}
        </div>
      </SheetContent>
    </Sheet>
  )
}
