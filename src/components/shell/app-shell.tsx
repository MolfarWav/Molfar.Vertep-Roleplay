
import { useEffect, useState, useSyncExternalStore } from 'react'
import { BACKSTAGE_SURFACE } from '@/lib/backstage-tone'
import { GameController, PlusCircle, SlidersHorizontal, ArrowLeft, CircleNotch, CaretLeft, CaretRight, Question, Tray, GlobeStand } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Toaster } from '@/components/ui/sonner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { saveBarShown, watchUnsaved } from '@/lib/leave-guard'
import { useApp, DRAWER_VIEWS, type ViewKey } from '@/lib/store'
import { takeReloadReason } from '@/lib/engine'
import { onShellView } from '@/lib/shell-bridge'
import { useIsDesktop, useIsWideRail } from '@/hooks/use-mobile'
import { useT } from '@/hooks/use-t'
import { SectionHostProvider } from '@/components/shell/section-page'
import { useBackClose } from '@/hooks/use-back-close'
import { cn } from '@/lib/utils'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { HomeView } from '@/components/views/home-view'
import { CharactersView } from '@/components/views/characters-view'
import { MarketplaceView } from '@/components/views/marketplace-view'
import { ChatsView } from '@/components/views/chats-view'
import { ChatView } from '@/components/chat/chat-view'
import { NewChatStep } from '@/components/chat/new-chat-step'
import { WorldOpeningDialog } from '@/components/world/world-opening'
import { PersonasView } from '@/components/views/personas-view'
import { PresetsView } from '@/components/views/presets-view'
import { LorebooksView } from '@/components/views/lorebooks-view'
import { CanvasView } from '@/components/canvas/canvas-view'
import { LitopysView } from '@/components/library/litopys-view'
import { WorldView } from '@/components/world/world-view'
import { NEW_WORLD } from '@/components/world/world-library'
import { QuickRepliesView } from '@/components/views/quickreplies-view'
import { ExtensionsView } from '@/components/views/extensions-view'
import { DesktopWindows } from '@/components/shell/desktop-windows'
import { ModelsHub } from '@/components/settings/models-hub'
import { SettingsView } from '@/components/views/settings-view'
import { ThemeApplier } from '@/components/theme-applier'
import { GuideHost } from '@/components/guide/guide-host'
import { PresetImportReportHost } from '@/components/presets/import-report-dialog'
import { HelpDialog } from '@/components/chat/help-dialog'
import { CharacterNewDialog } from '@/components/create/character-new-dialog'
import { PersonaNewHost } from '@/components/create/persona-new-host'
import { MobileTabBar } from '@/components/shell/mobile-tab-bar'
import { SECTIONS, itemId, prepareItem, sectionItemOf, type SectionItem } from '@/components/shell/sections'
import { RAIL_HUES, type RailHue } from '@/components/shell/rail-hues'
import { useCanvasBoard } from '@/lib/canvas-board'
import { useWorldTop } from '@/lib/world-nav'
import { useMemoryOverview } from '@/components/world/world-memory'
import { NeedsYouBadge, useSectionAttention } from '@/components/shell/needs-you-badge'
import { InboxDrawer, useInbox, useInboxBadge } from '@/components/shell/inbox'
import { LetterReader } from '@/components/letters/letter-reader'
import { ImportProgressCard } from '@/components/shell/import-progress-card'
import { pollNeedsYou } from '@/lib/store'
import { loadLetters, runLettersPass } from '@/lib/letters'
import { PASS_EVERY_MS, PASS_FIRST_MS } from '@/lib/letters-core'

export function AppShell() {
  const [mounted, setMounted] = useState(false)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const view = useApp((s) => s.view)
  // a boolean, never the streaming object: subscribing to the object here
  // re-rendered the whole shell on every token
  const streaming = useApp((s) => s.streaming !== null)
  const boot = useApp((s) => s.boot)
  const bootError = useApp((s) => s.bootError)
  const hydrate = useApp((s) => s.hydrate)
  const isDesktop = useIsDesktop()
  // an editor keeps Save changes in the lower right corner: a toast must not cover it
  const saveBar = useSyncExternalStore(watchUnsaved, saveBarShown, saveBarShown)

  useEffect(() => setMounted(true), [])

  // #55: what waits on the player (Library proposals), polled while the page is visible
  const attentionLitopys = useApp((s) => s.settings.attention?.litopys)
  const attentionSoul = useApp((s) => s.settings.attention?.soul)
  useEffect(() => {
    if (boot !== 'ready') return
    void pollNeedsYou()
    const id = setInterval(() => { if (document.visibilityState === 'visible') void pollNeedsYou() }, 60_000)
    return () => clearInterval(id)
  }, [boot, attentionLitopys, attentionSoul])

  // #72: unread letters from cards, read with the other waiting things; a pass asks for a new one a little after
  // start and every few hours while the page is visible (the plugin keeps the switch and the limits)
  useEffect(() => {
    if (boot !== 'ready') return
    void loadLetters()
    const read = setInterval(() => { if (document.visibilityState === 'visible') void loadLetters() }, 60_000)
    const first = setTimeout(() => { if (document.visibilityState === 'visible') void runLettersPass() }, PASS_FIRST_MS)
    const pass = setInterval(() => { if (document.visibilityState === 'visible') void runLettersPass() }, PASS_EVERY_MS)
    return () => { clearInterval(read); clearTimeout(first); clearInterval(pass) }
  }, [boot])

  // The shell's Settings lists Roleplay under "App settings" (manifest `settingsView`, Molfar.Vertep#334): a click
  // opens this app on its settings page. Registered once the app is ready, so the shell's name for the view, which
  // may already be waiting, is not lost to the start-up navigation.
  useEffect(() => {
    if (boot !== 'ready') return
    return onShellView((v) => { if (v === 'settings') useApp.getState().navigate('settings') })
  }, [boot])

  // Desktop invariant: the page behind is always home/chats/chat. A persisted
  // section view (or a phone session resized wide) becomes a drawer. Phones
  // only have drawers over an open chat: one still open once the chat is gone
  // (or the window shrinks off a desktop page) becomes the page.
  useEffect(() => {
    const { view: v, drawer } = useApp.getState()
    if (isDesktop) {
      if (DRAWER_VIEWS.has(v)) useApp.setState({ drawer: v, view: 'home' })
    } else if (drawer && v !== 'chat' && !DRAWER_VIEWS.has(v) && !useApp.getState().drawerParents.length) {
      useApp.setState({ view: drawer, drawer: null, drawerParents: [] })
    }
  }, [isDesktop, view])
  // Mobile back, outermost first (declaration order is push order): any tab
  // but Home returns to Home, however many tabs were flipped through; an open
  // chat returns to the chat list like its own back button. The section
  // drawer is a sheet, and sheets, dialogs and detail pages carry their own
  // layers above these.
  useBackClose(view !== 'home', () => useApp.getState().setView('home'))
  useBackClose(view === 'chat', () => useApp.getState().closeChat())

  // engine hydrate — characters/chats/personas/presets/lorebooks/regex/models
  useEffect(() => { void hydrate() }, [hydrate])

  // A reload the app asked for explains itself once it lands. Nothing shown
  // here means the reload came from the browser, not from the app.
  useEffect(() => {
    const reason = takeReloadReason()
    if (reason) toast.info(reason)
  }, [])

  // Mobile keyboards shrink the VISUAL viewport only — dvh keeps the layout
  // full-height and buries the composer (and the bottom of the chat) under
  // the keyboard, making the last messages unreachable until it closes.
  // Track the visible height and size the shell to it, so the chat log keeps
  // its scrollable area while typing. The scroll clamp kills the residual
  // page pan browsers apply while the keyboard is up.
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const apply = () => {
      const focused = document.activeElement
      const editing = focused instanceof HTMLElement && (focused.matches('input, textarea') || focused.isContentEditable)
      setKeyboardOpen(window.matchMedia('(pointer: coarse)').matches && editing)
      document.documentElement.style.setProperty('--vvh', `${Math.round(vv.height)}px`)
      if (window.scrollY !== 0) window.scrollTo(0, 0)
      if (document.documentElement.scrollTop !== 0) document.documentElement.scrollTop = 0
    }
    apply()
    document.addEventListener('focusin', apply)
    document.addEventListener('focusout', apply)
    vv.addEventListener('resize', apply)
    vv.addEventListener('scroll', apply)
    return () => {
      document.removeEventListener('focusin', apply)
      document.removeEventListener('focusout', apply)
      vv.removeEventListener('resize', apply)
      vv.removeEventListener('scroll', apply)
      document.documentElement.style.removeProperty('--vvh')
    }
  }, [])

  if (!mounted || boot === 'loading') {
    return (
      <div className="flex items-center justify-center bg-background" style={{ height: 'var(--vvh, 100dvh)' }}>
        <CircleNotch className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Loading</span>
      </div>
    )
  }

  if (boot === 'error') {
    return (
      <div className="flex flex-col items-center justify-center gap-3 bg-background px-6 text-center" style={{ height: 'var(--vvh, 100dvh)' }}>
        <p className="text-sm font-medium text-foreground">Can&apos;t reach the Molfar Vertep engine</p>
        <p className="max-w-sm text-xs text-muted-foreground">{bootError}</p>
        <Button variant="outline" size="sm" onClick={() => void hydrate()}>Retry</Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col bg-background text-foreground" style={{ height: 'var(--vvh, 100dvh)' }}>
      <ThemeApplier />
      <div className="flex min-h-0 flex-1">
        <IconRail />
        <main className="min-w-0 flex-1 overflow-hidden">
          <ErrorBoundary resetKey={view}>{renderView(view)}</ErrorBoundary>
        </main>
      </div>
      {view !== 'chat' && !keyboardOpen && <MobileTabBar />}
      <SectionDrawer isDesktop={isDesktop} keyboardOpen={keyboardOpen} />
      <InboxDrawer />
      <LetterReader />
      <ImportProgressCard />
      <NewChatStep />
      <WorldOpeningDialog />
      {/* Live generation status, below the header line at the right edge:
          clear of the header buttons, the composer, toasts and quick replies. */}
      {streaming && (
        <span className="pointer-events-none fixed top-14 right-2 z-30 flex items-center gap-1 rounded-md border border-border bg-popover/90 px-1.5 py-1 text-[11px] text-primary backdrop-blur">
          <CircleNotch className="size-3 animate-spin" aria-hidden="true" />
          generating…
        </span>
      )}
      {/* the /help reference (commands + macros): also reachable from the help list, with no chat open */}
      <HelpDialog />
      <CharacterNewDialog />
      <PersonaNewHost />
      <GuideHost />
      <PresetImportReportHost />
      {/* phones: the "needs you" toasts ride bottom-center, above the composer and the tab bar */}
      <Toaster position={isDesktop && !saveBar ? "bottom-right" : "top-center"} visibleToasts={isDesktop ? 3 : 1} closeButton mobileOffset={{ bottom: `calc(${saveBar ? 12 : 8}rem + env(safe-area-inset-bottom))` }} />
    </div>
  )
}

/** The one mounted view for a section key — the page on mobile and (for the
 *  home/chat surfaces) on desktop too; drawer sections render through the
 *  same component inside SectionDrawer. */
function renderView(v: ViewKey) {
  switch (v) {
    case 'home': return <HomeView />
    case 'chats': return <ChatsView />
    case 'chat': return <ChatView />
    case 'characters': return <CharactersView mode="characters" />
    case 'groups': return <CharactersView mode="groups" />
    case 'marketplace': return <MarketplaceView />
    case 'personas': return <PersonasView />
    case 'presets': return <PresetsView />
    case 'lorebooks': return <LorebooksView />
    case 'litopys': return <LitopysView />
    case 'canvas': return <CanvasView />
    case 'world': return <WorldView />
    case 'quickreplies': return <QuickRepliesView />
    case 'extensions': return <ExtensionsView />
    // 0.9.2: models are chosen and set up in the shell's Settings; a view saved before lands on Home
    case 'connections': return <HomeView />
    case 'models': return <div className="h-full min-h-0 overflow-y-auto overscroll-contain"><ModelsHub /></div>
    case 'settings': return <SettingsView />
  }
}

/** Keep parent editors in the tree while a linked section has focus. */
function SectionDrawer({ isDesktop, keyboardOpen }: { isDesktop: boolean; keyboardOpen: boolean }) {
  const drawer = useApp((s) => s.drawer)
  const parents = useApp((s) => s.drawerParents)
  const closeDrawer = useApp((s) => s.closeDrawer)
  const t = useT()
  const canvasBoard = useCanvasBoard()
  const worldTop = useWorldTop()
  if (!drawer) return null
  if (isDesktop) return <DesktopWindows render={renderView} surface={BACKSTAGE_SURFACE} />

  const path = [...parents, drawer]
  function layer(depth: number): React.ReactNode {
    const key = path[depth]
    if (!key) return null
    const item = sectionItemOf(key, canvasBoard, worldTop)
    const label = item ? t(item.labelKey) : ''
    const previousKey = depth > 0 ? path[depth - 1] : undefined
    const previous = previousKey ? sectionItemOf(previousKey, canvasBoard, worldTop) : null
    const backstage = item?.tier === 'backstage'
    return (
      <Dialog key={key} open disablePointerDismissal onOpenChange={(open) => {
        if (!open && key === useApp.getState().drawer) closeDrawer()
      }}>
        <DialogContent
          data-tier={item?.tier}
          overlayClassName="bg-black/45"
          className={cn(
            'flex min-h-0 max-h-none max-w-none flex-col gap-0 overflow-hidden bg-background p-0 sm:max-w-none',
            'h-[var(--vvh,100dvh)] w-screen rounded-none',
            backstage && BACKSTAGE_SURFACE,
          )}
        >
          <div data-guide={`${key}.title`} className="flex h-12 shrink-0 items-center gap-2 border-b border-border pr-12 pl-3">
            {previous && <Button variant="outline" size="sm" className="max-md:size-10" onClick={closeDrawer}
              aria-label={t('nav.hub.previous', { name: t(previous.labelKey) })}>
              <ArrowLeft aria-hidden="true" /><span className="max-w-40 truncate max-md:hidden">{t(previous.labelKey)}</span>
            </Button>}
            <DialogTitle className="min-w-0 flex-1 truncate font-heading text-[17px]">{label}</DialogTitle>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <SectionHostProvider value="drawer"><ErrorBoundary resetKey={key}>{renderView(key)}</ErrorBoundary></SectionHostProvider>
          </div>
          {!keyboardOpen && !previous && useApp.getState().view === 'chat' && (
            <div className="shrink-0 border-t border-border bg-card px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)]">
              <Button variant="tonal" className="h-11 w-full gap-2" data-testid="drawer-back-to-chat" onClick={closeDrawer}>
                <ArrowLeft aria-hidden="true" />{t('nav.backToChat')}
              </Button>
            </div>
          )}
          {layer(depth + 1)}
        </DialogContent>
      </Dialog>
    )
  }
  return layer(0)
}

const HUBS = [
  { key: 'nav.hub.play', icon: GameController, hue: 'rose', items: ['chats', 'characters', 'personas', 'groups', 'marketplace'] },
  { key: 'nav.hub.create', icon: PlusCircle, hue: 'violet', items: ['new-character', 'new-persona', 'new-world'] },
  { key: 'nav.hub.lore', icon: null, hue: 'emerald', items: ['lorebooks', 'litopys', 'canvas', 'chat-worlds', 'worlds'] },
  { key: 'nav.hub.setup', icon: SlidersHorizontal, hue: 'blue', items: ['dm', 'models', 'presets', 'agents', 'quickreplies', 'extensions', 'settings'] },
] as const

function RailHubs({ wide }: { wide: boolean }) {
  const [selected, setSelected] = useState<(typeof HUBS)[number] | null>(null)
  const t = useT()
  const canvas = useCanvasBoard()
  const world = useWorldTop()
  const waiting = useSectionAttention('litopys')
  const memory = useMemoryOverview()
  const count = (id: string) => id === 'dm' ? memory?.waiting ?? 0 : id === 'litopys' ? waiting : 0
  const playing = useApp(s => !s.drawer && (s.view === 'chat' || s.view === 'chats'))
  const find = (id: string) => {
    const key = id === 'new-character' ? 'characters' : id === 'new-persona' ? 'personas' : id === 'new-world' ? 'worlds' : id
    const item = SECTIONS.find(s => itemId(s) === key)
    // making a world is its own action: not the look of the list it lands in
    return item && id === 'new-world' ? { ...item, icon: GlobeStand, hue: 'teal' as const } : item
  }
  const title = (id: string, item: SectionItem) => t(id === 'new-character' ? 'characters.createCharacter'
    : id === 'new-persona' ? 'personas.new' : id === 'new-world' ? 'world.new.button' : id === 'characters' ? 'nav.gallery.characters'
    : id === 'personas' ? 'nav.gallery.personas' : item.labelKey)
  return (
    <>
      {HUBS.map((hub) => {
        const first = find(hub.items[0])
        if (!first) return null
        const preview = hub.items.slice(0, 3).map((id) => {
          const item = find(id)
          return item ? (hub.key === 'nav.hub.create' ? title(id, item) : t(item.labelKey)) : ''
        }).filter(Boolean).join(' · ')
        return <RailItem key={hub.key} item={{ icon: hub.icon ?? first.icon }} hue={hub.hue} wide={wide}
          label={t(hub.key)} hint={preview} active={selected === hub || (!selected && hub.key === 'nav.hub.play' && playing)} data-guide={hub.key}
          badge={hub.items.reduce<number>((sum, id) => sum + count(id), 0)}
          onClick={() => setSelected(hub)} />
      })}
      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null) }}>
        <DialogContent className="gap-5 sm:max-w-[min(900px,94vw)]">
          <DialogTitle className="pr-10 font-heading text-xl">{selected && t(selected.key)}</DialogTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {selected?.items.map((id) => {
              const item = find(id)
              if (!item) return null
              return (
                <button type="button" key={id} data-guide={`nav.${id}`}
                  className="flex min-h-24 items-center gap-3 rounded-xl border border-border p-4 text-left transition-colors hover:border-cta focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => {
                    setSelected(null)
                    const app = useApp.getState()
                    if (id === 'chats') { app.setView('chats'); return }
                    if (id === 'new-character') {
                      useApp.setState({ newCharacterOpen: true })
                      return
                    }
                    if (id === 'new-world') {
                      app.focusWorldWorld(NEW_WORLD)
                      return
                    }
                    if (id === 'new-persona') {
                      useApp.setState({ newPersonaOpen: true, newPersonaTag: null })
                      return
                    }
                    if (id === 'characters' || id === 'groups') app.openCharacter(null)
                    if (app.drawer === item.key && (!item.worldTop || world === item.worldTop)) { app.closeDrawer(); return }
                    prepareItem(item, canvas, world)
                    app.navigate(item.key)
                  }}>
                  <item.icon className={cn('size-6 shrink-0', RAIL_HUES[item.hue])} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-heading text-lg">{title(id, item)}</span>
                    <span className="block text-caption text-muted-foreground">{t(`nav.hub.${id}`)}</span>
                  </span>
                  <NeedsYouBadge count={count(id)} />
                </button>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

function IconRail() {
  const view = useApp((s) => s.view)
  const drawer = useApp((s) => s.drawer)
  const navigate = useApp((s) => s.navigate)
  const guideHelpOpen = useApp((s) => s.guideHelpOpen)
  const setGuideHelpOpen = useApp((s) => s.setGuideHelpOpen)
  const railCollapsed = useApp((s) => s.railCollapsed)
  const setRailCollapsed = useApp((s) => s.setRailCollapsed)
  // the toggle exists only where a labeled rail fits; a slim rail has nothing to hide
  const roomy = useIsWideRail()
  const wide = roomy && !railCollapsed
  const t = useT()
  const toggleLabel = t(wide ? 'nav.hideRail' : 'nav.showRail')
  const toggle = !roomy ? null : wide ? (
    <button
      type="button"
      onClick={() => setRailCollapsed(true)}
      aria-label={toggleLabel}
      title={toggleLabel}
      className="mr-2 mb-1 ml-auto flex size-9 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
    >
      <CaretLeft className="size-4" aria-hidden="true" />
    </button>
  ) : (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            onClick={() => setRailCollapsed(false)}
            aria-label={toggleLabel}
            className="mx-auto mb-1 flex size-9 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          >
            <CaretRight className="size-4" aria-hidden="true" />
          </button>
        }
      />
      <TooltipContent side="right">{toggleLabel}</TooltipContent>
    </Tooltip>
  )

  return (
    <nav
      data-window-inset=""
      aria-label="Primary sections"
      className={cn(
        // scrolls when the window is shorter than the rail, so the inbox and help at the bottom stay reachable (#120)
        'hidden min-h-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden border-r border-border bg-card py-2 [scrollbar-width:thin] md:flex',
        wide ? 'w-[206px]' : 'w-12',
      )}
    >
      {toggle}
      {SECTIONS.filter((item) => item.key === 'home').map((item) => (
        <SectionRailItem key={item.key} data-guide={`nav.${itemId(item)}`} item={item}
          wide={wide} label={t(item.labelKey)}
          active={!drawer && view === item.key}
          onClick={() => navigate(item.key)} />
      ))}
      <RailDivider wide={wide} pinned={false} />
      <RailHubs wide={wide} />
      {/* what waits on the player sits at the bottom: the inbox, then the help list (an action, not a view) */}
      <RailDivider wide={wide} pinned />
      <InboxRailItem wide={wide} />
      <RailItem
        data-guide="nav.help"
        item={{ icon: Question }}
        wide={wide}
        label={t('guide.help')}
        active={guideHelpOpen}
        onClick={() => setGuideHelpOpen(true)}
      />
    </nav>
  )
}

/** Between rail groups: the ornament when labels show, a short rule when not.
 *  `pinned` pushes it (and everything after it) to the bottom of the rail. */
function RailDivider({ wide, pinned }: { wide: boolean; pinned: boolean }) {
  return wide ? (
    <img
      src={`${import.meta.env.BASE_URL}divider-mute.svg`}
      alt=""
      aria-hidden="true"
      width={178}
      height={19}
      className={cn('mx-auto my-2 block h-[19px] w-[178px] shrink-0 select-none', pinned && 'mt-auto')}
      draggable={false}
    />
  ) : (
    <div aria-hidden="true" className={cn('mx-auto my-2.5 h-px w-6 shrink-0 bg-border', pinned && 'mt-auto')} />
  )
}

function RailItem({ item, wide, label, hint, active, onClick, 'data-guide': guide, badge = 0, failures = 0, hue }: {
  /** the icon's own colour; the help and inbox items have none */
  hue?: RailHue
  badge?: number
  /** how many of the badge are failures: the badge turns red */
  failures?: number
  'data-guide': string
  item: Pick<SectionItem, 'icon'>
  wide: boolean
  label: string
  hint?: string
  active: boolean
  onClick?: () => void
}) {
  const t = useT()
  const button = (
    <button
      type="button"
      data-guide={guide}
      onClick={onClick}
      aria-label={badge > 0 ? `${label}, ${t('attn.waiting', { n: badge })}${failures > 0 ? `, ${t('inbox.failedCount', { n: failures })}` : ''}` : label}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex w-full shrink-0 items-center border-l-[3px] transition-colors',
        wide ? 'gap-3 py-2 pr-[22px] pl-[13px] font-heading text-[17px] leading-tight' : 'h-10 justify-center',
        active
          ? 'border-primary bg-linear-to-r from-primary/25 to-primary/[0.03] text-foreground'
          : 'border-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground',
      )}
    >
      <span className="relative inline-flex shrink-0">
        <item.icon className={cn('shrink-0', wide ? 'size-[19px]' : 'size-5', hue ? RAIL_HUES[hue] : active && 'text-cta')} aria-hidden="true" />
        {!wide && <NeedsYouBadge count={badge} dot failed={failures > 0} />}
      </span>
      {wide && <span className="min-w-0 flex-1 text-left">{label}{hint && <span className="mt-1 block font-sans text-caption leading-snug text-muted-foreground">{hint}</span>}</span>}
      {wide && <NeedsYouBadge count={badge} failed={failures > 0} />}
    </button>
  )
  if (wide) return button
  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

/** A section's rail item with its "needs you" count. */
function SectionRailItem(props: Omit<Parameters<typeof RailItem>[0], 'badge'> & { item: SectionItem }) {
  const badge = useSectionAttention(props.item.key)
  return <RailItem {...props} hue={props.item.hue} badge={badge} />
}

/** The inbox (#55): everything that waits on the player, one button above Help. It opens the inbox drawer. */
function InboxRailItem({ wide }: { wide: boolean }) {
  const t = useT()
  const open = useInbox((s) => s.open)
  const setOpen = useInbox((s) => s.setOpen)
  const { total, failures } = useInboxBadge()
  const closeDrawer = useApp((s) => s.closeDrawer)
  return (
    <RailItem
      data-guide="nav.inbox"
      item={{ icon: Tray }}
      wide={wide}
      label={t('inbox.button')}
      badge={total}
      failures={failures}
      active={open}
      onClick={() => { if (!open) { closeDrawer(); useInbox.getState().setFilter('all') } setOpen(!open) }}
    />
  )
}
