import { useEffect, useRef, useState, type ReactNode, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowClockwise, ArrowsOut, CaretLeft, CaretRight, SquaresFour } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
import { noteCounts, sortedThreads, type DashView } from '@/lib/dashboard'
import { useT } from '@/hooks/use-t'
import { CarriedBanner } from './dash-carried'
import { AgeText, FooterLine, LiveDot, Notices, TONE, useTx } from './dash-common'
import { DashTabs, DashTop, SinceRow, HerePanel, NotesPanel, PersonPanel, QuestsPanel, type DashTabId } from './dash-tabs'
import { clampStripWidth, STRIP_DEFAULT, STRIP_MAX, STRIP_MIN, stripWeatherSize } from '@/lib/dash-strip-width'
import { WindowTools } from '@/components/ui/window-tools'
import { LayoutBar, LayoutGrid, useLayoutMode, useUk, type LayoutItem } from '@/components/ui/layout-grid'
import { HiddenRow } from '@/components/molfar/hidden-row'
import { restoreHidden } from '@/lib/look/commit'
import { NoteBlocks, useChatLook } from '@/lib/look/preview'
import { useApp } from '@/lib/store'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { DISPOSITION } from '@/lib/soul'
import { outfitOf } from '@/lib/dash-outfit'
import { sinceChanges } from '@/lib/dash-changes'
import { SignedBar } from './dash-bars'
import { Constellation } from './constellation'
import { useChangeSummary } from './change-chips'
import { PIN_BLOCKS, STRIP_LAYOUT, type DashPin } from './dash-pins'
import { useMeanwhileLine } from './dash-meanwhile'
import { MeanwhileWindow } from '@/components/world/meanwhile-window'
import { useMeanwhile } from '@/lib/meanwhile'
import type { WorldHere } from '@/lib/world'

const STRIP_TABS: DashTabId[] = ['person', 'here', 'quests', 'notes']

/**
 * The drag handle on the strip's left edge. Pointer drag, arrow keys (Left widens, Right narrows, Shift for
 * bigger steps), double click for the default. `onWidth(n, final)`: final is true when the change is done.
 */
export function StripHandle({ width, onWidth }: { width: number; onWidth: (n: number, final: boolean) => void }) {
  const t = useT()
  const drag = useRef<{ x: number; w: number } | null>(null)
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    drag.current = { x: e.clientX, w: width }
    e.currentTarget.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (d) onWidth(clampStripWidth(d.w + (d.x - e.clientX)), false)
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    drag.current = null
    onWidth(clampStripWidth(d.w + (d.x - e.clientX)), true)
  }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 40 : 10
    if (e.key === 'ArrowLeft') onWidth(clampStripWidth(width + step), true)
    else if (e.key === 'ArrowRight') onWidth(clampStripWidth(width - step), true)
    else if (e.key === 'Home') onWidth(STRIP_MIN, true)
    else if (e.key === 'End') onWidth(STRIP_MAX, true)
    else return
    e.preventDefault()
  }
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t('dash.strip.resize')}
      aria-valuemin={STRIP_MIN}
      aria-valuemax={STRIP_MAX}
      aria-valuenow={width}
      tabIndex={0}
      title={t('dash.strip.resize')}
      data-testid="dash-strip-handle"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
      onDoubleClick={() => onWidth(STRIP_DEFAULT, true)}
      className="group absolute inset-y-0 -left-1 z-20 flex w-2 cursor-col-resize touch-none items-center justify-center outline-none"
    >
      <span className="h-10 w-0.5 bg-border group-hover:bg-cta group-focus-visible:bg-cta group-active:bg-cta" aria-hidden="true" />
    </div>
  )
}

function PinRow({ id, label, count, children, onClick }: {
  id: DashPin
  label?: string
  count?: number | string
  children: ReactNode
  onClick: () => void
}) {
  const t = useT()
  const [key, Icon, tone] = PIN_BLOCKS[id]
  return (
    <button
      type="button"
      data-testid={`dash-summary-${id}`}
      className={cn('flex min-w-0 flex-col gap-1 rounded-md border px-3 py-2 text-left hover:border-cta focus-visible:ring-2 focus-visible:ring-cta', TONE[tone].bar, 'bg-transparent')}
      onClick={onClick}
    >
      <span className={cn('flex w-full min-w-0 items-center gap-2 text-sm font-semibold', TONE[tone].text)}>
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{label || t(key)}</span>
        <span className="max-w-[45%] truncate font-normal">{count}</span>
        <CaretRight className="size-3 shrink-0" aria-hidden="true" />
      </span>
      {typeof children === 'string' ? <span className="line-clamp-2 w-full text-sm break-words">{children}</span> : children}
    </button>
  )
}

export function DashStrip({ pins, chatId, view, here, focus, onFocus, onOpen, onNotebook, onRefresh, onReload, refreshing, collapsed, onCollapse, now, avatars, onPortrait, width, onWidth, tabAsk }: {
  pins: DashPin[]
  chatId: string
  view: DashView
  here: WorldHere | null
  focus: string
  onFocus: (name: string) => void
  onOpen: () => void
  /** open the wide view on the focused character, the notebook in view */
  onNotebook: () => void
  onRefresh: () => void
  /** read the state and the World DM's records again (after the DM was switched on) */
  onReload: () => void
  refreshing: boolean
  collapsed: boolean
  onCollapse: () => void
  now: number
  avatars: Record<string, string | undefined>
  /** opens the portrait dialog for a name (a click on the focused character's avatar) */
  onPortrait?: (name: string) => void
  userName: string
  width: number
  onWidth: (n: number, final: boolean) => void
  /** a tab asked for from outside (a change under the newest reply); `n` changes with every ask */
  tabAsk?: { tab: DashTabId; n: number } | null
}) {
  const t = useT()
  const tx = useTx()
  const [tab, setTab] = useState<DashTabId>('person')
  const [open, setOpen] = useState(false)
  const [priority, setPriority] = useState<'outfit' | 'mood'>()
  const [meanwhileOpen, setMeanwhileOpen] = useState(false)
  const meanwhile = useMeanwhile(chatId)
  const meanwhileLine = useMeanwhileLine(meanwhile)
  const openTab = (id: DashTabId, first?: 'outfit' | 'mood') => {
    setTab(id)
    setPriority(first)
    setOpen(true)
  }
  useEffect(() => {
    if (!tabAsk) return
    setTab(tabAsk.tab)
    setPriority(undefined)
    setOpen(true)
  }, [tabAsk])
  const summary = useChangeSummary()
  const layout = useLayoutMode(STRIP_LAYOUT)
  // what this chat puts away (chat meta `look`), on top of what the device's layout does
  const chat = useApp((s) => s.chats.find((c) => c.id === chatId))
  const away = useChatLook(chat)?.hidden ?? []
  // a block's side pulled past the panel pulls the panel with it
  const widthBefore = useRef<number | null>(null)
  const widen = (extra: number, final: boolean) => {
    widthBefore.current ??= width
    onWidth(clampStripWidth(widthBefore.current + extra), final)
    if (final) widthBefore.current = null
  }
  const uk = useUk()
  const char = view.chars[focus]
  if (!char) return null
  const constName = tx('dash.const', char.constellation)

  if (collapsed) {
    return (
      <div className="flex h-full w-7 shrink-0 flex-col items-center gap-3 border-l border-border bg-card py-2">
        <button
          type="button"
          onClick={onCollapse}
          aria-label={t('dash.expand')}
          title={t('dash.expand')}
          className="rounded-none p-1 text-muted-foreground hover:text-foreground"
        >
          <CaretLeft className="size-4" />
        </button>
        <div
          className="max-h-full overflow-hidden whitespace-nowrap font-heading text-[12px] text-muted-foreground"
          style={{ writingMode: 'vertical-rl' }}
        >
          {constName}
        </div>
      </div>
    )
  }

  const changes = sinceChanges(view, here, focus)
  const quests = sortedThreads(view.threads).filter((q) => q.status === 'open' && !q.parent)
  const firstQuest = quests.find((q) => q.kind === 'main') ?? quests[0]
  const outfit = outfitOf(focus, char, here)
  const notes = noteCounts(char)
  const top = { view, here, focus, onFocus, avatars, onPortrait, weatherSize: stripWeatherSize(width), onTab: openTab, changes: false }
  const pinned = (id: DashPin, node: ReactNode): LayoutItem[] =>
    pins.includes(id) ? [{ id, label: t(PIN_BLOCKS[id][0]), minSpan: 12, content: <div className="flex flex-col px-2 pt-2">{node}</div> }] : []
  const blocks: LayoutItem[] = [
    ...(pins.includes('clock') && view.clock ? [{ id: 'clock', label: t(PIN_BLOCKS.clock[0]), minSpan: 12, content: <DashTop {...top} portraits={false} /> }] : []),
    ...(pins.includes('people') ? [{ id: 'people', label: t(PIN_BLOCKS.people[0]), minSpan: 12, content: <DashTop {...top} clock={false} /> }] : []),
    ...(changes.length > 0 ? pinned('changes', (
      <PinRow id="changes" count={changes.length} onClick={() => openTab('person')}>
        {summary(changes)}
      </PinRow>
    )) : []),
    ...pinned('attitude', (
      <PinRow id="attitude" label={focus} count={constName} onClick={() => openTab('person')}>
        <div className="grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2">
          <Constellation stats={char.stats} prevStats={char.prev?.stats} id={char.constellation} prevId={char.prevConstellation} size={84} />
          <div className="flex min-w-0 flex-col gap-1">
            {DISPOSITION.map((stat) => (
              <SignedBar key={stat} stat={stat} value={char.stats[stat]} prev={char.prev?.stats[stat]} compact slim />
            ))}
          </div>
        </div>
      </PinRow>
    )),
    ...pinned('quests', (
      <PinRow id="quests" count={quests.length} onClick={() => openTab('quests')}>
        {firstQuest?.text || t('dash.threads.none')}
      </PinRow>
    )),
    ...(meanwhile ? pinned('meanwhile', (
      <PinRow id="meanwhile" onClick={() => setMeanwhileOpen(true)}>
        {meanwhileLine}
      </PinRow>
    )) : []),
    ...pinned('here', (
      <PinRow id="here" onClick={() => openTab('here')}>
        {view.clock?.place || t('dash.here.unrecorded')}
      </PinRow>
    )),
    ...pinned('mood', (
      <PinRow id="mood" onClick={() => openTab('person', 'mood')}>
        {char.mood || char.condition || char.goal || '—'}
      </PinRow>
    )),
    ...pinned('outfit', (
      <PinRow id="outfit" onClick={() => openTab('person', 'outfit')}>
        {[...outfit.hands, ...outfit.wearing, ...outfit.carried.map((item) => item.what)].join(' · ') || '—'}
      </PinRow>
    )),
    ...pinned('notes', (
      <PinRow id="notes" onClick={onNotebook}>
        {t('dash.notes.about', { n: notes.about })} · {t('dash.notes.heard', { n: notes.heard })}
      </PinRow>
    )),
  ]
  const awayHere = blocks.filter((b) => away.includes('strip-' + b.id))
  return (
    <aside className="relative flex h-full shrink-0 flex-col border-l border-border bg-card" style={{ width }} aria-label={t('dash.title')} data-testid="dash-strip">
      <StripHandle width={width} onWidth={onWidth} />
      <MeanwhileWindow chatId={chatId} open={meanwhileOpen} onOpenChange={setMeanwhileOpen} />
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
        <span className="font-heading text-[15px]">{t('dash.title')}</span>
        <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap font-mono text-caption text-muted-foreground">
          <LiveDot at={view.at} now={now} />
          <AgeText at={view.at} now={now} />
        </span>
        <Button variant="ghost" size="icon-xs" onClick={onRefresh} disabled={refreshing} aria-label={t('dash.refresh')} title={t('dash.refresh')} className="ml-auto rounded-none">
          <ArrowClockwise className={cn(refreshing && 'animate-spin')} />
        </Button>
        <Button variant="ghost" size="icon-xs" onClick={onCollapse} aria-label={t('dash.collapse')} title={t('dash.collapse')} className="rounded-none">
          <CaretRight />
        </Button>
      </div>

      {/* the way into the full dashboard sits on top, in the accent colour: at the bottom of a long strip it went unseen */}
      <div className="flex shrink-0 flex-wrap gap-1 border-b border-border px-2 py-2">
        <Button variant="outline" size="sm" className="min-w-0 flex-1 rounded-none border-cta text-cta" onClick={onOpen}>
          <ArrowsOut aria-hidden="true" />
          {t('dash.open')}
        </Button>
        {/* a labelled button: a bare icon in the header went unseen */}
        <Button variant={layout.editing ? 'tonal' : 'outline'} size="sm" className="shrink-0 rounded-none" onClick={layout.toggle}
          aria-pressed={layout.editing} data-testid="dash-strip-arrange" title={t('u.dashStrip.customizeLayout')}>
          <SquaresFour aria-hidden="true" />
          {t('u.dashStrip.customize')}
        </Button>
      </div>

      {layout.editing && <LayoutBar mode={layout} />}
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col" style={{ width: width - 1 }}>
          {view.inherit && <CarriedBanner chatId={chatId} inherit={view.inherit} className="m-3" />}
          <LayoutGrid mode={layout} items={away.length ? blocks.filter((b) => !away.includes('strip-' + b.id)) : blocks} columns={24} compactAt={0} onWiden={widen} className={cn('gap-0 pb-2 empty:hidden', layout.editing && 'px-1.5')} />
          <NoteBlocks ids={blocks.map((b) => 'strip-' + b.id)} />
          {awayHere.length > 0 && <HiddenRow here names={awayHere.map((b) => b.label)} className="mx-2 mt-0 mb-2" onRestore={() => void restoreHidden(chatId)} />}
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(1080px,94vw)]">
              <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2 pr-12">
                <DialogTitle className="min-w-0 flex-1 truncate">
                {t('dash.title')} · {focus}
                </DialogTitle>
                <WindowTools name="scene-state" />
              </div>
              <div className="min-h-0 overflow-y-auto overscroll-contain">
                {tab === 'person' && <SinceRow changes={changes} onPick={(change) => {
                  if (change.who) onFocus(change.who)
                  openTab(change.tab, change.kind === 'carry' ? 'outfit' : change.kind === 'mood' ? 'mood' : undefined)
                }} />}
                <DashTabs
                  tabs={STRIP_TABS}
                  value={tab}
                  onValueChange={openTab}
                  view={view}
                  here={here}
                  focus={focus}
                  render={(id, editing, resetToken) =>
                    id === 'person' ? (
                      <PersonPanel editing={editing} resetToken={resetToken} priority={priority} view={view} here={here} chatId={chatId} onReload={onReload} focus={focus} onFocus={onFocus} avatars={avatars} />
                    ) : id === 'here' ? (
                      <HerePanel editing={editing} resetToken={resetToken} view={view} here={here} chatId={chatId} onReload={onReload} focus={focus} onFocus={onFocus} />
                    ) : id === 'quests' ? (
                      <QuestsPanel editing={editing} resetToken={resetToken} full allPlans view={view} chatId={chatId} focus={focus} onReload={onReload} />
                    ) : (
                      <NotesPanel editing={editing} resetToken={resetToken} view={view} focus={focus} onNotebook={() => { setOpen(false); onNotebook() }} />
                    )
                  }
                />
              </div>
            </DialogContent>
          </Dialog>
          <div className="flex flex-col gap-2 px-3 py-2.5 empty:hidden">
            <Notices view={view} />
          </div>
        </div>
      </ScrollArea>

      <div className="shrink-0 border-t border-border px-3 py-2">
        <FooterLine view={view} chatId={chatId} />
      </div>
    </aside>
  )
}
