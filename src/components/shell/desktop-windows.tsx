import { useRef, useState, useSyncExternalStore } from 'react'
import { ArrowCounterClockwise, CircleHalf, DotsSixVertical, DotsThree, Minus, PushPin, X } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { WindowTools } from '@/components/ui/window-tools'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import { SectionHostProvider } from '@/components/shell/section-page'
import { sectionItemOf } from '@/components/shell/sections'
import { useT } from '@/hooks/use-t'
import { useApp, type ViewKey } from '@/lib/store'
import { useCanvasBoard } from '@/lib/canvas-board'
import { useWorldTop } from '@/lib/world-nav'
import { RAIL_HUES } from '@/components/shell/rail-hues'
import { bookUnsaved, cardUnsaved, personaUnsaved, watchUnsaved } from '@/lib/leave-guard'
import { cn } from '@/lib/utils'
import { SectionHelp } from '@/components/guide/place-help'

/** Windows sit above the page (the dim layer is z-30) and below menus, tooltips and confirm dialogs (z-50). */
const BASE_Z = 31

function useWindowTitle() {
  const t = useT()
  const canvas = useCanvasBoard()
  const world = useWorldTop()
  return (key: ViewKey) => {
    const item = sectionItemOf(key, canvas, world)
    return { item, label: item ? t(item.labelKey) : '' }
  }
}

/** What a window is seldom asked for: kept out of its title bar, with words beside the icons. */
function WindowMenu({ name, reset }: { name: ViewKey; reset: () => void }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const dim = useApp((s) => s.windowDim)
  const pinned = useApp((s) => s.pinnedWindows.includes(name))
  const app = useApp.getState
  const row = 'h-9 w-full justify-start gap-2.5 px-2 font-normal'
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={
        <Button variant="ghost" size="icon-sm" data-guide="window.edit" aria-label={t('window.more')} title={t('window.more')}><DotsThree weight="bold" /></Button>
      } />
      <PopoverContent align="end" className="w-72 gap-0.5 p-1.5">
        <Button variant="ghost" className={cn(row, pinned && 'text-cta')} aria-pressed={pinned} onClick={() => app().togglePinWindow(name)}>
          <PushPin weight={pinned ? 'fill' : 'regular'} aria-hidden="true" /> {t(pinned ? 'window.unpin' : 'window.pin')}
        </Button>
        <Button variant="ghost" className={row} onClick={() => { setOpen(false); app().minimizeWindow(name) }}>
          <Minus aria-hidden="true" /> {t('window.minimize')}
        </Button>
        <Button variant="ghost" className={row} onClick={() => { setOpen(false); reset() }}>
          <ArrowCounterClockwise aria-hidden="true" /> {t('window.resetPlace')}
        </Button>
        <label className="mt-1 block border-t border-border px-2 pt-2.5 pb-1.5 text-sm">
          <span className="flex items-center gap-2.5">
            <CircleHalf className="size-4" aria-hidden="true" /> {t('window.dim')}
            <span className="ml-auto tabular-nums text-muted-foreground">{Math.round(dim * 100)}%</span>
          </span>
          <input type="range" min={0} max={70} step={5} value={Math.round(dim * 100)} className="mt-2 w-full accent-primary"
            onChange={(e) => app().setWindowDim(Number(e.target.value) / 100)} />
        </label>
      </PopoverContent>
    </Popover>
  )
}

const DOCK_KEY = 'vertep.dock.v1'
function readDock(): { x: number; y: number } | null {
  try {
    const p = JSON.parse(localStorage.getItem(DOCK_KEY) ?? 'null')
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null
  } catch { return null /* local storage is optional */ }
}

/** The minimised windows. It starts at the bottom middle and goes wherever it is dragged, chips and all. */
function Dock({ children }: { children: React.ReactNode }) {
  const t = useT()
  const [at, setAt] = useState(readDock)
  const dragged = useRef(false)
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const box = e.currentTarget.getBoundingClientRect()
    const from = { x: e.clientX, y: e.clientY }
    let next: { x: number; y: number } | null = null
    dragged.current = false
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - from.x
      const dy = ev.clientY - from.y
      if (!dragged.current && Math.abs(dx) < 4 && Math.abs(dy) < 4) return
      dragged.current = true
      next = { x: Math.min(Math.max(box.left + dx, 4), innerWidth - box.width - 4), y: Math.min(Math.max(box.top + dy, 4), innerHeight - box.height - 4) }
      setAt(next)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      try { if (next) localStorage.setItem(DOCK_KEY, JSON.stringify(next)) } catch { /* session only */ }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  // a saved place from a larger screen must not leave the dock out of reach
  const style = at ? { left: Math.min(at.x, innerWidth - 120), top: Math.min(at.y, innerHeight - 48) } : undefined
  return (
    <div data-window-dock="" title={t('window.dockMove')} onPointerDown={down} style={style}
      // the click that ends a drag must not restore or close a window
      onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false } }}
      className={cn('fixed z-[46] flex max-w-[90vw] cursor-move touch-none select-none items-center gap-1 overflow-x-auto rounded-lg border border-border bg-popover p-1 shadow-lg',
        !at && 'bottom-2 left-1/2 -translate-x-1/2')}>
      <DotsSixVertical aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      {children}
    </div>
  )
}

/**
 * Desktop sections as windows: several at once, none of them modal, so the rail and the page behind stay usable.
 * The store's drawer path is the stacking order (last is in front); pinned windows stay above the others.
 */
export function DesktopWindows({ render, surface }: {
  render: (key: ViewKey) => React.ReactNode
  surface: string
}) {
  const drawer = useApp((s) => s.drawer)
  const parents = useApp((s) => s.drawerParents)
  const pinned = useApp((s) => s.pinnedWindows)
  const minimized = useApp((s) => s.minimizedWindows)
  const dim = useApp((s) => s.windowDim)
  const unsavedCard = useSyncExternalStore(watchUnsaved, cardUnsaved, cardUnsaved)
  const unsavedPersona = useSyncExternalStore(watchUnsaved, personaUnsaved, personaUnsaved)
  const unsavedBook = useSyncExternalStore(watchUnsaved, bookUnsaved, bookUnsaved)
  const escaped = useRef<Event | null>(null)
  const t = useT()
  const title = useWindowTitle()
  if (!drawer) return null

  const path = [...parents, drawer]
  const order = [...path.filter((k) => !pinned.includes(k)), ...path.filter((k) => pinned.includes(k))]
  const hidden = path.filter((k) => minimized.includes(k))
  const shown = order.filter((k) => !minimized.includes(k))
  const app = useApp.getState
  return (
    <>
      {hidden.length < path.length && dim > 0 && (
        <div aria-hidden="true" data-window-dim="" className="pointer-events-none fixed inset-0 z-30 bg-black" style={{ opacity: dim }} />
      )}
      {/* a fixed DOM order: bringing a window to the front must never remount what is in it */}
      {[...path].sort().map((key) => {
        const { item, label } = title(key)
        const isPinned = pinned.includes(key)
        const backstage = item?.tier === 'backstage'
        return (
          <Dialog key={key} open modal={false} disablePointerDismissal onOpenChange={(open, details) => {
            // Escape reaches every open window: only the front one answers it
            if (open) return
            if (details?.reason === 'escape-key') {
              // closing it makes the next window the front one, which then gets the same key press
              if (key !== app().drawer || escaped.current === details.event) return
              escaped.current = details.event
            }
            app().closeWindow(key)
          }}>
            <DialogContent
              data-window={key}
              data-front={key === drawer || undefined}
              data-tier={item?.tier}
              overlayClassName="hidden"
              style={{ zIndex: BASE_Z + order.indexOf(key) }}
              onPointerDownCapture={(e) => {
                // the close and minimise buttons must not first pull their window to the front
                if (!(e.target as Element).closest('[data-window-close]')) app().focusWindow(key)
              }}
              className={cn(
                'flex h-[84dvh] max-h-none w-[min(1180px,88vw)] max-w-none flex-col gap-0 overflow-hidden border border-border bg-background p-0 sm:max-w-none',
                key === drawer && 'border-primary/50 shadow-2xl',
                backstage && surface,
                minimized.includes(key) && 'hidden',
              )}
            >
              <div data-guide={`${key}.title`} className="flex h-12 shrink-0 items-center gap-1 border-b border-border pr-12 pl-3">
                <DialogTitle className="flex min-w-0 flex-1 items-center gap-2 font-heading text-lg">
                  {item && <item.icon className={cn('size-4.5 shrink-0', RAIL_HUES[item.hue])} aria-hidden="true" />}
                  <span className="truncate">{label}</span>
                  {isPinned && <PushPin weight="fill" className="size-3.5 shrink-0 text-cta" aria-label={t('window.pinned')} />}
                  {(key === 'personas' ? unsavedPersona : key === 'lorebooks' ? unsavedBook : unsavedCard && (key === 'characters' || key === 'groups')) && (
                    <span role="img" aria-label={t('window.unsaved')} title={t('window.unsaved')} className="size-2 shrink-0 rounded-full bg-amber-500" />
                  )}
                </DialogTitle>
                <SectionHelp section={key} />
                <WindowTools windowed name={key} index={shown.indexOf(key)} total={shown.length} menu={(reset) => <WindowMenu name={key} reset={reset} />} />
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">
                <SectionHostProvider value="drawer"><ErrorBoundary resetKey={key}>{render(key)}</ErrorBoundary></SectionHostProvider>
              </div>
            </DialogContent>
          </Dialog>
        )
      })}
      {hidden.length > 0 && (
        <Dock>
          {hidden.map((key) => (
            <span key={key} className="flex shrink-0 items-center rounded-md border border-border">
              <Button variant="ghost" size="sm" className="max-w-48" title={t('window.restore')} onClick={() => app().focusWindow(key)}>
                <span className="truncate">{title(key).label}</span>
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={`${t('ui.close')} · ${title(key).label}`} onClick={() => app().closeWindow(key)}>
                <X />
              </Button>
            </span>
          ))}
        </Dock>
      )}
    </>
  )
}
