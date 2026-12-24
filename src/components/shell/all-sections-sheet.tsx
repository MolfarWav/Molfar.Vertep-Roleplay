// The phone's "All sections" sheet: the rail's four groups as headings, every section one tap away. One sheet for the
// tab bar's "More" and for the chat's Menu (which has no tab bar under it, so Chats and Characters are listed there too).
import { useEffect } from 'react'
import { create } from 'zustand'
import { Question, Tray } from '@phosphor-icons/react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/use-t'
import { useCanvasBoard } from '@/lib/canvas-board'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'
import { useWorldTop } from '@/lib/world-nav'
import { GUIDE_MORE_CLOSE_EVENT, GUIDE_MORE_EVENT, guideTarget } from '@/components/guide/events'
import { useInbox, useInboxBadge } from '@/components/shell/inbox'
import { HUBS, hubItem, hubTitleKey, openHubItem, type Hub, type HubItemId } from '@/components/shell/hubs'
import { NeedsYouBadge, useSectionAttention } from '@/components/shell/needs-you-badge'
import { RAIL_HUES, RAIL_TILES } from '@/components/shell/rail-hues'
import { PHONE_TAB_KEYS, itemActive } from '@/components/shell/sections'
import { useMemoryOverview } from '@/components/world/world-memory'

export const useAllSections = create<{ open: boolean; setOpen: (open: boolean) => void }>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}))

/** The tiles of a group: what the tab bar already holds is left out while the bar is there. */
export const hubTiles = (hub: Hub, inChat: boolean): HubItemId[] =>
  hub.items.filter((id) => inChat || !(PHONE_TAB_KEYS as readonly string[]).includes(id))

export function AllSectionsSheet() {
  const t = useT()
  const { open, setOpen } = useAllSections()
  const view = useApp((s) => s.view)
  const drawer = useApp((s) => s.drawer)
  const canvas = useCanvasBoard()
  const world = useWorldTop()
  const { total: waiting, failures } = useInboxBadge()
  // "Show me" for a tip whose target sits in the sheet opens it, so the spotlight has something to point at
  useEffect(() => {
    const show = () => setOpen(true)
    const hide = () => setOpen(false)
    window.addEventListener(GUIDE_MORE_EVENT, show)
    window.addEventListener(GUIDE_MORE_CLOSE_EVENT, hide)
    return () => { window.removeEventListener(GUIDE_MORE_EVENT, show); window.removeEventListener(GUIDE_MORE_CLOSE_EVENT, hide) }
  }, [setOpen])
  const row = 'h-12 w-full justify-start gap-3 rounded-lg px-3 font-heading text-[15px] font-normal'

  return (
    <Sheet open={open} onOpenChange={(o, d) => { if (!o && guideTarget(d?.event)) return; setOpen(o) }}>
      <SheetContent side="bottom" data-testid="all-sections" className="gap-0 data-[side=bottom]:max-h-[calc(var(--vvh,100dvh)-2rem)]">
        <SheetHeader className="shrink-0 pb-2">
          <SheetTitle>{t('nav.allSections')}</SheetTitle>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          <Button variant="outline" data-guide="nav.inbox" className={cn(row, 'shrink-0')}
            onClick={() => { setOpen(false); useInbox.getState().setFilter('all'); useInbox.getState().setOpen(true) }}>
            <Tray className={cn('size-5', RAIL_HUES.sky)} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-left">{t('inbox.button')}</span>
            <NeedsYouBadge count={waiting} failed={failures > 0} />
          </Button>
          {HUBS.map((hub) => {
            const Icon = hub.icon ?? hubItem(hub.items[0])!.icon
            return (
              <section key={hub.key} aria-label={t(hub.key)}>
                <h3 className="mb-2 flex items-center gap-2 font-heading text-[17px] leading-tight">
                  <Icon className={cn('size-4.5', RAIL_HUES[hub.hue])} aria-hidden="true" />{t(hub.key)}
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {hubTiles(hub, view === 'chat').map((id) => {
                    const item = hubItem(id)
                    if (!item) return null
                    const active = !id.startsWith('new-') && itemActive(item, (drawer ?? view) === item.key, canvas, world)
                    return (
                      <button
                        key={id}
                        type="button"
                        data-guide={`nav.${id}`}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => { setOpen(false); openHubItem(id, item, canvas, world) }}
                        className={cn(
                          'flex min-h-[68px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg border px-1 py-1.5 text-center text-caption leading-tight text-foreground outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring',
                          RAIL_TILES[item.hue], active && 'ring-2 ring-cta',
                        )}
                      >
                        <span className="relative inline-flex">
                          <item.icon className={cn('size-5', RAIL_HUES[item.hue])} aria-hidden="true" />
                          {id === 'litopys' && <LibraryDot />}
                          {id === 'dm' && <DmDot />}
                        </span>
                        {/* the group's heading says whose gallery it is: the tile keeps the short name */}
                        <span className="max-w-full break-words">{t(id.startsWith('new-') ? hubTitleKey(id, item) : item.labelKey)}</span>
                      </button>
                    )
                  })}
                </div>
              </section>
            )
          })}
          <Button variant="outline" data-guide="nav.help" className={cn(row, 'shrink-0')}
            onClick={() => { useApp.getState().setGuideHelpOpen(true); setOpen(false) }}>
            <Question className={cn('size-5', RAIL_HUES.zinc)} aria-hidden="true" />{t('guide.help')}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function LibraryDot() {
  return <NeedsYouBadge count={useSectionAttention('litopys')} dot />
}

/** The World DM's Memory proposals that wait (the DM tab's dot), on the DM tile; read only while the sheet is open. */
function DmDot() {
  return <NeedsYouBadge count={useMemoryOverview()?.waiting ?? 0} dot />
}
