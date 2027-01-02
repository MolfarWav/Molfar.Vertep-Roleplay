// Where the relationship dashboard meets the chat view. `DashProvider` owns the one
// `useDashboard` for the open chat; the strip (≥ 1024 px, a column beside the log and the
// composer) and the phone bar (below 1024 px) read it from context, so the chat view itself
// does not re-render when the dashboard polls. Nothing renders while the plugin is absent or
// the first load is running: chats without the plugin do not shift.

import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowClockwise, CaretLeft, CaretRight, EyeSlash, GearSix } from '@phosphor-icons/react'
import { PlaceHelp } from '@/components/guide/place-help'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'
import { setOwnPortraits, useOwnPortraits, usePortraitMap } from '@/lib/portraits'
import { reportDashFailure, useApp } from '@/lib/store'
import { PortraitDialog } from '@/components/library/portrait-dialog'
import { BACKSTAGE_SURFACE } from '@/lib/backstage-tone'
import { DashCtx, useDashMaybe } from './dash-context'
import { CarriedBack, CarriedBanner } from './dash-carried'
import { DashEmpty } from './dash-empty'
import { DashPhoneBar, DashPhoneSheet } from './dash-phone'
import { DashSettings } from './dash-settings'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useStripPins } from './dash-pins'
import { restoreHidden } from '@/lib/look/commit'
import { NoteBlocks, useHiddenHere } from '@/lib/look/preview'
import { DashStrip } from './dash-strip'
import type { DashTabId } from './dash-tabs'
import { clampStripWidth, readFullscreen, readStripWidth, writeFullscreen, writeStripWidth } from '@/lib/dash-strip-width'
import { DashWide } from './dash-wide'
import { useDashboard } from './use-dashboard'

export { useDashMaybe }

export function DashProvider({ chatId, children }: { chatId: string; children: ReactNode }) {
  const dash = useDashboard(chatId)
  // the sensor's last error goes to the inbox and, once, to a toast (lib/attention.ts)
  const errAt = dash.data?.lastError?.at ?? null
  const errMsg = dash.data?.lastError?.message ?? ''
  useEffect(() => {
    reportDashFailure(chatId, errAt ? { at: errAt, message: errMsg } : null)
    return () => reportDashFailure(chatId, null)
  }, [chatId, errAt, errMsg])
  return <DashCtx.Provider value={dash}>{children}</DashCtx.Provider>
}

/**
 * Leaving the settings view (Back, Esc, the backdrop, the close button) asks first while a
 * section has unsaved edits. `DashSettings` reports its dirtiness through `setDirty`.
 */
function useSettingsGuard() {
  const t = useT()
  const [confirm, dialog] = useConfirm()
  const dirty = useRef(false)
  const setDirty = useCallback((d: boolean) => { dirty.current = d }, [])
  const canLeave = async (): Promise<boolean> =>
    !dirty.current || confirm({ title: t('dash.set.discardTitle'), description: t('dash.set.discardBody'), actionLabel: t('dash.set.discard') })
  return { setDirty, canLeave, dialog }
}

type DashTarget = ReturnType<typeof useApp.getState>['dashTarget']

/**
 * "Open the dashboard" requests (the avatar menu) arrive as a store counter. A mount reacts
 * only to a change after it mounted, and only when its own layout is the one on screen: both
 * mounts are always in the tree, CSS hides one (the strip from 1024 px, the phone bar below).
 */
function useDashOpenRequest(wide: boolean, onOpen: (target: DashTarget) => void, which: 'dashOpen' | 'dashSettingsOpen' = 'dashOpen') {
  const counter = useApp((s) => s[which])
  const seen = useRef(counter)
  const open = useRef(onOpen)
  open.current = onOpen
  useEffect(() => {
    if (counter === seen.current) return
    seen.current = counter
    if (window.matchMedia('(min-width: 1024px)').matches === wide) open.current(useApp.getState().dashTarget)
  }, [counter, wide])
}

const STRIP_KEY = 'rp.dashStrip'

/** '1' = expanded, '0' = collapsed, null = never chosen (then an empty panel stays folded). Storage may be blocked: never throw. */
function readExpanded(): boolean | null {
  try {
    const v = localStorage.getItem(STRIP_KEY)
    return v === null ? null : v !== '0'
  } catch { return null }
}
function writeExpanded(v: boolean) {
  try { localStorage.setItem(STRIP_KEY, v ? '1' : '0') } catch { /* private mode */ }
}

/**
 * name → portrait for the names the dashboard lists: the user's own portrait (the Library's, one
 * per name for every chat), else the chat's card or a group member, else any card or persona of
 * that name, else initials.
 */
function useAvatars(chatId: string, names: string[] | undefined): Record<string, string | undefined> {
  const chat = useApp((s) => s.chats.find((c) => c.id === chatId))
  const card = useApp((s) => s.characters.find((c) => c.id === chat?.characterId))
  const map = usePortraitMap([card?.id, ...(card?.members ?? [])])
  const key = (names ?? []).join('|')
  // A card's picture is left out of the character list and fetched when a screen asks (wantAvatars). The Dashboard never
  // asked, so a person who is not the chat's own card (a narrator chat's cast, a group member, a character met in the
  // story) stayed on initials until the Characters list happened to load that card (Molfar.Vertep#417).
  const wantAvatars = useApp((s) => s.wantAvatars)
  const characters = useApp((s) => s.characters)
  const cardId = card?.id
  const memberKey = (card?.members ?? []).join('|')
  useEffect(() => {
    const named = new Set((key ? key.split('|') : []).map((n) => n.toLowerCase()))
    const ids: string[] = []
    if (cardId) ids.push(cardId, ...(memberKey ? memberKey.split('|') : []))
    for (const c of characters) if (c.avatarLazy && named.has(c.name.toLowerCase())) ids.push(c.id)
    if (ids.length) wantAvatars(ids)
  }, [key, cardId, memberKey, characters, wantAvatars])
  return useMemo(() => {
    const out: Record<string, string | undefined> = {}
    for (const n of key ? key.split('|') : []) out[n] = map.get(n.toLowerCase())
    return out
  }, [map, key])
}

/** The portrait dialog the dashboard opens from a click on the focused character's avatar. */
function usePortraitEdit(avatars: Record<string, string | undefined>) {
  const own = useOwnPortraits()
  const [name, setName] = useState<string | null>(null)
  const dialog = name ? (
    <PortraitDialog
      name={name}
      current={avatars[name]}
      own={!!own[name.toLowerCase()]}
      open
      onOpenChange={(o) => { if (!o) setName(null) }}
      onSaved={setOwnPortraits}
    />
  ) : null
  return { open: setName, dialog }
}

/** The name the chat shows for {{user}}: the chat's persona, else the default one. */
function useUserName(chatId: string): string {
  const personaId = useApp((s) => s.chats.find((c) => c.id === chatId)?.personaId)
  const personas = useApp((s) => s.personas)
  return (personas.find((p) => p.id === personaId) ?? personas.find((p) => p.isDefault))?.name ?? ''
}

/** The settings on their own, for a chat whose dashboard is not built yet: the sensor model and the
 *  rest can be set before the first build (they used to be reachable from Tools > Panels only). */
function EmptySettingsSheet({ chatId, open, onClose, side }: { chatId: string; open: boolean; onClose: () => void; side: 'right' | 'bottom' }) {
  const t = useT()
  const dash = useContext(DashCtx)
  const guard = useSettingsGuard()
  const leave = () => { void guard.canLeave().then((ok) => { if (ok) onClose() }) }
  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) leave() }}>
      <SheetContent
        side={side}
        showCloseButton={false}
        className={cn(BACKSTAGE_SURFACE, side === 'right' ? 'gap-0 p-0 data-[side=right]:w-[min(1180px,calc(100vw-48px))] data-[side=right]:sm:max-w-none' : 'h-[85dvh] gap-0 p-0')}
      >
        <SheetHeader className="sr-only">
          <SheetTitle>{t('dash.set.title')}</SheetTitle>
        </SheetHeader>
        {open && <DashSettings chatId={chatId} view={null} onBack={leave} onSaved={() => { void dash?.reload() }} onDirty={guard.setDirty} />}
        {guard.dialog}
      </SheetContent>
    </Sheet>
  )
}

/** In place of a panel put away in this chat ("Change with Molfar"): a thin edge that brings it back. */
function HiddenRail({ chatId }: { chatId: string }) {
  const t = useT()
  return (
    <button type="button" data-testid="hidden-rail" onClick={() => void restoreHidden(chatId)} title={t('look.hidden.restore')}
      aria-label={`${t('look.hidden.restore')}: ${t('dash.title')}`}
      className="hidden h-full w-7 shrink-0 flex-col items-center gap-2 border-l border-border bg-card py-3 text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset lg:flex">
      <EyeSlash className="size-4 shrink-0" aria-hidden="true" />
      <span className="overflow-hidden text-caption whitespace-nowrap" style={{ writingMode: 'vertical-rl' }}>{t('look.hidden.restore')}</span>
    </button>
  )
}

export function DashStripMount({ chatId }: { chatId: string }) {
  const dash = useContext(DashCtx)
  // an archived chat (#263) has nothing to build: its empty dashboard shows no bar
  const archived = useApp((s) => s.chats.find((c) => c.id === chatId)?.archived === true)
  const t = useT()
  const avatars = useAvatars(chatId, dash?.view?.order)
  const portrait = usePortraitEdit(avatars)
  const userName = useUserName(chatId)
  const away = useHiddenHere(useApp((s) => s.chats.find((c) => c.id === chatId)), 'dashboard')
  const [chosen, setExpanded] = useState(readExpanded)
  const pinState = useStripPins()
  const [wideOpen, setWideOpen] = useState(false)
  const [settings, setSettings] = useState(false)
  const [notebookSignal, setNotebookSignal] = useState(0)
  const [width, setWidth] = useState(readStripWidth)
  const [full, setFull] = useState(readFullscreen)
  // a change under the newest reply asked for a tab: the strip shows it (the counter tells two asks for the same tab apart)
  const [tabAsk, setTabAsk] = useState<{ tab: DashTabId; n: number } | null>(null)
  const changeWidth = (n: number, final: boolean) => {
    const w = clampStripWidth(n)
    setWidth(w)
    if (final) writeStripWidth(w)
  }
  const changeFull = (on: boolean) => { setFull(on); writeFullscreen(on) }
  const guard = useSettingsGuard()
  // an empty dashboard has no sheet: asking for it unfolds the strip
  useDashOpenRequest(true, (target) => {
    setSettings(false)
    if (dash?.status === 'empty') { setExpanded(true); writeExpanded(true); return }
    // put away in this chat, the strip cannot show the tab: the full one opens
    if (!target || away) { setWideOpen(true); return }
    // the chip of a change opens the strip on its tab, the way the Dashboard's own chip does
    setExpanded(true)
    writeExpanded(true)
    if (target.who) dash?.setFocus(target.who)
    setTabAsk((a) => ({ tab: target.tab, n: (a?.n ?? 0) + 1 }))
  })
  // the Backstage menu's "Dashboard settings": straight to the settings view, an empty dashboard's own sheet included
  useDashOpenRequest(true, () => {
    if (dash?.status === 'empty') { setExpanded(true); writeExpanded(true); setSettings(true); return }
    setWideOpen(true)
    setSettings(true)
  }, 'dashSettingsOpen')
  if (!dash || dash.status === 'absent' || dash.status === 'loading' || (archived && dash.status === 'empty')) return null
  // until there is something to show the panel stays folded; it opens by itself with the data, unless folded by hand
  const expanded = chosen ?? dash.status !== 'empty'
  const toggle = () => { writeExpanded(!expanded); setExpanded(!expanded) }

  if (dash.status === 'empty' && away) return <><NoteBlocks ids={['dashboard']} /><HiddenRail chatId={chatId} /></>
  if (dash.status === 'empty') {
    if (!expanded) {
      return (
        <div className="hidden h-full w-8 shrink-0 flex-col border-l border-border bg-card lg:flex">
          <button type="button" onClick={toggle} aria-label={`${t('dash.expand')}: ${t('dash.title')}`} title={t('dash.expand')} className="flex flex-1 flex-col items-center gap-3 py-2 text-muted-foreground hover:bg-accent hover:text-foreground">
            <CaretLeft className="size-4" aria-hidden="true" />
            <span className="whitespace-nowrap font-heading text-[13px]" style={{ writingMode: 'vertical-rl' }}>{t('dash.title')}</span>
          </button>
        </div>
      )
    }
    return (
      <aside className="hidden h-full shrink-0 flex-col border-l border-border bg-card lg:flex" style={{ width }} aria-label={t('dash.title')}>
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
          <span className="font-heading text-[15px]">{t('dash.title')}</span>
          <Button variant="ghost" size="icon-xs" onClick={() => setSettings(true)} aria-label={t('dash.set.title')} title={t('dash.set.title')} className="ml-auto rounded-none">
            <GearSix />
          </Button>
          <Button variant="ghost" size="icon-xs" onClick={toggle} aria-label={t('dash.collapse')} title={t('dash.collapse')} className="rounded-none">
            <CaretRight />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <CarriedBanner chatId={chatId} inherit={dash.data?.inherit} className="m-3" />
          <DashEmpty
            hasMessages={(dash.data?.messages ?? 0) > 0}
            onBuild={() => { void dash.refresh() }}
            building={dash.refreshing}
            error={dash.data?.lastError?.message ?? null}
          />
        </div>
        <EmptySettingsSheet chatId={chatId} open={settings} onClose={() => setSettings(false)} side="right" />
      </aside>
    )
  }

  const view = dash.view
  if (!view || !dash.focus) return null
  return (
    <div className="hidden h-full shrink-0 lg:block">
      <NoteBlocks ids={['dashboard']} />
      {away ? <HiddenRail chatId={chatId} /> : <DashStrip
        pins={pinState.pins}
        chatId={chatId}
        view={view}
        here={dash.here}
        focus={dash.focus}
        onFocus={dash.setFocus}
        onOpen={() => setWideOpen(true)}
        onNotebook={() => { setSettings(false); setNotebookSignal(Date.now()); setWideOpen(true) }}
        onRefresh={() => { void dash.refresh() }}
        onReload={() => { void dash.reload() }}
        refreshing={dash.refreshing}
        collapsed={!expanded}
        onCollapse={toggle}
        now={dash.now}
        avatars={avatars}
        onPortrait={portrait.open}
        userName={userName}
        width={width}
        onWidth={changeWidth}
        tabAsk={tabAsk}
      />}
      {/* inside the full dashboard while it is open, so its focus trap does not hold the dialog */}
      {!wideOpen && portrait.dialog}
      <Dialog
        open={wideOpen}
        onOpenChange={(o) => {
          if (o) { setWideOpen(true); return }
          // Esc in full screen goes back to the dialog first; the close button still closes
          if (full && !settings) { changeFull(false); return }
          void (async () => {
            if (settings && !(await guard.canLeave())) return
            setWideOpen(false)
            setSettings(false)
          })()
        }}
      >
        <DialogContent
          showCloseButton={false}
          className={cn('flex flex-col gap-0 overflow-hidden p-0 sm:max-w-none', settings && BACKSTAGE_SURFACE, full ? 'h-dvh max-h-dvh w-screen max-w-none rounded-none' : 'h-[min(920px,94dvh)] w-[min(1250px,95vw)]')}
          data-fullscreen={full ? 'true' : undefined}
        >
          <DialogHeader className="sr-only">
            <DialogTitle>{t('dash.title')}</DialogTitle>
          </DialogHeader>
          {settings ? (
            <DashSettings
              chatId={chatId}
              view={view}
              onBack={() => { void guard.canLeave().then((ok) => { if (ok) setSettings(false) }) }}
              onSaved={() => { void dash.reload() }}
              onDirty={guard.setDirty}
            />
          ) : (
            <DashWide
              pinState={pinState}
              chatId={chatId}
              notebookSignal={notebookSignal}
              view={view}
              focus={dash.focus}
              onFocus={dash.setFocus}
              onRefresh={() => { void dash.refresh() }}
              refreshing={dash.refreshing}
              here={dash.here}
              onReload={() => { void dash.reload() }}
              onSettings={() => setSettings(true)}
              onClose={() => setWideOpen(false)}
              onWorld={() => { setWideOpen(false); useApp.getState().focusWorldChat(chatId) }}
              fullscreen={full}
              onFullscreen={changeFull}
              now={dash.now}
              avatars={avatars}
              onPortrait={portrait.open}
              userName={userName}
            />
          )}
          {guard.dialog}
          {portrait.dialog}
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function DashPhoneMount({ chatId }: { chatId: string }) {
  const dash = useContext(DashCtx)
  const archived = useApp((s) => s.chats.find((c) => c.id === chatId)?.archived === true)
  const t = useT()
  const avatars = useAvatars(chatId, dash?.view?.order)
  const portrait = usePortraitEdit(avatars)
  const userName = useUserName(chatId)
  const away = useHiddenHere(useApp((s) => s.chats.find((c) => c.id === chatId)), 'dashboard')
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState(false)
  // the tab the sheet opens on: the one a change under the newest reply asked for, else Person
  const [tab, setTab] = useState<DashTabId>('person')
  const guard = useSettingsGuard()
  useDashOpenRequest(false, (target) => {
    setSettings(false)
    if (dash?.status === 'empty') return
    setTab(target?.tab ?? 'person')
    if (target?.who) dash?.setFocus(target.who)
    setOpen(true)
  })
  useDashOpenRequest(false, () => {
    if (dash?.status === 'empty') { setSettings(true); return }
    setOpen(true)
    setSettings(true)
  }, 'dashSettingsOpen')
  if (!dash || dash.status === 'absent' || dash.status === 'loading' || (archived && dash.status === 'empty')) return null

  if (dash.status === 'empty') {
    const hasMessages = (dash.data?.messages ?? 0) > 0
    const carriedBack = !!(dash.data?.inherit?.off && dash.data.inherit.canSwitch)
    // one short chip at most (the settings are in the menu's "Set up"); a chat with no messages has no bar at all
    return (
      <>
        {(hasMessages || carriedBack) && (
          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-b border-border bg-card px-2 py-1 lg:hidden">
            {carriedBack && <CarriedBack chatId={chatId} />}
            {hasMessages && (
              <Button size="sm" variant="outline" className="h-10 rounded-full" disabled={dash.refreshing} onClick={() => { void dash.refresh() }}>
                {dash.refreshing ? t('dash.refreshing') : t('dash.empty.build')}
              </Button>
            )}
          </div>
        )}
        <EmptySettingsSheet chatId={chatId} open={settings} onClose={() => setSettings(false)} side="bottom" />
      </>
    )
  }

  const view = dash.view
  if (!view || !dash.focus) return null
  return (
    <div className="lg:hidden">
      <NoteBlocks ids={['dashboard']} />
      {!away && <DashPhoneBar chatId={chatId} view={view} focus={dash.focus} onOpen={() => setOpen(true)} />}
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (o) { setOpen(true); return }
          void (async () => {
            if (settings && !(await guard.canLeave())) return
            setOpen(false)
            setSettings(false)
          })()
        }}
      >
        <DialogContent className={cn('flex h-[94dvh] max-h-[calc(100dvh-1rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(920px,96vw)]', settings && BACKSTAGE_SURFACE)}>
          {settings ? (
            <>
              <DialogHeader className="sr-only">
                <DialogTitle>{t('dash.set.title')}</DialogTitle>
              </DialogHeader>
              <DashSettings
                chatId={chatId}
                view={view}
                onBack={() => { void guard.canLeave().then((ok) => { if (ok) setSettings(false) }) }}
                onSaved={() => { void dash.reload() }}
                onDirty={guard.setDirty}
              />
            </>
          ) : (
            <>
              <DialogHeader className="shrink-0 flex-row items-center gap-2 px-4 pt-4 pr-12 pb-2">
                <DialogTitle className="min-w-0 flex-1 font-heading">{t('dash.title')}</DialogTitle>
                <Button variant="ghost" size="icon-sm" onClick={() => { void dash.refresh() }} disabled={dash.refreshing} aria-label={t('dash.refresh')} title={t('dash.refresh')} className="size-10 rounded-none">
                  <ArrowClockwise className={cn(dash.refreshing && 'animate-spin')} />
                </Button>
                <PlaceHelp place="dashboard" className="rounded-none" />
                <Button data-guide="dash.settings" variant="ghost" size="icon-sm" onClick={() => setSettings(true)} aria-label={t('dash.set.open')} title={t('dash.set.open')} className="size-10 rounded-none">
                  <GearSix />
                </Button>
              </DialogHeader>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <DashPhoneSheet
                  chatId={chatId}
                  view={view}
                  here={dash.here}
                  focus={dash.focus}
                  onFocus={dash.setFocus}
                  onReload={() => { void dash.reload() }}
                  now={dash.now}
                  avatars={avatars}
                  onPortrait={portrait.open}
                  userName={userName}
                  tab={tab}
                  onTab={setTab}
                />
              </div>
            </>
          )}
          {guard.dialog}
          {portrait.dialog}
        </DialogContent>
      </Dialog>
    </div>
  )
}
