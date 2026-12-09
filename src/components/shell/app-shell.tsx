
import { Fragment, useEffect, useState } from 'react'
import { BACKSTAGE_SURFACE } from '@/lib/backstage-tone'
import { BackstageChip } from '@/components/shell/backstage-chip'
import { ArrowLeft, ArrowsIn, ArrowsOut, CircleNotch, CaretLeft, CaretRight, Question, Tray } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Toaster } from '@/components/ui/sonner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useApp, DRAWER_VIEWS, type ViewKey } from '@/lib/store'
import { takeReloadReason } from '@/lib/engine'
import { onShellView } from '@/lib/shell-bridge'
import { encounterChat, useRpgUi } from '@/lib/rpg'
import { useIsDesktop, useIsWideRail } from '@/hooks/use-mobile'
import { useT } from '@/hooks/use-t'
import { SectionHostProvider } from '@/components/shell/section-page'
import { useBackClose } from '@/hooks/use-back-close'
import { cn } from '@/lib/utils'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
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
import { QuickRepliesView } from '@/components/views/quickreplies-view'
import { ExtensionsView } from '@/components/views/extensions-view'
import { SettingsView } from '@/components/views/settings-view'
import { ThemeApplier } from '@/components/theme-applier'
import { GuideHost } from '@/components/guide/guide-host'
import { PresetImportReportHost } from '@/components/presets/import-report-dialog'
import { HelpDialog } from '@/components/chat/help-dialog'
import { MobileTabBar } from '@/components/shell/mobile-tab-bar'
import { SECTIONS, itemActive, itemId, prepareItem, sectionItemOf, sectionGroups, type SectionItem } from '@/components/shell/sections'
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
    return onShellView((v) => {
      if (v === 'settings') useApp.getState().navigate('settings')
      // the RPG app sends a fight's result back by id (#486): open that chat and show the card
      else if (/^enc-[a-z0-9-]+$/.test(v)) void encounterChat(v).then((e) => { if (e) { useApp.getState().openChat(e.chatId); useRpgUi.getState().openResult(v) } })
    })
  }, [boot])

  // Desktop invariant: the page behind is always home/chats/chat. A persisted
  // section view (or a phone session resized wide) becomes a drawer. Phones
  // only have drawers over an open chat: one still open once the chat is gone
  // (or the window shrinks off a desktop page) becomes the page.
  useEffect(() => {
    const { view: v, drawer } = useApp.getState()
    if (isDesktop) {
      if (DRAWER_VIEWS.has(v)) useApp.setState({ drawer: v, view: 'home' })
    } else if (drawer && v !== 'chat') {
      useApp.setState({ view: drawer, drawer: null })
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
      <GuideHost />
      <PresetImportReportHost />
      {/* phones: the "needs you" toasts ride bottom-center, above the composer and the tab bar */}
      <Toaster position={isDesktop ? "bottom-right" : "top-center"} visibleToasts={isDesktop ? 3 : 1} closeButton mobileOffset={{ bottom: 'calc(8rem + env(safe-area-inset-bottom))' }} />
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
    case 'settings': return <SettingsView />
  }
}

/** Section drawer: the page behind stays mounted (a chat keeps its scroll and
 *  any running stream) and closing the drawer drops you right back into it.
 *  On phones it opens only over a chat; elsewhere there a section is the page.
 *  Desktop: slides over the left part of the screen beside the rail and stops
 *  short of the right edge; clicking the uncovered side or Esc closes it.
 *  Mobile: covers the open chat below its section bar, full width. */
function SectionDrawer({ isDesktop, keyboardOpen }: { isDesktop: boolean; keyboardOpen: boolean }) {
  const drawer = useApp((s) => s.drawer)
  const closeDrawer = useApp((s) => s.closeDrawer)
  const full = useApp((s) => s.drawerFull)
  const setFull = useApp((s) => s.setDrawerFull)
  const wide = useRailWide()
  const t = useT()
  const canvasBoard = useCanvasBoard()
  const item = drawer ? sectionItemOf(drawer, canvasBoard) : undefined
  const label = item ? t(item.labelKey) : ''
  // a section of the maker's floor (#448): its drawer takes the Backstage surface and a chip in the header
  const backstage = item?.tier === 'backstage'
  const railOffset = !isDesktop ? 'top-11' : wide ? 'left-[206px]' : 'left-12'
  return (
    // non-modal and without pointer dismissal: the rail (or the chat's section
    // bar) stays live, since pressing it must not read as an outside-close; the
    // page area closes via the backdrop's own click, Esc and the X keep working
    <Sheet modal={false} disablePointerDismissal open={!!drawer} onOpenChange={(open) => { if (!open) closeDrawer() }}>
      <SheetContent
        // it comes out of whatever opened it: the rail on desktop, the bar
        // above it on mobile
        side={isDesktop ? 'left' : 'top'}
        aria-label={label}
        data-tier={item?.tier}
        // the drawer and its dim sit beside the rail / below the section bar,
        // never over it: it stays clickable to flip sections or close
        overlayClassName={cn('bg-black/45', railOffset)}
        onOverlayClick={closeDrawer}
        className={cn(
          'gap-0',
          backstage && BACKSTAGE_SURFACE,
          isDesktop
            ? cn(
                // the Library holds a timeline, character cards and a ledger side by side: it gets more room
                // 88vw ran past the screen: the drawer starts after the rail, so its room is the screen minus the rail and a gap
                // full screen: everything right of the rail
                // the rest: 980px holds the character editor's whole tab row (720 cut it off)
                full ? (wide ? 'data-[side=left]:w-[calc(100vw-206px)]' : 'data-[side=left]:w-[calc(100vw-48px)]')
                : drawer === 'litopys' || drawer === 'canvas' || drawer === 'world' ? (wide ? 'data-[side=left]:w-[min(1200px,calc(100vw-206px-16px))]' : 'data-[side=left]:w-[min(1200px,calc(100vw-48px-16px))]') : drawer === 'personas' ? (wide ? 'data-[side=left]:w-[min(1050px,calc(100vw-206px-16px))]' : 'data-[side=left]:w-[min(1050px,calc(100vw-48px-16px))]')
                : (wide ? 'data-[side=left]:w-[min(980px,calc(100vw-206px-16px))]' : 'data-[side=left]:w-[min(980px,calc(100vw-48px-16px))]'),
                'data-[side=left]:border-r-2 data-[side=left]:border-primary data-[side=left]:sm:max-w-none',
                wide ? 'data-[side=left]:left-[206px]' : 'data-[side=left]:left-12',
              )
            : 'data-[side=top]:top-11 data-[side=top]:bottom-0 data-[side=top]:max-h-none',
        )}
        // mobile: no X in the corner (it would sit on a section's own buttons), the bar at the bottom closes
        showCloseButton={isDesktop}
      >
        {isDesktop && (
          <div data-guide={drawer ? `${drawer}.title` : undefined} className="flex h-11 shrink-0 items-center gap-2 border-b border-border pr-12 pl-4 font-heading text-[17px]">
            <span className="min-w-0 flex-1 truncate">{label}</span>
            {backstage && <BackstageChip />}
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setFull(!full)}
              aria-label={t(full ? 'nav.drawerRestore' : 'nav.drawerFull')}
              title={t(full ? 'nav.drawerRestore' : 'nav.drawerFull')}
              aria-pressed={full}
            >
              {full ? <ArrowsIn /> : <ArrowsOut />}
            </Button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-hidden">
          <SectionHostProvider value="drawer"><ErrorBoundary resetKey={drawer}>{drawer && renderView(drawer)}</ErrorBoundary></SectionHostProvider>
        </div>
        {/* a phone's drawer covers the chat whole, so the way back is said in words, where the thumb is (Molfar.Vertep#511) */}
        {!isDesktop && !keyboardOpen && (
          <div className="shrink-0 border-t border-border bg-card px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)]">
            <Button variant="tonal" className="h-11 w-full gap-2" data-testid="drawer-back-to-chat" onClick={closeDrawer}>
              <ArrowLeft aria-hidden="true" />{t('nav.backToChat')}
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

/** The rail shows labels when the window is wide enough and the user has not
 *  collapsed it; collapsed, it is the slim icon rail. */
function useRailWide() {
  const roomy = useIsWideRail()
  const collapsed = useApp((s) => s.railCollapsed)
  return roomy && !collapsed
}

function IconRail() {
  const view = useApp((s) => s.view)
  const drawer = useApp((s) => s.drawer)
  const navigate = useApp((s) => s.navigate)
  const closeDrawer = useApp((s) => s.closeDrawer)
  const guideHelpOpen = useApp((s) => s.guideHelpOpen)
  const setGuideHelpOpen = useApp((s) => s.setGuideHelpOpen)
  const railCollapsed = useApp((s) => s.railCollapsed)
  const setRailCollapsed = useApp((s) => s.setRailCollapsed)
  // the toggle exists only where a labeled rail fits; a slim rail has nothing to hide
  const roomy = useIsWideRail()
  const wide = roomy && !railCollapsed
  const t = useT()
  const canvasBoard = useCanvasBoard()
  const worldTop = useWorldTop()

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
      aria-label="Primary sections"
      className={cn(
        // scrolls when the window is shorter than the rail, so the inbox and help at the bottom stay reachable (#120)
        'hidden min-h-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden border-r border-border bg-card py-2 [scrollbar-width:thin] md:flex',
        wide ? 'w-[206px]' : 'w-12',
      )}
    >
      {toggle}
      {sectionGroups().map((group, gi) => (
        <Fragment key={String(group[0]!.group)}>
          {gi > 0 && <RailDivider wide={wide} pinned={false} />}
          {group.map((item) => {
            // Agents and DM are links to a Canvas board and a World tab, not sections: current only while that board or tab is open
            const open = drawer ? drawer === item.key : view === item.key || (view === 'chat' && item.key === 'chats')
            const active = itemActive(item, open, canvasBoard, worldTop)
            const Item = item.worldTop === 'dm' ? DmRailItem : SectionRailItem
            return (
              <Item
                key={itemId(item)}
                data-guide={`nav.${itemId(item)}`}
                item={item}
                wide={wide}
                label={t(item.labelKey)}
                active={active}
                onClick={() => {
                  // clicking the open drawer's icon toggles it shut; anything
                  // else navigates (a section over a chat becomes its drawer)
                  if (active && drawer === item.key) { closeDrawer(); return }
                  prepareItem(item, canvasBoard, worldTop)
                  navigate(item.key)
                }}
              />
            )
          })}
        </Fragment>
      ))}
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

function RailItem({ item, wide, label, active, onClick, 'data-guide': guide, badge = 0, failures = 0, hue }: {
  /** the icon's own colour; the help and inbox items have none */
  hue?: RailHue
  badge?: number
  /** how many of the badge are failures: the badge turns red */
  failures?: number
  'data-guide': string
  item: Pick<SectionItem, 'icon'>
  wide: boolean
  label: string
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
      {wide && <span className="min-w-0 flex-1 text-left">{label}</span>}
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

/** The DM link's rail item (#183): its count is the World DM's Memory proposals that wait for an answer (the dot on
 *  the DM tab), so they are seen without opening World. */
function DmRailItem(props: Omit<Parameters<typeof RailItem>[0], 'badge'> & { item: SectionItem }) {
  const memory = useMemoryOverview()
  return <RailItem {...props} hue={props.item.hue} badge={memory?.waiting ?? 0} />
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
