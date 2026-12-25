import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, BookOpenText, CaretRight, GearSix, Image, MapPin } from '@phosphor-icons/react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { PHONE_FULL, WorldTask } from './world-task'
import { MeanwhileTask } from './meanwhile-window'
import { MasterDetail } from '@/components/shell/master-detail'
import { SectionPage, PaneTitle } from '@/components/shell/section-page'
import { useRelativeTime, useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'
import type { MsgKey } from '@/lib/i18n'
import { useApp } from '@/lib/store'
import { setLooking } from '@/lib/attention'
import { useIsDesktop } from '@/hooks/use-mobile'
import { listWorldChats, useWorldLive, type WorldChat, type WorldRecord } from '@/lib/world'
import { formatK, LevelChip, type OpenWorldSettings } from '@/components/world/world-common'
import { WorldControls } from '@/components/world/world-controls'
import { WorldBackgrounds } from '@/components/world/world-backgrounds'
import { WORLD_TAB_KEY, takeWorldTab, useWorldTop, writeWorldTop, type WorldTop } from '@/lib/world-nav'
import { WorldRuns } from '@/components/world/world-runs'
import { WorldRecords } from '@/components/world/world-records'
import { WorldPlaces } from '@/components/world/world-places'
import { WorldStart } from '@/components/world/world-start'
import { NEW_WORLD } from '@/lib/world-nav'
import { refreshSavedWorlds, useSavedWorlds, WorldList } from '@/components/world/world-library'
import { WorldDetail } from '@/components/world/world-detail'
import { BuildingWorldPanel, NewWorldSetup } from '@/components/world/world-start'
import { NewWorldChatDialog, type WorldSource } from '@/components/world/world-new-chat'
import { NEW_PROFILE, NewProfileEditor, ProfileEditor, ProfileList, useFocusedProfile } from '@/components/world/world-profiles'
import { useConfirm } from '@/components/ui/confirm'
import { refreshWorldProfiles, useWorldProfiles } from '@/lib/world-profiles'
import { MEMORY_ID, MemoryView, WaitingDot, useMemoryOverview } from '@/components/world/world-memory'
import { WorldSettingsDialog } from '@/components/world/world-settings'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

const TAB_KEY = WORLD_TAB_KEY

const WIDE = 'sm:max-w-4xl ' + PHONE_FULL
type Tab = 'overview' | 'places' | 'records' | 'start' | 'backgrounds' | 'runs'
const isTab = (v: string | null): v is Tab => v === 'overview' || v === 'places' || v === 'records' || v === 'start' || v === 'backgrounds' || v === 'runs'

function readTab(): Tab {
  try {
    const v = sessionStorage.getItem(TAB_KEY)
    return isTab(v) && v !== 'start' && v !== 'runs' ? v : 'overview'
  } catch {
    return 'overview'
  }
}

function saveTab(v: Tab) {
  try {
    sessionStorage.setItem(TAB_KEY, v)
  } catch {
    // storage is optional
  }
}

type ChatListProps = {
  items: WorldChat[] | null | 'missing'
  listError: string
  selectedId: string | null
  onSelect: (id: string) => void
  /** the chat open now: always in the list, even with the DM off there */
  currentId: string | null
}

// shared with the rail, whose DM item opens this tab (#183)
type Top = WorldTop

/** The left pane's head: the section title, World settings, and the switch Chats | Worlds | DM (a dot on DM when a proposal waits). */
function PaneHeader({ top, onTop, onOpenSettings, waiting }: { top: Top; onTop: (v: Top) => void; onOpenSettings: () => void; waiting: boolean }) {
  const t = useT()
  const titles: Record<Top, MsgKey> = { chats: 'nav.chatWorlds', worlds: 'nav.worlds', dm: 'nav.gameMaster' }
  const descriptions: Record<Top, MsgKey> = { chats: 'nav.hub.chat-worlds', worlds: 'nav.hub.worlds', dm: 'nav.hub.dm' }
  return (
    <div className="flex flex-col gap-2 border-b border-border px-3 py-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <PaneTitle section="world" title={t(titles[top])} />
          <p className="text-xs leading-4 text-muted-foreground">{t(descriptions[top])}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto size-9 p-0 md:size-7"
          onClick={onOpenSettings}
          aria-label={t('world.settings.open')}
          title={t('world.settings.open')}
        >
          <GearSix className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs" aria-label={t('nav.world')}>
        {(['chats', 'worlds', 'dm'] as const).filter((destination) => destination !== top).map((destination) => (
          <button key={destination} type="button" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" onClick={() => onTop(destination)}>
            {t(titles[destination])}{destination === 'dm' && waiting && <WaitingDot />}
          </button>
        ))}
      </div>
    </div>
  )
}

function NoWorldChats({ className }: { className?: string }) {
  const t = useT()
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 p-6 text-center', className)}>
      <p className="max-w-sm text-sm text-muted-foreground">{t('world.list.empty')}</p>
      <Button className="max-md:h-10" onClick={() => useApp.getState().setView('chats')}>
        {t('world.list.toChats')}
      </Button>
    </div>
  )
}

/** The Worlds tab before the first saved world: what goes here and the button that makes one. */
function NoWorlds({ className, loading, onNew }: { className?: string; loading: boolean; onNew: () => void }) {
  const t = useT()
  if (loading) return <div className={cn('flex items-center justify-center p-4 text-sm text-muted-foreground', className)}>{t('chats.panel.loading')}</div>
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 p-6 text-center', className)} data-testid="no-worlds">
      <p className="max-w-sm text-sm text-muted-foreground">{t('world.lib.what')}</p>
      <Button size="lg" onClick={onNew}>{t('world.new.button')}</Button>
    </div>
  )
}

function ChatList({ items, listError, selectedId, onSelect, currentId }: ChatListProps) {
  const t = useT()
  const rel = useRelativeTime()
  const chats = useApp((s) => s.chats)
  // the server lists only chats with a DM or records: add the open chat and the one asked for
  const extra = Array.isArray(items)
    ? [...new Set([currentId, selectedId])].flatMap((id) => {
        const chat = id && !items.some((c) => c.chatId === id) ? chats.find((c) => c.id === id) : undefined
        return chat ? [chat] : []
      })
    : []
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ScrollArea className="min-h-0 flex-1">
        {listError && <p className="p-3 text-xs text-destructive">{t('world.list.loadError', { error: listError })}</p>}
        {items === 'missing' && <p className="p-3 text-xs text-muted-foreground">{t('world.missing')}</p>}
        {/* on a phone the list is the whole screen; on desktop the pane beside it says it */}
        {Array.isArray(items) && items.length === 0 && !listError && !extra.length && <NoWorldChats className="md:hidden" />}
        {Array.isArray(items) && items.length === 0 && !listError && extra.length > 0 && <p className="px-4 pt-4 text-sm text-muted-foreground">{t('world.list.offEverywhere')}</p>}
        <ul className="flex flex-col p-1.5">
          {extra.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onSelect(c.id)}
                aria-current={c.id === selectedId ? 'true' : undefined}
                data-testid="world-chat-off"
                className={cn('relative flex min-h-12 w-full flex-col justify-center gap-0.5 rounded-md px-2 py-1.5 text-left text-sm max-md:pr-7', c.id === selectedId ? 'bg-accent' : 'hover:bg-accent/50')}
              >
                <span className="flex min-w-0 items-center gap-1.5 font-medium">
                  <span className="min-w-0 truncate">{c.title}</span>
                  {c.id === currentId && <Badge variant="outline" className="ml-auto">{t('world.list.current')}</Badge>}
                </span>
                <span className="truncate text-xs text-muted-foreground">{t('world.list.off')}</span>
                <CaretRight className="absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground md:hidden" aria-hidden="true" />
              </button>
            </li>
          ))}
          {Array.isArray(items) &&
            items.map((c) => {
              const failed = !!c.error
              return (
                <li key={c.chatId}>
                  <button
                    type="button"
                    onClick={() => onSelect(c.chatId)}
                    aria-current={c.chatId === selectedId ? 'true' : undefined}
                    data-testid="world-chat"
                    className={cn(
                      'relative flex min-h-12 w-full flex-col justify-center gap-0.5 rounded-md px-2 py-1.5 text-left text-sm max-md:pr-7',
                      c.chatId === selectedId ? 'bg-accent' : 'hover:bg-accent/50',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5 font-medium">
                      {failed && <span role="img" aria-label={t('world.list.failed')} className="size-2 shrink-0 rounded-full bg-destructive" />}
                      <span className="min-w-0 truncate">{c.title || c.cards.join(', ')}</span>
                      {c.chatId === currentId && <Badge variant="outline" className="ml-auto">{t('world.list.current')}</Badge>}
                      <LevelChip level={c.level} className={c.chatId === currentId ? '' : 'ml-auto'} />
                    </span>
                    <span className={cn('truncate text-caption', failed ? 'text-destructive' : 'text-muted-foreground')}>
                      {t('world.list.counts', { n: c.records, f: c.fronts })}
                      {' · '}
                      {failed ? t('world.list.failed') : c.lastRunAt ? t('world.list.ran', { when: rel(c.lastRunAt) }) : t('world.list.never')}
                    </span>
                    {c.usage.runs > 0 && (
                      <span className="truncate text-caption text-muted-foreground">
                        {t('world.list.tokens', { tokens: formatK(c.usage.input + c.usage.output) })}
                      </span>
                    )}
                    <CaretRight className="absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground md:hidden" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
        </ul>
      </ScrollArea>
    </div>
  )
}

type ChatDetailProps = {
  chatId: string
  items: WorldChat[] | null | 'missing'
  tab: Tab
  onTabChange: (tab: Tab) => void
  onOpenSettings: OpenWorldSettings
}

function ChatDetail({ chatId, items, tab, onTabChange, onOpenSettings }: ChatDetailProps) {
  const t = useT()
  const [actionDialog, setActionDialog] = useState<'start' | 'runs' | null>(null)
  const chat = Array.isArray(items) ? items.find((c) => c.chatId === chatId) : undefined
  // a chat with the DM off and no records is not in the list, but a sheet can send you to it
  const storeTitle = useApp((s) => s.chats.find((c) => c.id === chatId)?.title)
  // a row of Places opens its record in Records, with the records already read
  const [openRec, setOpenRec] = useState<{ records: WorldRecord[]; editId?: string; add?: 'place' | 'thing' } | undefined>(undefined)
  const toRecords = (o: { records: WorldRecord[]; editId?: string; add?: 'place' | 'thing' }) => { setOpenRec(o); onTabChange('records') }
  // 'overview' is the page itself; the other parts are the popups of their tiles
  const part = (name: Tab) => ({
    open: tab === name,
    onOpenChange: (open: boolean) => { setOpenRec(undefined); onTabChange(open ? name : 'overview') },
  })
  useEffect(() => {
    if (tab === 'start' || tab === 'runs') {
      setActionDialog(tab)
      onTabChange('overview')
    }
  }, [tab, onTabChange])
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-border p-3 md:p-5">
        <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <h2 className="truncate font-heading text-xl max-md:sr-only">{chat?.title || storeTitle || ''}</h2>
            {chat && chat.cards.length > 0 && chat.cards.join(', ') !== (chat.title || storeTitle) && <p className="truncate text-sm text-muted-foreground">{chat.cards.join(', ')}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setActionDialog('start')}>{t('world.action.build')}</Button>
            <Button variant="outline" size="sm" onClick={() => setActionDialog('runs')}>{t('world.action.runs')}</Button>
            <Button variant="outline" onClick={() => useApp.getState().openChat(chatId)} className="self-start max-md:h-10">
              {t('world.openChat')}
            </Button>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4" data-testid="world-parts">
          <WorldTask testid="world-tab-places" title={t('world.tab.places')} summary={t('world.part.places')} icon={MapPin} tone="teal" showTitle className={WIDE} {...part('places')}>
            <WorldPlaces key={chatId} wref={{ chatId }} onOpenBackgrounds={() => onTabChange('backgrounds')} onOpenRecord={(r, all) => toRecords({ records: all, editId: r.id })} onAdd={(kind, all) => toRecords({ records: all, add: kind })} />
          </WorldTask>
          <WorldTask testid="world-tab-records" title={t('world.tab.records')} summary={t('world.part.book')} icon={BookOpenText} tone="emerald" showTitle className={WIDE} {...part('records')}>
            <WorldRecords key={`${chatId}:${openRec?.editId ?? ''}${openRec?.add ?? ''}`} wref={{ chatId }} initial={openRec} />
          </WorldTask>
          <WorldTask testid="world-tab-backgrounds" title={t('world.tab.backgrounds')} summary={t('world.part.backgrounds')} icon={Image} tone="pink" showTitle className={WIDE} {...part('backgrounds')}>
            <WorldBackgrounds key={chatId} wref={{ chatId }} worldName={chat?.title || storeTitle || ''} onOpenSettings={onOpenSettings} />
          </WorldTask>
          <MeanwhileTask chatId={chatId} className={WIDE} />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 md:p-5">
        <WorldControls key={chatId} chatId={chatId} where="hub" wide onOpenSettings={onOpenSettings} />
      </div>
      <Dialog open={actionDialog === 'start'} onOpenChange={(open) => { if (!open) setActionDialog(null) }}>
        <DialogContent className="max-h-[calc(var(--vvh,100dvh)-1rem)] max-w-[calc(100vw-1rem)] overflow-y-auto sm:max-w-3xl">
          <DialogTitle>{t('world.action.build')}</DialogTitle>
          <WorldStart key={chatId} chatId={chatId} onOpenSettings={onOpenSettings} onAccepted={() => { onTabChange('records'); setActionDialog(null) }} />
        </DialogContent>
      </Dialog>
      <Dialog open={actionDialog === 'runs'} onOpenChange={(open) => { if (!open) setActionDialog(null) }}>
        <DialogContent className="max-h-[calc(var(--vvh,100dvh)-1rem)] max-w-[calc(100vw-1rem)] overflow-y-auto sm:max-w-3xl">
          <DialogTitle>{t('world.action.runs')}</DialogTitle>
          <WorldRuns key={chatId} chatId={chatId} />
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function WorldView() {
  const t = useT()
  const [items, setItems] = useState<WorldChat[] | null | 'missing'>(null)
  const [listError, setListError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsFocus, setSettingsFocus] = useState<'build' | null>(null)
  /** 'build': from the links next to a world build, the dialog scrolls to the Build model row */
  const openSettings: OpenWorldSettings = (focus) => {
    setSettingsFocus(focus === 'build' ? 'build' : null)
    setSettingsOpen(true)
  }
  const [tab, setTab] = useState<Tab>(readTab)
  const top = useWorldTop()
  const setTop = writeWorldTop
  const [profileId, setProfileId] = useState<string | null>(null)
  const [profileReturnTop, setProfileReturnTop] = useState<Top | null>(null)
  // the chat the Memory view is read for: the one asked for, else the chat open in the Chats tab
  const [memoryPick, setMemoryPick] = useState<string | null>(null)
  const memoryChat = memoryPick ?? selectedId
  const [worldId, setWorldId] = useState<string | null>(null)
  const [newChatFor, setNewChatFor] = useState<{ source: WorldSource; charId: string | null; personaId?: string | null } | null>(null)
  const saved = useSavedWorlds((s) => s.list)
  const building = useSavedWorlds((s) => s.building)
  const focusWorld = useApp((s) => s.focusWorldWorldId)
  const profiles = useWorldProfiles((s) => s.list)
  const memory = useMemoryOverview()
  const [confirm, confirmDialog] = useConfirm()
  const dirtyRef = useRef(false)
  const onDirty = useCallback((d: boolean) => { dirtyRef.current = d }, [])
  // unsaved profile text: ask before anything that would drop it
  const guard = async (go: () => void) => {
    if (dirtyRef.current && !(await confirm({ title: t('world.prof.leaveTitle'), description: t('world.prof.leaveWarn'), actionLabel: t('world.prof.leaveGo'), destructive: false }))) return
    dirtyRef.current = false
    go()
  }
  const [tick, setTick] = useState(0)
  const chats = useApp((s) => s.chats)
  const activeChatId = useApp((s) => s.activeChatId)
  const libraryCharacter = (chatId: string | undefined) => (chatId ? chats.find((c) => c.id === chatId)?.characterId ?? null : null)
  const focusChat = useApp((s) => s.focusWorldChatId)
  const liveViews = useWorldLive((s) => s.views)
  // tell the failure toast which chat is on screen (no toast about a chat you are looking at)
  const isDesktop = useIsDesktop()
  useEffect(() => {
    setLooking('world', selectedId && (isDesktop || detailOpen) ? selectedId : null)
    return () => setLooking('world', null)
  }, [selectedId, detailOpen, isDesktop])

  const current = Array.isArray(items) ? items.find((c) => c.chatId === selectedId) : undefined
  const count = Array.isArray(items) ? items.length : undefined
  const storeTitle = useApp((s) => s.chats.find((c) => c.id === selectedId)?.title)

  useEffect(() => {
    if (!focusChat) return
    useApp.setState({ focusWorldChatId: null })
    setTop('chats')
    setSelectedId(focusChat)
    setDetailOpen(true)
    // a link (the chat's Display sheet) may ask for another tab, once
    const asked = takeWorldTab() ?? 'overview'
    setTab(asked)
    saveTab(asked)
  }, [focusChat])

  useEffect(() => {
    let live = true
    const load = () => {
      listWorldChats()
        .then((chats) => {
          if (!live) return
          if (chats === null) {
            setItems('missing')
            return
          }
          setItems(chats)
          setListError('')
          setSelectedId((cur) => {
            if (cur) return cur
            const firstOn = chats.find((c) => c.level !== 'off')
            return firstOn?.chatId ?? chats[0]?.chatId ?? null
          })
        })
        .catch((e: unknown) => {
          if (!live) return
          setListError(e instanceof Error ? e.message : String(e))
        })
    }
    void load()
    const id = setInterval(() => {
      if (!document.hidden) void load()
    }, 15_000)
    return () => {
      live = false
      clearInterval(id)
    }
  }, [tick])

  const selectedViewSig = useMemo(() => {
    const v = selectedId ? liveViews[selectedId] : undefined
    if (!v) return ''
    return [v.lastRunAt, v.lastError?.at, v.settings.level].join('|')
  }, [liveViews, selectedId])

  useEffect(() => {
    if (!selectedViewSig) return
    setTick((n) => n + 1)
  }, [selectedViewSig])

  const selectChat = (id: string) => {
    setSelectedId(id)
    setDetailOpen(true)
  }

  useEffect(() => { void refreshWorldProfiles() }, [])
  // "Open" in the toast after "Save world" lands on that world
  useEffect(() => {
    if (!focusWorld) return
    // a world package import asks for "New chat in this world" on it at once
    const newChat = useApp.getState().focusWorldNewChat
    useApp.setState({ focusWorldWorldId: null, focusWorldNewChat: null })
    void refreshSavedWorlds()
    void guard(() => {
      setTop('worlds')
      setWorldId(focusWorld)
      setDetailOpen(true)
      if (newChat) setNewChatFor({ source: { worldId: focusWorld }, charId: newChat.charId, personaId: newChat.personaId })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusWorld])
  // "Edit profile" in the Overview or the chat's sheet lands here
  // the id may be MEMORY_ID or MEMORY_ID#<chatId> (the chat's card asks for Memory read for that chat)
  useFocusedProfile((id) => void guard(() => {
    setProfileReturnTop(top === 'dm' ? null : top)
    setTop('dm')
    if (id.startsWith(MEMORY_ID)) {
      setProfileId(MEMORY_ID)
      const at = id.indexOf('#')
      if (at > 0) setMemoryPick(id.slice(at + 1))
    } else setProfileId(id)
    setDetailOpen(true)
  }))

  const changeTop = (v: Top) => void guard(() => { setTop(v); setDetailOpen(false) })
  const selectProfile = (id: string) => void guard(() => { setProfileId(id); setDetailOpen(true) })
  const profile = profiles?.find((p) => p.id === profileId)
  // the Game Master tab opens on the default profile, not on an empty pane (a phone still starts on the list)
  const defaultProfile = (profiles?.find((p) => p.default) ?? profiles?.[0])?.id
  useEffect(() => {
    if (top === 'dm' && !profileId && defaultProfile) setProfileId(defaultProfile)
  }, [top, profileId, defaultProfile])
  // and the Worlds tab on the first saved world, for the same reason
  const firstWorld = Array.isArray(saved) ? saved[0]?.id : undefined
  useEffect(() => {
    if (top === 'worlds' && !worldId && firstWorld) setWorldId(firstWorld)
  }, [top, worldId, firstWorld])
  const noChats = Array.isArray(items) && items.length === 0 && !listError
  const world = Array.isArray(saved) ? saved.find((w) => w.id === worldId) : undefined
  const buildingWorld = world ? undefined : building.find((w) => w.id === worldId)
  const selectWorld = (id: string) => void guard(() => { setWorldId(id); setDetailOpen(true) })
  const hasSelection = top === 'chats' ? !!selectedId : top === 'worlds' ? !!world || !!buildingWorld || worldId === NEW_WORLD : !!profileId
  const onMemory = top === 'dm' && profileId === MEMORY_ID

  const handleTabChange = (v: Tab) => {
    setTab(v)
    saveTab(v)
  }

  return (
    <SectionPage section="world" title={t(top === 'worlds' ? 'nav.worlds' : top === 'chats' ? 'nav.chatWorlds' : 'nav.gameMaster')} count={top === 'chats' ? count : undefined} hideOnPhone={detailOpen && hasSelection}>
      <MasterDetail layoutId="world"
        detailOpen={detailOpen && hasSelection}
        onBack={() => void guard(() => setDetailOpen(false))}
        detailTitle={top === 'chats' ? current?.title || storeTitle : top === 'worlds' ? (worldId === NEW_WORLD ? t('world.new.title') : world?.name ?? buildingWorld?.name) : onMemory ? t('world.mem.row') : profileId === NEW_PROFILE ? t('world.prof.new') : profile ? (profile.builtIn ? t(`world.level.${profile.id}` as MsgKey) : profile.name) : undefined}
        masterWidth="w-72"
        master={
          <aside aria-label={t('world.list.aria')} className="flex h-full min-h-0 flex-col">
            <PaneHeader top={top} onTop={changeTop} onOpenSettings={() => openSettings()} waiting={!!memory && memory.waiting > 0} />
            {top === 'chats' ? (
              <ChatList items={items} listError={listError} selectedId={selectedId} currentId={activeChatId} onSelect={(id) => void guard(() => selectChat(id))} />
            ) : top === 'worlds' ? (
              <WorldList selectedId={worldId} onSelect={selectWorld} />
            ) : (
              <ProfileList selectedId={profileId} onSelect={selectProfile} onNew={() => selectProfile(NEW_PROFILE)} memory={memory} />
            )}
          </aside>
        }
        detail={
          top === 'worlds' ? (
            world ? (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <WorldDetail
                  key={world.id}
                  world={world}
                  onNewChat={(w) => setNewChatFor({ source: { worldId: w.id }, charId: libraryCharacter(w.from?.chatId) })}
                  onGone={() => { setWorldId(null); setDetailOpen(false) }}
                  onOpenSettings={openSettings}
                />
              </div>
            ) : worldId === NEW_WORLD ? (
              <div className="min-h-0 flex-1 md:overflow-y-auto">
                <NewWorldSetup onBegun={(id) => setWorldId(id)} onOpenSettings={openSettings} />
              </div>
            ) : buildingWorld ? (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <BuildingWorldPanel
                  key={buildingWorld.id}
                  worldId={buildingWorld.id}
                  onGone={() => { setWorldId(null); setDetailOpen(false) }}
                  onOpenSettings={openSettings}
                />
              </div>
            ) : (
              <NoWorlds className="flex-1" loading={saved === null} onNew={() => selectWorld(NEW_WORLD)} />
            )
          ) : top === 'dm' ? (
            onMemory ? (
              <div className="min-h-0 flex-1 overflow-y-auto p-3 md:p-5">
                <MemoryView chats={Array.isArray(items) ? items : []} chatId={memoryChat} onChat={setMemoryPick} />
              </div>
            ) : profileId === NEW_PROFILE ? (
              <div className="min-h-0 flex-1 overflow-y-auto p-3 md:p-5">
                <NewProfileEditor key="new" onDirty={onDirty} onCancel={() => void guard(() => { setProfileId(null); setDetailOpen(false) })} onCreated={(id) => { setProfileId(id) }} />
              </div>
            ) : profile ? (
              <div className="min-h-0 flex-1 overflow-y-auto p-3 md:p-5">
                {profileReturnTop && <Button variant="ghost" size="sm" className="mb-2 gap-2" onClick={() => void guard(() => {
                  const destination = profileReturnTop
                  setProfileReturnTop(null)
                  setTop(destination)
                  setDetailOpen(true)
                })}><ArrowLeft aria-hidden="true" />{t('nav.hub.previous', { name: t(profileReturnTop === 'worlds' ? 'nav.worlds' : profileReturnTop === 'chats' ? 'nav.chatWorlds' : 'nav.gameMaster') })}</Button>}
                <ProfileEditor key={profile.id} profile={profile} onDirty={onDirty} onGone={() => { setProfileId(null); setDetailOpen(false) }} onOpenProfile={(id) => void guard(() => setProfileId(id))} />
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center p-4 text-sm text-muted-foreground">{t('world.prof.pick')}</div>
            )
          ) : noChats ? (
            <NoWorldChats className="flex-1" />
          ) : selectedId ? (
            <ChatDetail chatId={selectedId} items={items} tab={tab} onTabChange={handleTabChange} onOpenSettings={openSettings} />
          ) : (
            <div className="flex flex-1 items-center justify-center p-4 text-sm text-muted-foreground">
              {items === null ? '…' : t('world.list.pick')}
            </div>
          )
        }
      />
      {confirmDialog}
      {newChatFor && <NewWorldChatDialog open onOpenChange={(o) => { if (!o) setNewChatFor(null) }} source={newChatFor.source} defaultCharId={newChatFor.charId} personaId={newChatFor.personaId} />}
      <WorldSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} focus={settingsFocus} chatId={top === 'chats' ? selectedId : null} chatTitle={current?.title || storeTitle || ''} />
    </SectionPage>
  )
}
