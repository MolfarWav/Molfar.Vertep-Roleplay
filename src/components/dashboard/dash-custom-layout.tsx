import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { ArrowCounterClockwise, ArrowDown, ArrowUp, DotsSixVertical, PencilSimple, Check, ArrowsOutCardinal } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useLang } from './use-lang'
import { moveDashCard, readDashLayout, resetDashLayout, resizeDashCard, writeDashLayout, type DashCardSize, type DashTabLayout } from './dash-layout-state'
import type { DashTabId } from './dash-tabs'

export interface DashLayoutItem { id: string; label: string; content: ReactNode }

/** Toolbar for the selected tab. Card layouts are stored in this browser, independently for each tab. */
export function DashLayoutToolbar({ tab, editing, onToggle, onReset }: { tab: DashTabId; editing: boolean; onToggle: () => void; onReset: () => void }) {
  const lang = useLang()
  if (!['person', 'here', 'quests', 'notes'].includes(tab)) return null
  const text = lang === 'uk'
    ? { customize: 'Налаштувати макет', done: 'Готово', reset: 'Скинути' }
    : { customize: 'Customize layout', done: 'Done', reset: 'Reset' }
  return (
    <div className="flex min-h-11 items-center justify-end gap-1 border-b border-border px-2">
      {editing && <Button type="button" variant="ghost" size="sm" className="min-h-10" onClick={onReset} aria-label={text.reset} title={text.reset}><ArrowCounterClockwise aria-hidden="true" />{text.reset}</Button>}
      <Button type="button" variant={editing ? 'secondary' : 'ghost'} size="sm" className="min-h-10" onClick={onToggle} aria-pressed={editing} aria-label={editing ? text.done : text.customize} title={editing ? text.done : text.customize}>
        {editing ? <Check aria-hidden="true" /> : <PencilSimple aria-hidden="true" />}{editing ? text.done : text.customize}
      </Button>
    </div>
  )
}

/** Ordered, locally resizable cards. Phone widths stay full-width; all edits also have keyboard controls. */
export function DashCustomGrid({ tab, items, editing = false, resetToken = 0, defaultSpan = 2, className }: { tab: DashTabId; items: DashLayoutItem[]; editing?: boolean; resetToken?: number; defaultSpan?: number; className?: string }) {
  const lang = useLang()
  const ids = useMemo(() => items.map((item) => item.id), [items])
  const resetSeen = useRef(resetToken)
  const [stored, setStored] = useState(() => ({ tab, layout: readDashLayout(tab, ids) }))
  const layout = stored.tab === tab ? stored.layout : readDashLayout(tab, ids)
  useEffect(() => { if (stored.tab !== tab) setStored({ tab, layout: readDashLayout(tab, ids) }) }, [tab, ids.join('\u0000'), stored.tab])
  useEffect(() => { if (stored.tab === tab) writeDashLayout(tab, stored.layout) }, [stored, tab])
  useEffect(() => {
    if (resetSeen.current === resetToken) return
    resetSeen.current = resetToken
    setStored({ tab, layout: resetDashLayout(ids) })
  }, [resetToken, tab, ids.join('\u0000')])
  const [dragId, setDragId] = useState<string | null>(null)
  const byId = new Map(items.map((item) => [item.id, item]))
  const ordered = [...layout.order, ...ids.filter(id => !layout.order.includes(id))].map((id) => byId.get(id)).filter((item): item is DashLayoutItem => !!item)
  const update = (change: (current: DashTabLayout) => DashTabLayout) => setStored((current) => ({ tab, layout: change(current.tab === tab ? current.layout : readDashLayout(tab, ids)) }))
  const move = (id: string, delta: number) => update((current) => moveDashCard(current, id, delta))
  const resize = (id: string, patch: Partial<DashCardSize>) => update((current) => resizeDashCard(current, id, patch))
  const copy = lang === 'uk'
    ? { locallySaved: 'Макет збережено локально', move: 'Перемістити картку: {card}', up: 'Перемістити картку вище: {card}', down: 'Перемістити картку нижче: {card}', width: 'Ширина картки {card}: {value} з 4 колонок', height: 'Висота картки {card}: {value} px' }
    : { locallySaved: 'Layout saved locally', move: 'Move card: {card}', up: 'Move card up: {card}', down: 'Move card down: {card}', width: 'Card width {card}: {value} of 4 columns', height: 'Card height {card}: {value} px' }
  const fmt = (template: string, card: string, value?: number) => template.replace('{card}', card).replace('{value}', String(value ?? ''))
  const onHandleKey = (event: KeyboardEvent<HTMLButtonElement>, id: string) => {
    if (event.key === 'ArrowUp') { event.preventDefault(); move(id, -1) }
    else if (event.key === 'ArrowDown') { event.preventDefault(); move(id, 1) }
  }
  return (
    <div className={cn('grid min-w-0 grid-cols-4 items-start gap-2 p-2 max-md:grid-cols-1', className)} data-testid={`dash-layout-${tab}`}>
      {ordered.map((item) => {
        const savedSize = layout.sizes[item.id]
        const size = { span: savedSize?.span ?? defaultSpan, height: savedSize?.height || 220 }
        return (
          <section key={item.id} data-dash-card={item.id} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); if (dragId) { const from = layout.order.indexOf(dragId); const to = layout.order.indexOf(item.id); if (from >= 0 && to >= 0 && from !== to) update((current) => moveDashCard(current, dragId, to - from)) }; setDragId(null) }} className={cn("relative min-w-0 max-md:!col-span-1", !editing && "[&:has(>div:only-child:empty)]:hidden")} style={{ gridColumn: `span ${size.span} / span ${size.span}`, ...(savedSize?.height ? { height: `${size.height}px` } : {}) }}>
            {editing && (
              <div className="mb-1 flex min-h-10 flex-wrap items-center gap-1 rounded-md border border-dashed border-border bg-muted/50 px-1.5" data-testid={`dash-card-controls-${item.id}`}>
                <button type="button" draggable onDragStart={(event) => { event.dataTransfer.setData("text/plain", item.id); setDragId(item.id) }} onDragEnd={() => setDragId(null)}  onKeyDown={(event) => onHandleKey(event, item.id)} aria-label={fmt(copy.move, item.label)} title={fmt(copy.move, item.label)} className="inline-flex size-10 shrink-0 cursor-grab items-center justify-center rounded hover:bg-muted focus-visible:ring-2 focus-visible:ring-cta active:cursor-grabbing"><DotsSixVertical aria-hidden="true" /></button>
                <span className="min-w-0 flex-1 truncate text-xs font-medium">{item.label}</span>
                <button type="button" onClick={() => move(item.id, -1)} aria-label={fmt(copy.up, item.label)} title={fmt(copy.up, item.label)} className="inline-flex size-10 shrink-0 items-center justify-center rounded hover:bg-muted focus-visible:ring-2 focus-visible:ring-cta"><ArrowUp aria-hidden="true" /></button>
                <button type="button" onClick={() => move(item.id, 1)} aria-label={fmt(copy.down, item.label)} title={fmt(copy.down, item.label)} className="inline-flex size-10 shrink-0 items-center justify-center rounded hover:bg-muted focus-visible:ring-2 focus-visible:ring-cta"><ArrowDown aria-hidden="true" /></button>
                <button type="button" onPointerDown={(event) => {
                  if (event.button !== 0) return
                  const el = event.currentTarget
                  el.setPointerCapture(event.pointerId)
                  el.dataset.origin = String(event.clientX)
                  el.dataset.span = String(size.span)
                  el.dataset.moved = ''
                }} onPointerMove={(event) => {
                  const el = event.currentTarget
                  if (!el.hasPointerCapture(event.pointerId)) return
                  const shift = event.clientX - Number(el.dataset.origin)
                  if (Math.abs(shift) < 6 && !el.dataset.moved) return
                  el.dataset.moved = '1'
                  const unit = (el.closest('section')?.parentElement?.clientWidth || 1000) / 4
                  resize(item.id, { span: Number(el.dataset.span) + Math.round(shift / unit) })
                }} onClick={(event) => {
                  if (event.detail && event.currentTarget.dataset.moved) return
                  resize(item.id, { span: size.span >= 4 ? 1 : size.span + 1 })
                }} aria-label={fmt(copy.width, item.label, size.span)} title={fmt(copy.width, item.label, size.span)} className="inline-flex min-h-10 touch-none cursor-ew-resize items-center gap-1 rounded px-2 max-md:hidden text-xs hover:bg-muted focus-visible:ring-2 focus-visible:ring-cta"><ArrowsOutCardinal aria-hidden="true" />{size.span}/4</button>
                <button type="button"  aria-label={fmt(copy.height, item.label, size.height)} title={fmt(copy.height, item.label, size.height)} onPointerDown={(event: PointerEvent<HTMLButtonElement>) => { if (event.button !== 0) return; event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.dataset.startY = String(event.clientY); event.currentTarget.dataset.startHeight = String(event.currentTarget.closest("section")?.offsetHeight ?? size.height) }} onPointerMove={(event) => { const startY = Number(event.currentTarget.dataset.startY); if (event.currentTarget.hasPointerCapture(event.pointerId) && Number.isFinite(startY)) resize(item.id, { span: size.span, height: Number(event.currentTarget.dataset.startHeight) + event.clientY - startY }) }} onPointerUp={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); delete event.currentTarget.dataset.startY; delete event.currentTarget.dataset.startHeight }} onKeyDown={(event) => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); resize(item.id, { span: size.span, height: size.height + (event.key === 'ArrowUp' ? -20 : 20) }) } }} className="inline-flex min-h-10 shrink-0 touch-none cursor-ns-resize items-center rounded px-2 text-xs hover:bg-muted focus-visible:ring-2 focus-visible:ring-cta">↕</button>
              </div>
            )}
            <div className="min-w-0" style={savedSize?.height ? { height: `${Math.max(0, size.height - (editing ? 48 : 0))}px`, overflowY: 'auto' } : undefined}>{item.content}</div>
          </section>
        )
      })}
      <span className="sr-only" aria-live="polite">{copy.locallySaved}</span>
    </div>
  )
}
