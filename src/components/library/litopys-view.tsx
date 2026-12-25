import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { NewChatPicker } from '@/components/chats/new-chat-picker'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowsClockwise, CaretRight, GearSix, Graph, Scroll, Plus } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { MemorySummarySection } from '@/components/settings/memory-summary-section'
import { useApp } from '@/lib/store'
import { useGuidePlace } from '@/components/guide/place'
import { ScrollArea } from '@/components/ui/scroll-area'
import { MasterDetail } from '@/components/shell/master-detail'
import { PaneTitle, SectionPage } from '@/components/shell/section-page'
import { useRelativeTime, useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'
import { setLitCounts, setLooking } from '@/lib/attention'
import { useIsDesktop } from '@/hooks/use-mobile'
import { NeedsYouBadge } from '@/components/shell/needs-you-badge'
import { distinctName, fetchLitChats, type LitChat, type LitChatItem } from './litopys-api'
import { LedgerChat } from './ledger'
import { WorkerDot } from './worker-dot'
import { ChatsMap } from './chats-map'
import { ArcsOfferNotice } from './arcs-offer'

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * The Library section (section id `litopys`, so the rail position stays): what Litopys keeps per
 * chat. Left, the chats with the worker's state; right, the chosen chat's Ledger, where chapters,
 * facts and proposals are edited. Overview shows the same record as a story.
 */
export function LitopysView() {
  const t = useT()
  const [items, setItems] = useState<LitChatItem[] | null>(null)
  const [listError, setListError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [tick, setTick] = useState(0)
  const [mode, setModeState] = useState<Mode>(readMode)
  // the map of chats takes the detail pane until a chat is picked on it
  const [showMap, setShowMap] = useState(false)
  // Litopys' settings live here, with the record they shape; Settings > Memory sends people here
  const [settingsOpen, setSettingsOpen] = useState(() => useApp.getState().litopysSettings)
  useEffect(() => { if (useApp.getState().litopysSettings) useApp.setState({ litopysSettings: false }) }, [])
  // picking Overview or Ledger shows that view of the chat: the map gives way
  const setMode = (m: Mode) => {
    setModeState(m)
    setShowMap(false)
    try {
      localStorage.setItem(MODE_KEY, m)
    } catch {
      // the choice is only a convenience
    }
  }

  useEffect(() => {
    let live = true
    const load = () =>
      fetchLitChats()
        .then((r) => {
          if (!live) return
          setItems(r.items)
          setListError('')
          setSelectedId((cur) => cur ?? r.items.find((x) => x.hasData)?.id ?? r.items[0]?.id ?? null)
        })
        .catch((e: unknown) => {
          if (live) setListError(errorText(e))
        })
    void load()
    // the dots follow the worker
    const id = setInterval(() => {
      if (!document.hidden) void load()
    }, 15_000)
    return () => {
      live = false
      clearInterval(id)
    }
  }, [tick])

  const refresh = useCallback(() => setTick((n) => n + 1), [])
  const select = (id: string) => {
    setSelectedId(id)
    setShowMap(false)
    setDetailOpen(true)
  }
  // the map button toggles; closed, the pane goes back to the selected chat
  const toggleMap = () => {
    if (showMap) {
      setShowMap(false)
      return
    }
    setShowMap(true)
    setDetailOpen(true)
  }
  // an edit in the Ledger shows in the chat list at once, not at the next poll
  const syncItem = useCallback((c: LitChat) => {
    setItems((cur) =>
      cur?.map((x) =>
        x.id === c.chatId
          ? {
              ...x,
              chapters: c.chapters.length,
              facts: c.facts.filter((f) => f.status === 'active').length,
              proposals: c.proposals.filter((p) => p.status === 'pending').length,
              worker: c.worker ?? x.worker,
            }
          : x,
      ) ?? cur,
    )
  }, [])
  const withData = items ? items.filter((x) => x.hasData).length : undefined
  // the rail badge follows the list the Library already polls (and every Accept / Reject here)
  const attentionOn = useApp((s) => s.settings.attention?.litopys !== false)
  useEffect(() => { if (items) setLitCounts(items, attentionOn) }, [items, attentionOn])
  // "Open" on a needs-you toast: that chat's Overview, where its proposals are
  const focusChat = useApp((s) => s.focusLibraryChatId)
  // the "earned a habit" toast: the tabs (Ledger) hold the Habits tab, the Overview does not
  const wantsTab = useApp((s) => s.ledgerTabRequest)
  const wantsRef = useRef(wantsTab)
  wantsRef.current = wantsTab
  useEffect(() => { if (wantsTab) setModeState('ledger') }, [wantsTab])
  useEffect(() => {
    if (!focusChat) return
    useApp.setState({ focusLibraryChatId: null })
    if (!wantsRef.current) setMode('overview')
    select(focusChat)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusChat])
  useGuidePlace('litopys', !!items && items.length > 0)
  const current = items?.find((x) => x.id === selectedId)
  const isDesktop = useIsDesktop()
  useEffect(() => {
    setLooking('litopys', selectedId && (isDesktop || detailOpen) ? selectedId : null)
    return () => setLooking('litopys', null)
  }, [selectedId, detailOpen, isDesktop])

  return (
    <SectionPage section="litopys" count={withData} hideOnPhone={detailOpen && !!selectedId}>
      <MasterDetail layoutId="litopys"
        detailOpen={detailOpen && (!!selectedId || showMap)}
        onBack={() => setDetailOpen(false)}
        detailTitle={showMap ? t('lit.map.title') : current?.title}
        masterWidth="w-72"
        master={<ChatPicker items={items} error={listError} selectedId={selectedId} onSelect={showMap ? setSelectedId : select} onRefresh={refresh} mode={mode} onMode={setMode} onMap={toggleMap} mapOpen={showMap} onSettings={() => setSettingsOpen(true)} />}
        detail={
          showMap ? (
            <div className="min-h-0 flex-1 overflow-y-auto p-3 md:p-5">
              <ChatsMap items={items ?? []} chatId={selectedId} onFocus={setSelectedId} onOpen={select} onLinked={refresh} />
            </div>
          ) : items && items.length === 0 ? (
            <NoChats />
          ) : selectedId ? (
            <LedgerChat chatId={selectedId} refreshKey={tick} onLoaded={syncItem} mode={mode} />
          ) : (
            <div className="flex flex-1 items-center justify-center p-4 text-sm text-muted-foreground">
              {items === null ? '…' : t('lit.pick')}
            </div>
          )
        }
      />
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-h-[90dvh] grid-cols-1 overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t('lit.settingsTitle')}</DialogTitle>
          </DialogHeader>
          <MemorySummarySection inDialog />
        </DialogContent>
      </Dialog>
    </SectionPage>
  )
}

/** Nothing to keep a record of yet: say it once, with the way to the first chat. */
function NoChats() {
  const t = useT()
  const [picking, setPicking] = useState(false)
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><Scroll aria-hidden="true" /></EmptyMedia>
        <EmptyTitle>{t('lit.noChats')}</EmptyTitle>
      </EmptyHeader>
      <Button className="h-10" onClick={() => setPicking(true)}><Plus weight="bold" aria-hidden="true" />{t('home.newChat')}</Button>
      <NewChatPicker open={picking} onOpenChange={setPicking} />
    </Empty>
  )
}

type Mode = 'overview' | 'ledger'
const MODE_KEY = 'rp.libraryMode'
function readMode(): Mode {
  try {
    return localStorage.getItem(MODE_KEY) === 'ledger' ? 'ledger' : 'overview'
  } catch {
    return 'overview'
  }
}

/** Overview (the story: timeline and characters) | Ledger (the tables). Both edit the same record. */
function ModeSwitch({ mode, onMode }: { mode: Mode; onMode: (m: Mode) => void }) {
  const t = useT()
  const item = (m: Mode, label: string) => (
    <button
      type="button"
      aria-pressed={mode === m}
      data-testid={`mode-${m}`}
      onClick={() => onMode(m)}
      className={cn('min-h-8 flex-1 rounded px-2', mode === m ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground')}
    >
      {label}
    </button>
  )
  return (
    <div data-guide="lit.mode" className="flex gap-1 rounded-md bg-muted p-0.5 text-xs" role="group" aria-label={t('lit.mode')}>
      {item('overview', t('lit.mode.overview'))}
      {item('ledger', t('lit.mode.ledger'))}
    </div>
  )
}

function ChatPicker({
  items,
  error,
  selectedId,
  onSelect,
  onRefresh,
  mode,
  onMode,
  onMap,
  mapOpen,
  onSettings,
}: {
  mode: Mode
  onMode: (m: Mode) => void
  onMap: () => void
  mapOpen: boolean
  onSettings: () => void
  items: LitChatItem[] | null
  error: string
  selectedId: string | null
  onSelect: (id: string) => void
  onRefresh: () => void
}) {
  const t = useT()
  const rel = useRelativeTime()
  return (
    <aside data-guide="lit.chats" className="flex h-full min-h-0 flex-col" aria-label={t('lit.chat')}>
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <PaneTitle section="litopys" icon={<Scroll className="size-4 text-primary" aria-hidden="true" />} />
        <Button variant="ghost" size="sm" className={cn('ml-auto size-9 p-0 md:size-7', mapOpen && 'bg-accent')} onClick={onMap} aria-label={t('lit.map.open')} title={t('lit.map.open')} aria-pressed={mapOpen} data-testid="map-open" data-guide="lit.map">
          <Graph className="size-4" aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="sm" className="size-9 p-0 md:size-7" onClick={onRefresh} aria-label={t('lit.refresh')}>
          <ArrowsClockwise className="size-4" aria-hidden="true" />
        </Button>
        <Button data-guide="lit.settings" variant="ghost" size="sm" className="size-9 p-0 md:size-7" onClick={onSettings} aria-label={t('lit.settings.open')} title={t('lit.settings.open')}>
          <GearSix className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-col gap-2 border-b border-border px-3 py-2">
        <ModeSwitch mode={mode} onMode={onMode} />
        <p className="text-caption text-muted-foreground">{t('lit.hint')}</p>
        <ArcsOfferNotice />
      </div>
      <ScrollArea className="min-h-0 flex-1">
        {error && <p className="p-3 text-xs text-destructive">{t('lit.loadError', { error })}</p>}
        {/* on a phone the list is the whole screen; on desktop the pane beside it says it */}
        {items && items.length === 0 && !error && <div className="md:hidden"><NoChats /></div>}
        <ul className="flex flex-col p-1.5">
          {(items ?? []).map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onSelect(c.id)}
                aria-current={c.id === selectedId ? 'true' : undefined}
                data-testid="ledger-chat"
                className={cn(
                  'relative flex min-h-11 w-full flex-col justify-center gap-0.5 rounded-md px-2 py-1.5 text-left text-sm max-md:min-h-12 max-md:pr-7',
                  c.id === selectedId ? 'bg-accent' : 'hover:bg-accent/50',
                  !c.hasData && 'opacity-60',
                )}
              >
                <span className="flex min-w-0 items-center gap-1.5 font-medium">
                  {c.hasData && <WorkerDot worker={c.worker} className="shrink-0" />}
                  <span className="min-w-0 truncate">{c.title}</span>
                  <NeedsYouBadge count={c.proposals} className="ml-auto shrink-0" />
                </span>
                <span className="truncate text-caption text-muted-foreground">
                  {distinctName(c.title, c.name) ? `${distinctName(c.title, c.name)} · ` : ''}
                  {c.hasData ? t('lit.counts', { chapters: c.chapters, facts: c.facts, proposals: c.proposals }) : t('lit.noData')}
                </span>
                {c.updatedAt > 0 && <span className="text-caption text-muted-foreground">{rel(c.updatedAt)}</span>}
                <CaretRight className="absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground md:hidden" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </ScrollArea>
    </aside>
  )
}
