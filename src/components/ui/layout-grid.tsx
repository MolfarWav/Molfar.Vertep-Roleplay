import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type PointerEvent, type KeyboardEvent } from 'react'
import { ArrowCounterClockwise, ArrowUUpLeft, XCircle, DotsSixVertical, Layout as LayoutIcon, Check, PushPin, CaretDown, CaretRight, Rows, SquaresFour, BoundingBox, GridFour } from '@phosphor-icons/react'
import { Button } from './button'
import { cn } from '@/lib/utils'
import { useApp } from '@/lib/store'
import { useIsDesktop } from '@/hooks/use-mobile'
import { beginSession, cancelSession, endSession, layoutChanged, remember, restoreDefaults, sessionState, undoStep, useLayoutVersion } from '@/lib/layout-history'
import { resolveLanguage } from '@/lib/i18n'
import { arrangement, dragFree, fitFree, layoutOrder, MIN_BLOCK_HEIGHT, moveBlock, toFront, type Arrangement, type FreeRect } from '@/lib/layout-state'
import { layoutKey, loadLayout } from '@/lib/layout-store'
import { LK_VIEWS } from '@/lib/look/pack.js'
import { useLookPreview, useNoteLayout } from '@/lib/look/preview'
import { HiddenRow } from '@/components/molfar/hidden-row'
import { LookButton } from '@/components/molfar/look-button'
import { useT } from '@/hooks/use-t'

const keyFor = layoutKey
const load = loadLayout

const SWITCHES = ['.accordion', '.stack', '.free']
const isSwitch = (key: string) => SWITCHES.some(suffix => key.endsWith(suffix))
/** What a key holds in the factory layout. */
const factory = (key: string) => !key.startsWith(keyFor('')) ? null : isSwitch(key) ? '0' : JSON.stringify(arrangement(null))

/** `extra` are other storage keys the same "Customize layout" button arranges (a button row, a tab order). */
export function useLayoutMode(id: string, extra: string[] = []) {
  const [editing, setEditing] = useState(false)
  useLayoutVersion()
  const keys = [keyFor(id), ...SWITCHES.map(suffix => keyFor(id) + suffix), ...extra]
  const list = keys.join('|')
  useEffect(() => {
    if (!editing) return
    beginSession(id, list.split('|'))
    return () => endSession(id)
  }, [editing, id, list])
  const flag = (suffix: string) => {
    try { return localStorage.getItem(keyFor(id) + suffix) === '1' } catch { return false }
  }
  const set = (suffix: string) => (next: boolean) => {
    remember(id)
    try { localStorage.setItem(keyFor(id) + suffix, next ? '1' : '0') } catch { /* session only */ }
    layoutChanged()
  }
  return { id, editing, accordion: flag('.accordion'), foldable: set('.accordion'), stacked: flag('.stack'), stack: set('.stack'),
    free: flag('.free'), setFree: set('.free'), toggle: () => setEditing(!editing), ...sessionState(id),
    undo: () => undoStep(id), cancel: () => cancelSession(id), reset: () => restoreDefaults(id, factory) }
}
export type LayoutMode = ReturnType<typeof useLayoutMode>
export interface LayoutItem { id: string; label: string; content: ReactNode; span?: number; minSpan?: number }
export const useUk = () => useApp(s => resolveLanguage(s.settings.language) === 'uk')

/** Take back the last step, take back this whole session, or return to the factory layout. */
export function LayoutHistoryButtons({ mode }: { mode: LayoutMode }) {
  const t = useT()
  const uk = useUk()
  return <>
    <Button type="button" variant="ghost" size="sm" disabled={!mode.canUndo} onClick={mode.undo}
      title={t('u.layoutGrid.undoLastTitle')}><ArrowUUpLeft />{t('u.layoutGrid.stepBack')}</Button>
    <Button type="button" variant="ghost" size="sm" disabled={!mode.changed} onClick={mode.cancel}
      title={t('u.layoutGrid.beforeArrangingTitle')}><XCircle />{t('u.layoutGrid.undoChanges')}</Button>
    <Button type="button" variant="ghost" size="sm" onClick={mode.reset}
      title={t('u.layoutGrid.factoryTitle')}><ArrowCounterClockwise />{t('u.layoutGrid.default')}</Button>
  </>
}

/** The bar of a row or column that is being arranged and has no toolbar of its own. */
export function LayoutBar({ mode, className, children }: { mode: LayoutMode; className?: string; children?: ReactNode }) {
  const t = useT()
  const uk = useUk()
  return <div className={cn('flex flex-wrap items-center justify-end gap-1 border-b border-border bg-card px-2 py-1', className)} data-layout-toolbar={mode.id}>
    <span className="mr-auto text-caption text-muted-foreground">{t('u.layoutGrid.dragToRearrange')}</span>
    {children}
    <LookButton view={mode.id} />
    <LayoutHistoryButtons mode={mode} />
    <Button type="button" variant="outline" size="sm" onClick={mode.toggle}
      className="shrink-0 gap-1.5 border-cta/70 text-cta hover:bg-cta/10 hover:text-cta"><Check />{t('u.layoutGrid.done')}</Button>
  </div>
}

export function LayoutToolbar({ mode, className, children }: { mode: LayoutMode; className?: string; children?: ReactNode }) {
  const t = useT()
  const uk = useUk()
  const label = mode.editing ? t('u.layoutGrid.done') : (uk ? 'Налаштувати макет' : 'Customize layout')
  return <div className={cn('flex flex-wrap items-center justify-end gap-1', className)} data-layout-toolbar={mode.id}>
    {mode.editing && <>
      <div role="group" aria-label={t('u.layoutGrid.howBlocksPlaced')} className="flex items-center rounded-lg border border-border p-0.5 max-md:hidden">
        <Button type="button" variant={mode.free ? 'ghost' : 'tonal'} size="sm" aria-pressed={!mode.free} onClick={() => mode.setFree(false)}
          title={t('u.layoutGrid.snapGridTitle')}>
          <GridFour />{t('u.layoutGrid.snapGrid')}
        </Button>
        <Button type="button" variant={mode.free ? 'tonal' : 'ghost'} size="sm" aria-pressed={mode.free} onClick={() => mode.setFree(true)}
          title={t('u.layoutGrid.freeTitle')}>
          <BoundingBox />{t('u.layoutGrid.free')}
        </Button>
      </div>
      {!mode.free && <Button type="button" variant="ghost" size="sm" aria-pressed={mode.stacked} onClick={() => mode.stack(!mode.stacked)}>
        {mode.stacked ? <SquaresFour /> : <Rows />}{t(mode.stacked ? 'u.layoutGrid.columns' : 'u.layoutGrid.list')}
      </Button>}
      <Button type="button" variant={mode.accordion ? 'outline' : 'ghost'} size="sm" aria-pressed={mode.accordion} onClick={() => mode.foldable(!mode.accordion)}>
        <CaretDown />{t('u.layoutGrid.accordion')}
      </Button>
      {children}
      <LookButton view={mode.id} />
      <LayoutHistoryButtons mode={mode} />
    </>}
    <Button type="button" variant="outline" size="sm" aria-pressed={mode.editing} onClick={mode.toggle}
      className="min-h-9 shrink-0 gap-2 border-cta/70 bg-transparent px-3 font-semibold text-cta hover:border-cta hover:bg-cta/10 hover:text-cta focus-visible:ring-cta">

      {mode.editing ? <Check /> : <LayoutIcon weight="duotone" className="size-4" />}{label}
    </Button>
  </div>
}

const without = ({ hidden: _hidden, ...rest }: Arrangement): Arrangement => rest
const flip = (ids: string[], id: string) => ids.includes(id) ? ids.filter(v => v !== id) : [...ids, id]
const tool = 'inline-flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-muted focus-visible:ring-2 focus-visible:ring-cta [&_svg]:size-4'
const GAP = 12
/** '' moves a block; the others are the sides being pulled. */
type Edge = '' | 'e' | 'w' | 's' | 'se'
const EDGES: { edge: Exclude<Edge, ''>; className: string }[] = [
  { edge: 'e', className: 'top-0 right-0 bottom-3 w-2 cursor-ew-resize' },
  { edge: 'w', className: 'top-0 bottom-3 left-0 w-2 cursor-ew-resize' },
  { edge: 's', className: 'right-3 bottom-0 left-0 h-2 cursor-ns-resize' },
  { edge: 'se', className: 'right-0 bottom-0 size-3 cursor-nwse-resize rounded-br-md border-r-2 border-b-2 border-cta' },
]

/**
 * `compactAt` is the width under which the blocks stand in one column; 0 keeps the columns in a narrow panel.
 * `onWiden` hears how far a side of a block is pulled past the edge of the grid, so the panel around it can grow:
 * the left side only, or the right one too with `widenRight` (a panel that is not held by the window's edge).
 */
export function LayoutGrid({ mode, items: given, columns = 4, compactAt = 580, className, onWiden, widenRight }: {
  mode: LayoutMode; items: LayoutItem[]; columns?: number; compactAt?: number; className?: string
  onWiden?: (extra: number, final: boolean) => void
  widenRight?: boolean
}) {
  const t = useT()
  const uk = useUk()
  const { id: scope, editing, stacked } = mode
  const [stored, setState] = useState(() => load(scope))
  // what "Change with Molfar" is trying here stands in for the stored arrangement; nothing is dragged meanwhile
  const tried = useLookPreview((s) => (s.layout?.view === scope ? s.layout.state : null))
  const state = tried ?? stored
  useNoteLayout(scope, given, Object.hasOwn(LK_VIEWS, scope))
  const away = state.hidden ?? []
  const items = away.length ? given.filter((i) => !away.includes(i.id)) : given
  // the drag handlers live on the window and must see the newest places
  const latest = useRef(state)
  latest.current = state
  const [dragging, setDragging] = useState('')
  const grid = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const compact = width > 0 && width < compactAt
  const version = useLayoutVersion()
  const desktop = useIsDesktop()
  const stop = useRef(() => {})
  const change = (next: Arrangement) => {
    // a preview is never stored, whatever is pressed while it is on
    if (tried) return
    latest.current = next
    setState(next)
    try { localStorage.setItem(keyFor(scope), JSON.stringify(next)) } catch { /* session only */ }
  }
  /** A change of one click or key press: it can be taken back. */
  const commit = (next: Arrangement) => {
    remember(scope)
    change(next)
    layoutChanged()
  }
  useEffect(() => {
    const root = grid.current
    if (!root || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    observer.observe(root)
    return () => observer.disconnect()
  }, [])
  useEffect(() => () => stop.current(), [])
  // another scope, a step back or the factory layout
  useEffect(() => {
    const next = load(scope)
    latest.current = next
    setState(next)
  }, [scope, version])
  const ids = items.map(i => i.id)
  const order = layoutOrder(state, ids)
  const byId = new Map(items.map(item => [item.id, item]))
  const single = compact || stacked
  const free = mode.free && !compact
  // free places are taken from where the blocks stand in the grid the first time, so nothing jumps
  const placed = free && ids.some(id => state.rects[id])
  useLayoutEffect(() => {
    const root = grid.current
    if (!free || placed || !root || !root.clientWidth) return
    const rects: Record<string, FreeRect> = { ...latest.current.rects }
    root.querySelectorAll<HTMLElement>(':scope > [data-layout-item]').forEach(el => {
      if (!el.offsetHeight) return
      rects[el.dataset.layoutItem!] = fitFree({ x: el.offsetLeft / root.clientWidth, y: el.offsetTop,
        w: el.offsetWidth / root.clientWidth, h: el.offsetHeight })
    })
    if (Object.keys(rects).length) change({ ...latest.current, rects })
  }, [free, placed, width])

  // a block that has no free place yet (a field that just appeared) goes under the others
  const rects: Record<string, FreeRect> = {}
  if (placed) {
    let bottom = Math.max(0, ...ids.map(id => state.rects[id] ? state.rects[id].y + state.rects[id].h : 0))
    for (const id of order) {
      if (state.rects[id]) rects[id] = state.rects[id]
      else { rects[id] = { x: 0, y: bottom + GAP, w: 1, h: 220 }; bottom += 220 + GAP }
    }
  }
  const height = Math.max(0, ...Object.entries(rects).map(([id, r]) => r.y + (state.folded.includes(id) ? 48 : r.h)))

  const block = (id: string) => grid.current?.querySelector<HTMLElement>(`:scope > [data-layout-item="${CSS.escape(id)}"]`) ?? null

  const sized = (id: string, span: number, h: number, col = latest.current.sizes[id]?.start) => {
    const least = byId.get(id)?.minSpan ?? 1
    const wide = Math.min(columns - (col || 1) + 1, Math.max(least, span))
    return arrangement({ ...latest.current, sizes: { ...latest.current.sizes,
      [id]: { span: Math.max(least, wide), height: h, start: col } } })
  }

  function begin(e: PointerEvent<HTMLElement>, id: string, edge: Edge, span: number) {
    if (e.button !== 0 || !e.isPrimary) return
    // the header's own buttons keep working; its drag handle and its name drag
    if (!edge && (e.target as Element).closest('button:not([data-layout-handle]), input, a, select, textarea')) return
    e.preventDefault()
    e.stopPropagation()
    stop.current()
    const root = grid.current!
    const section = block(id)!
    const start = { x: e.clientX, y: e.clientY, box: section.getBoundingClientRect(),
      body: section.querySelector<HTMLElement>(':scope > [data-layout-body]'),
      rect: rects[id] }
    const bodyHeight = start.body?.offsetHeight ?? 180
    // the column the block stands in now, and the one its right side ends at
    const gapAtStart = parseFloat(getComputedStyle(root).columnGap) || 0
    const columnAtStart = (root.clientWidth + gapAtStart) / columns
    const firstColumn = Math.max(1, Math.round((start.box.left - root.getBoundingClientRect().left) / columnAtStart) + 1)
    const lastColumn = Math.min(columns, firstColumn + span - 1)
    let widened = 0
    let pulled = false
    let moved = false
    let over = ''
    const move = (ev: globalThis.PointerEvent) => {
      const dx = ev.clientX - start.x
      const dy = ev.clientY - start.y
      if (!moved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return
      if (!moved) remember(scope)
      moved = true
      setDragging(id)
      if (free) {
        if (!start.rect) return
        change({ ...latest.current, rects: { ...latest.current.rects, ...rects, [id]: dragFree(start.rect, edge, dx, dy, root.clientWidth) } })
      } else if (edge) {
        const gap = parseFloat(getComputedStyle(root).columnGap) || 0
        const column = (root.clientWidth + gap) / columns
        const nextHeight = edge.includes('s') ? Math.max(MIN_BLOCK_HEIGHT, bodyHeight + dy) : latest.current.sizes[id]?.height ?? 0
        if (edge === 'w') {
          // the left side follows the pointer, the right one stays where it is
          const past = onWiden ? Math.max(0, -dx - (firstColumn - 1) * columnAtStart) : 0
          if (onWiden && past !== widened) { widened = past; pulled = true; onWiden(past, false) }
          const least = byId.get(id)?.minSpan ?? 1
          const next = past ? lastColumn : Math.min(lastColumn, Math.max(least, Math.round((start.box.width - dx + gap) / column)))
          change(sized(id, next, nextHeight, Math.max(1, lastColumn - next + 1)))
        } else {
          const right = edge.includes('e')
          const past = onWiden && widenRight && right ? Math.max(0, dx - (columns - lastColumn) * columnAtStart) : 0
          if (onWiden && widenRight && right && past !== widened) { widened = past; pulled = true; onWiden(past, false) }
          const next = past ? columns - firstColumn + 1 : right ? Math.round((start.box.width + dx + gap) / column) : span
          change(sized(id, next, nextHeight))
        }
      } else {
        const target = document.elementsFromPoint(ev.clientX, ev.clientY)
          .map(el => el.closest<HTMLElement>('[data-layout-item]'))
          .find(el => el?.parentElement === root)?.dataset.layoutItem ?? ''
        // one move for one block entered: the blocks slide under a still pointer and must not swap back and forth
        if (target === id) over = ''
        else if (target && target !== over) {
          over = target
          const own = latest.current.sizes[id]
          change(moveBlock(own?.start ? sized(id, own.span, own.height, 0) : latest.current, ids, id, target))
        }
      }
    }
    const up = () => { stop.current(); setDragging(''); if (pulled) onWiden?.(widened, true); if (moved) layoutChanged() }
    stop.current = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      stop.current = () => {}
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  /** The keyboard's way of dragging: arrows move, Shift + arrows resize. */
  function keys(e: KeyboardEvent, id: string, span: number, index: number) {
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
    if (free) {
      if (rects[id]) commit({ ...latest.current, rects: { ...latest.current.rects, ...rects,
        [id]: dragFree(rects[id], e.shiftKey ? 'se' : '', dx * 16, dy * 16, grid.current?.clientWidth ?? 0) } })
    } else if (e.shiftKey) {
      const h = latest.current.sizes[id]?.height ?? 0
      commit(sized(id, span + dx, dy ? Math.max(MIN_BLOCK_HEIGHT, (h || block(id)?.offsetHeight || 200) + dy * 20) : h))
    } else {
      const target = order[index + (dx || dy)]
      if (target) commit(moveBlock(latest.current, ids, id, target))
    }
  }

  const gone = given.filter((i) => away.includes(i.id))
  return <><div ref={grid} data-layout-grid={scope} data-layout-free={placed || undefined}
    className={cn('relative isolate min-w-0', !placed && 'grid items-start gap-3', className)}
    style={placed ? { height } : { gridTemplateColumns: 'repeat(' + (single ? 1 : columns) + ', minmax(0, 1fr))' }}>
    {editing && compact && mode.free && <p className="col-span-full text-xs text-muted-foreground max-md:hidden">
      {t('u.layoutGrid.narrowWindow')}
    </p>}
    {order.map((id, index) => {
      const item = byId.get(id)!
      const pinned = state.pins.includes(id)
      const folded = state.folded.includes(id)
      const span = Math.min(columns, Math.max(item.minSpan ?? 1, state.sizes[id]?.span ?? item.span ?? columns))
      const col = state.sizes[id]?.start ? Math.min(state.sizes[id]!.start!, columns - span + 1) : 0
      const tall = state.sizes[id]?.height ?? 0
      const rect = placed ? rects[id] : null
      const fold = () => commit({ ...state, folded: flip(state.folded, id), accordions: mode.accordion ? state.accordions : [...new Set([...state.accordions, id])] })
      const collapse = folded ? (uk ? 'Розгорнути' : 'Expand') : (uk ? 'Згорнути' : 'Collapse')
      const pin = uk ? 'Закріпити на початку' : 'Pin to top'
      const grab = uk ? 'Тягніть, щоб пересунути. Стрілки рухають, Shift зі стрілками змінює розмір.' : 'Drag to move. Arrows move, Shift + arrows resize.'
      return <section key={id} data-dash-card={id} data-layout-item={id}
        onPointerDownCapture={free ? () => { const next = toFront(latest.current, id); if (next !== latest.current) change(next) } : undefined}
        className={cn('min-w-0', !editing && '[&:has(>div:only-child:empty)]:hidden',
          rect ? 'absolute flex flex-col' : editing && 'relative', editing && !compact && 'px-2.5', editing && desktop && 'pb-2.5',
          rect && 'rounded-lg bg-popover', rect && editing && 'shadow-lg ring-1 ring-border', dragging === id && 'rounded-md opacity-80 ring-2 ring-cta')}
        style={rect ? { left: rect.x * 100 + '%', width: rect.w * 100 + '%', top: rect.y, height: folded ? undefined : rect.h,
          zIndex: state.front.indexOf(id) + 2 }
          : { gridColumn: single ? 'span 1' : (col ? col + ' / ' : '') + 'span ' + span }}>
        {editing ? <div className="mb-2 flex shrink-0 cursor-move touch-none select-none items-center gap-0.5 rounded-lg border border-dashed border-border bg-card p-1 text-xs"
          onPointerDown={e => begin(e, id, '', span)}>
          <button type="button" data-layout-handle="" className={cn(tool, 'cursor-move')} title={grab} aria-label={grab + ' · ' + item.label}
            onKeyDown={e => keys(e, id, span, index)}><DotsSixVertical /></button>
          <span className="min-w-0 flex-1 truncate font-medium" title={item.label}>{item.label}</span>
          {!free && <button type="button" className={cn(tool, pinned && 'text-cta')} title={pin} aria-label={pin + ' · ' + item.label} aria-pressed={pinned}
            onClick={() => commit({ ...state, pins: flip(state.pins, id) })}><PushPin weight={pinned ? 'fill' : 'regular'} /></button>}
          <button type="button" className={tool} title={collapse} aria-label={collapse + ' · ' + item.label} aria-expanded={!folded} onClick={fold}>{folded ? <CaretRight /> : <CaretDown />}</button>
        </div> : (mode.accordion || folded || state.accordions.includes(id)) && <button type="button" className="mb-1 flex w-full shrink-0 items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-left text-sm hover:border-cta" onClick={fold} aria-expanded={!folded}>
          {folded ? <CaretRight /> : <CaretDown />}{item.label}{pinned && <PushPin className="ml-auto text-cta" />}
        </button>}
        <div key="body" data-layout-body="" hidden={folded} className={cn('min-w-0', rect && 'min-h-0 flex-1 overflow-auto')}
          style={!rect && tall && desktop ? { height: tall, overflow: 'auto' } : undefined}>{item.content}</div>
        {editing && !folded && desktop && EDGES.map(({ edge, className: look }) => (free || (!stacked && !compact) || edge === 's') &&
          <div key={'edge-' + edge} aria-hidden="true" data-layout-edge={edge} className={cn('absolute z-10 touch-none rounded hover:bg-cta/30', look)}
            onPointerDown={e => begin(e, id, edge, span)}
            onDoubleClick={edge === 's' && !free ? () => commit(sized(id, span, 0)) : undefined} />)}
      </section>
    })}
  </div>
  {/* not a block: whatever is put away, the way back stays */}
  {gone.length > 0 && <HiddenRow className="mx-2 mb-2" names={gone.map((i) => i.label)} onRestore={() => commit(without(latest.current))} />}
  </>
}

