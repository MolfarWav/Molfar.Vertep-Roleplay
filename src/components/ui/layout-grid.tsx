import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'
import { ArrowCounterClockwise, ArrowDown, ArrowUp, DotsSixVertical, Layout as LayoutIcon, Check, PushPin, CaretDown, CaretRight, ArrowsHorizontal, ArrowsVertical, Rows, SquaresFour } from '@phosphor-icons/react'
import { Button } from './button'
import { cn } from '@/lib/utils'
import { useApp } from '@/lib/store'
import { resolveLanguage } from '@/lib/i18n'
import { arrangement, layoutOrder, moveBlock, type Arrangement } from '@/lib/layout-state'

const keyFor = (id: string) => 'vertep.layout.v2.' + id
function load(id: string) {
  try {
    const json = localStorage.getItem(keyFor(id))
    if (json) return arrangement(JSON.parse(json))
    if (id.startsWith('scene.')) return arrangement(JSON.parse(localStorage.getItem('rp.dashCardLayouts') || '{}')[id.slice(6)])
  } catch { /* Storage is optional. */ }
  return arrangement(null)
}

export function useLayoutMode(id: string) {
  const [editing, setEditing] = useState(false)
  const [resetToken, setResetToken] = useState(0)
  const [accordion, setAccordion] = useState(() => {
    try { return localStorage.getItem(keyFor(id) + '.accordion') === '1' } catch { return false }
  })
  const foldable = (on: boolean) => {
    setAccordion(on)
    try { localStorage.setItem(keyFor(id) + '.accordion', on ? '1' : '0') } catch { /* session only */ }
  }
  const [stacked, setStacked] = useState(() => {
    try { return localStorage.getItem(keyFor(id) + '.stack') === '1' } catch { return false }
  })
  const stack = (next: boolean) => {
    setStacked(next)
    try { localStorage.setItem(keyFor(id) + '.stack', next ? '1' : '0') } catch { /* session only */ }
  }
  return { id, editing, resetToken, stacked, stack, accordion, foldable, toggle: () => setEditing(!editing),
    reset: () => { stack(false); foldable(false); setResetToken(n => n + 1) } }
}
export type LayoutMode = ReturnType<typeof useLayoutMode>
export interface LayoutItem { id: string; label: string; content: ReactNode; span?: number }
const useUk = () => useApp(s => resolveLanguage(s.settings.language) === 'uk')

export function LayoutToolbar({ mode, className }: { mode: LayoutMode; className?: string }) {
  const uk = useUk()
  const label = mode.editing ? (uk ? 'Готово' : 'Done') : (uk ? 'Налаштувати макет' : 'Customize layout')
  return <div className={cn('flex flex-wrap items-center justify-end gap-1', className)} data-layout-toolbar={mode.id}>
    {mode.editing && <>
      <Button type="button" variant="ghost" size="sm" aria-pressed={mode.stacked} onClick={() => mode.stack(!mode.stacked)}>
        {mode.stacked ? <SquaresFour /> : <Rows />}{mode.stacked ? (uk ? 'Сітка' : 'Grid') : (uk ? 'Список' : 'List')}
      </Button>
      <Button type="button" variant={mode.accordion ? 'outline' : 'ghost'} size="sm" aria-pressed={mode.accordion} onClick={() => mode.foldable(!mode.accordion)}>
        <CaretDown />{uk ? 'Гармошка' : 'Accordion'}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={mode.reset}><ArrowCounterClockwise />{uk ? 'Скинути' : 'Reset'}</Button>
    </>}
    <Button type="button" variant="outline" size="sm" aria-pressed={mode.editing} onClick={mode.toggle}
      className="min-h-9 shrink-0 gap-2 border-cta/70 bg-transparent px-3 font-semibold text-cta hover:border-cta hover:bg-cta/10 hover:text-cta focus-visible:ring-cta">

      {mode.editing ? <Check /> : <LayoutIcon weight="duotone" className="size-4" />}{label}
    </Button>
  </div>
}

const flip = (ids: string[], id: string) => ids.includes(id) ? ids.filter(v => v !== id) : [...ids, id]
const tool = 'inline-flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-muted focus-visible:ring-2 focus-visible:ring-cta disabled:opacity-30 [&_svg]:size-4'
export function LayoutGrid({ mode, items, columns = 4, className }: {
  mode: LayoutMode; items: LayoutItem[]; columns?: number; className?: string
}) {
  const uk = useUk()
  const { id: scope, editing, stacked } = mode
  const [state, setState] = useState(() => load(scope))
  const [drag, setDrag] = useState('')
  const [over, setOver] = useState('')
  const grid = useRef<HTMLDivElement>(null)
  const [compact, setCompact] = useState(false)
  const last = useRef({ scope, reset: mode.resetToken })
  const change = (next: Arrangement) => {
    setState(next)
    try { localStorage.setItem(keyFor(scope), JSON.stringify(next)) } catch { /* session only */ }
  }
  useEffect(() => {
    const root = grid.current
    if (!root || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setCompact(entry.contentRect.width < 580))
    observer.observe(root)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (last.current.scope !== scope) setState(load(scope))
    else if (last.current.reset !== mode.resetToken) change(arrangement(null))
    last.current = { scope, reset: mode.resetToken }
  }, [scope, mode.resetToken])
  const ids = items.map(i => i.id)
  const order = layoutOrder(state, ids)
  const byId = new Map(items.map(item => [item.id, item]))
  const resize = (id: string, span: number, height: number) =>
    change(arrangement({ ...state, sizes: { ...state.sizes, [id]: { span: Math.min(columns, span), height } } }))
  const single = compact || stacked
  return <div ref={grid} className={cn('grid min-w-0 items-start gap-3', className)} data-layout-grid={scope}
    style={{ gridTemplateColumns: 'repeat(' + (single ? 1 : columns) + ', minmax(0, 1fr))' }}>
    {order.map((id, index) => {
      const item = byId.get(id)!
      const pinned = state.pins.includes(id)
      const folded = state.folded.includes(id)
      const span = Math.min(columns, state.sizes[id]?.span ?? item.span ?? columns)
      const height = state.sizes[id]?.height ?? 0
      const movable = (to: string) => to && state.pins.includes(to) === pinned
      const move = (to: string) => change(moveBlock(state, ids, id, to))
      const fold = () => change({ ...state, folded: flip(state.folded, id), accordions: mode.accordion ? state.accordions : [...new Set([...state.accordions, id])] })
      const start = (e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0) return
        const el = e.currentTarget
        el.setPointerCapture(e.pointerId)
        el.dataset.origin = [e.clientX, e.clientY, span, height || el.closest('section')?.querySelector<HTMLElement>('[data-layout-body]')?.offsetHeight || 180].join(',')
        el.dataset.moved = ''
      }
      const stretch = (e: PointerEvent<HTMLButtonElement>, horizontal: boolean) => {
        const el = e.currentTarget
        if (!el.hasPointerCapture(e.pointerId) || !el.dataset.origin) return
        const [x, y, width, h] = el.dataset.origin.split(',').map(Number)
        const delta = horizontal ? e.clientX - x : e.clientY - y
        if (Math.abs(delta) < 5) return
        el.dataset.moved = '1'
        if (horizontal) resize(id, width + Math.round(delta * columns / (grid.current?.clientWidth || 1000)), height)
        else resize(id, span, Math.max(100, h + delta))
      }
      const pin = uk ? 'Закріпити на початку' : 'Pin to top'
      const collapse = folded ? (uk ? 'Розгорнути' : 'Expand') : (uk ? 'Згорнути' : 'Collapse')
      const up = (uk ? 'Перемістити вище · ' : 'Move up · ') + item.label
      const down = (uk ? 'Перемістити нижче · ' : 'Move down · ') + item.label
      const wide = uk ? 'Ширина · тягніть або натисніть' : 'Width · drag or click'
      const tall = uk ? 'Висота · тягніть або натисніть для автоматичної' : 'Height · drag or click for auto'
      return <section key={id} data-dash-card={id} data-layout-item={id}
        className={cn('min-w-0', !editing && '[&:has(>div:only-child:empty)]:hidden', over === id && 'rounded-md ring-2 ring-cta')}
        style={{ gridColumn: 'span ' + (single ? 1 : span) }}
        onDragOver={event => { if (drag && movable(drag)) { event.preventDefault(); setOver(id) } }}
        onDrop={event => {
          if (!drag) return
          event.preventDefault()
          change(moveBlock(state, ids, drag, id))
          setDrag(''); setOver('')
        }}>
        {editing ? <div className="mb-2 flex flex-wrap items-center gap-0.5 rounded-lg border border-dashed border-border bg-card p-1 text-xs">
          <button type="button" className={cn(tool,'cursor-grab')} draggable title={item.label} aria-label={item.label}
            onDragStart={event => { event.dataTransfer.setData('text/plain', id); setDrag(id) }}
            onDragEnd={() => { setDrag(''); setOver('') }}><DotsSixVertical /></button>
          <span className="min-w-16 flex-1 truncate font-medium" title={item.label}>{item.label}</span>
          <button type="button" className={tool} title={up} aria-label={up} disabled={!movable(order[index-1])} onClick={() => move(order[index-1])}><ArrowUp /></button>
          <button type="button" className={tool} title={down} aria-label={down} disabled={!movable(order[index+1])} onClick={() => move(order[index+1])}><ArrowDown /></button>
          <button type="button" className={cn(tool,pinned && 'text-cta')} title={pin} aria-label={pin + ' · ' + item.label} aria-pressed={pinned}
            onClick={() => change({ ...state, pins: flip(state.pins, id) })}><PushPin weight={pinned ? 'fill' : 'regular'} /></button>
          {!single && <button type="button" className={cn(tool,'w-auto cursor-ew-resize touch-none gap-1 px-1')} title={wide} aria-label={wide + ' · ' + item.label}
            onPointerDown={start} onPointerMove={e => stretch(e,true)}
            onClick={e => { if (!e.detail || !e.currentTarget.dataset.moved) resize(id,span % columns + 1,height) }}>
            <ArrowsHorizontal />{span}/{columns}</button>}
          {!folded && <button type="button" className={cn(tool,'cursor-ns-resize touch-none')} title={tall} aria-label={tall + ' · ' + item.label}
            onPointerDown={start} onPointerMove={e => stretch(e,false)}
            onKeyDown={e => { if (['ArrowUp','ArrowDown'].includes(e.key)) { e.preventDefault(); resize(id,span,Math.max(100,(height || 200) + (e.key === 'ArrowDown' ? 20 : -20))) } }}
            onClick={e => { if (!e.detail || !e.currentTarget.dataset.moved) resize(id,span,0) }}><ArrowsVertical /></button>}
          <button type="button" className={tool} title={collapse} aria-label={collapse + ' · ' + item.label} aria-expanded={!folded} onClick={fold}>{folded ? <CaretRight /> : <CaretDown />}</button>
        </div> : (mode.accordion || folded || state.accordions.includes(id)) && <button type="button" className="mb-1 flex w-full items-center gap-2 rounded-md border border-border px-3 py-2 text-left text-sm hover:border-cta" onClick={fold} aria-expanded={!folded}>
          {folded ? <CaretRight /> : <CaretDown />}{item.label}{pinned && <PushPin className="ml-auto text-cta" />}
        </button>}
        <div key="body" data-layout-body="" hidden={folded} className="min-w-0" style={height && !compact ? { height, overflow: 'auto' } : undefined}>{item.content}</div>
      </section>
    })}
  </div>
}
