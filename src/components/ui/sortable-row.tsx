// A row of buttons the player can reorder by dragging while arranging the layout. Out of that mode the row
// adds no boxes of its own: every button stands exactly where it would without it.
// A `free` row spans its whole width: a button stays wherever it is dropped, and dividers can be added.
// A free row can also have several `lines`: a button is dragged up and down between them as well.
import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Plus, X } from '@phosphor-icons/react'
import { Button } from './button'
import { cn } from '@/lib/utils'
import { arrangement, layoutOrder, moveBlock, placeRow, type RowBox } from '@/lib/layout-state'
import { layoutChanged, remember, useLayoutVersion } from '@/lib/layout-history'
import { useUk } from '@/components/ui/layout-grid'
import { useT } from '@/hooks/use-t'

export interface SortableItem { id: string; label: string; node: ReactNode; /** the line it starts on, in a row with several */ line?: number; /** not shown on a phone, so it leaves no frame there while arranging */ wideOnly?: boolean }

export const rowKey = (id: string) => 'vertep.layout.v2.' + id
const DIVIDER = 'sep:'
const MAX_DIVIDERS = 6
const KEY_STEP = 24

interface Row { order: string[]; space: Record<string, number>; dividers: string[]; line: Record<string, number> }

function read(id: string): Row {
  let raw: Partial<Row> | null = null
  try { raw = JSON.parse(localStorage.getItem(rowKey(id)) ?? 'null') } catch { /* Storage is optional. */ }
  const space: Record<string, number> = {}
  for (const [key, px] of Object.entries(raw?.space ?? {})) {
    if (Number.isFinite(px) && px > 0) space[key] = Math.min(4000, Math.round(px))
  }
  const dividers = Array.isArray(raw?.dividers)
    ? raw.dividers.filter((key) => typeof key === 'string' && key.startsWith(DIVIDER)).slice(0, MAX_DIVIDERS) : []
  const line: Record<string, number> = {}
  for (const [key, n] of Object.entries(raw?.line ?? {})) {
    if (Number.isInteger(n) && n >= 0 && n < 6) line[key] = n
  }
  return { order: arrangement(raw).order, space, dividers, line }
}

function write(id: string, row: Row) {
  try { localStorage.setItem(rowKey(id), JSON.stringify(row)) } catch { /* session only */ }
  layoutChanged()
}

/** Puts a new divider at the start of a free row; `scope` is the layout session the step belongs to. */
export function AddDivider({ id, scope, line = 0 }: { id: string; scope: string; line?: number }) {
  const t = useT()
  const uk = useUk()
  useLayoutVersion()
  const row = read(id)
  const add = () => {
    let n = 1
    while (row.dividers.includes(DIVIDER + n)) n++
    const key = DIVIDER + n
    remember(scope)
    write(id, { order: [key, ...row.order.filter((k) => k !== key)], space: { ...row.space, [key]: 8 },
      dividers: [...row.dividers, key], line: { ...row.line, [key]: line } })
  }
  return <Button type="button" variant="ghost" size="sm" className="max-md:hidden" disabled={row.dividers.length >= MAX_DIVIDERS} onClick={add}
    title={t('u.sortableRow.addDividerHint')}><Plus />{t('u.sortableRow.divider')}</Button>
}

/** `id` names the stored order; `scope` is the layout session its steps belong to. */
export function SortableRow({ id, scope, editing, items, free = false, lines = 1, lineClass }: {
  id: string; scope: string; editing: boolean; items: SortableItem[]; free?: boolean
  /** the most lines a free row may have; with more than one, each line is a box of `lineClass` */
  lines?: number; lineClass?: string
}) {
  const t = useT()
  const uk = useUk()
  useLayoutVersion()
  const [dragging, setDragging] = useState('')
  const stop = useRef(() => {})
  useEffect(() => () => stop.current(), [])
  const stored = read(id)
  const dividers = free ? stored.dividers.map((key): SortableItem => ({
    id: key,
    label: t('u.sortableRow.divider'),
    node: <span className="flex h-8 w-3 shrink-0 items-center justify-center max-md:hidden"><span className="h-5 w-px bg-muted-foreground/50" /></span>,
  })) : []
  const shown = [...items.filter((item) => item.node), ...dividers]
  const ids = shown.map((item) => item.id)
  const byId = new Map(shown.map((item) => [item.id, item]))
  const order = layoutOrder(arrangement(stored), ids)
  const lineOf = (key: string, row: Row = stored) => Math.min(lines - 1, row.line[key] ?? byId.get(key)?.line ?? 0)

  const move = (from: string, to: string) => {
    const state = arrangement(read(id))
    const next = moveBlock(state, ids, from, to)
    // an item absent right now keeps its place in the stored order
    if (next !== state) write(id, { ...read(id), order: next.order })
  }

  /** Where the buttons of a free row stand now, line by line, in the order they are shown. */
  const measure = (el: HTMLElement) => {
    const parent = el.parentElement!
    const rows = lines > 1 ? Array.from(parent.parentElement!.querySelectorAll<HTMLElement>(`:scope > [data-sort-line="${id}"]`)) : [parent]
    // the room inside the line: the dashed frame it wears while arranging is not part of it
    const style = getComputedStyle(rows[0]!)
    const inner = (side: 'Left' | 'Right') => (parseFloat(style[`border${side}Width`]) || 0) + (parseFloat(style[`padding${side}`]) || 0)
    const area = rows[0]!.getBoundingClientRect()
    const left = area.left + inner('Left')
    return {
      width: area.width - inner('Left') - inner('Right'),
      gap: parseFloat(getComputedStyle(rows[0]!).columnGap) || 0,
      lines: rows.map((row) => {
        const box = row.getBoundingClientRect()
        const boxes: RowBox[] = []
        row.querySelectorAll<HTMLElement>(`:scope > [data-sort-row="${id}"]`).forEach((node) => {
          const item = node.getBoundingClientRect()
          if (item.width) boxes.push({ id: node.dataset.sortItem!, left: item.left - left, width: item.width })
        })
        return { boxes, middle: box.top + box.height / 2 }
      }),
    }
  }
  /** Moves a button `dx` along and onto line `to`, from where everything stood at `from`. */
  const place = (from: ReturnType<typeof measure>, item: string, dx: number, to?: number) => {
    const home = Math.max(0, from.lines.findIndex((line) => line.boxes.some((box) => box.id === item)))
    const target = to ?? home
    const own = from.lines[home]?.boxes.find((box) => box.id === item)
    if (!own || !from.lines[target]) return
    const next = placeRow([...from.lines[target]!.boxes.filter((box) => box.id !== item), own], item, dx, from.width, from.gap)
    const row = read(id)
    const space = { ...row.space }
    delete space[item]
    for (const key of next.order) delete space[key]
    Object.assign(space, next.space)
    if (target !== home) {
      // the line it left keeps its buttons where they were
      const rest = placeRow(from.lines[home]!.boxes.filter((box) => box.id !== item), '', 0, from.width, from.gap)
      for (const key of rest.order) delete space[key]
      Object.assign(space, rest.space)
    }
    // a button that is absent right now is added back at the end when it returns
    write(id, { ...row, order: [...next.order, ...row.order.filter((key) => !next.order.includes(key))], space,
      line: lines > 1 ? { ...row.line, [item]: target } : row.line })
  }
  const nearest = (from: ReturnType<typeof measure>, y: number) =>
    from.lines.reduce((best, line, n) => (Math.abs(line.middle - y) < Math.abs(from.lines[best]!.middle - y) ? n : best), 0)

  function down(e: PointerEvent<HTMLElement>, item: string) {
    if (e.button !== 0 || !e.isPrimary) return
    e.preventDefault()
    e.stopPropagation()
    stop.current()
    const from = { x: e.clientX, y: e.clientY }
    const start = free ? measure(e.currentTarget) : null
    let moved = false
    let over = ''
    const onMove = (ev: globalThis.PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - from.x) < 4 && Math.abs(ev.clientY - from.y) < 4) return
      if (!moved) remember(scope)
      moved = true
      setDragging(item)
      if (start) { place(start, item, ev.clientX - from.x, lines > 1 ? nearest(start, ev.clientY) : undefined); return }
      const target = document.elementsFromPoint(ev.clientX, ev.clientY)
        .map((el) => el.closest<HTMLElement>('[data-sort-item]'))
        .find((el) => el?.dataset.sortRow === id)?.dataset.sortItem ?? ''
      // one move for one button entered: they slide under a still pointer and must not swap back and forth
      if (target === item) over = ''
      else if (target && target !== over) { over = target; move(item, target) }
    }
    const up = () => { stop.current(); setDragging('') }
    stop.current = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      stop.current = () => {}
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  function keys(e: KeyboardEvent<HTMLElement>, item: string) {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    const jump = lines > 1 ? (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0) : 0
    if (!step && !jump) return
    e.preventDefault()
    if (free) {
      remember(scope)
      const from = measure(e.currentTarget)
      place(from, item, step * KEY_STEP, lines > 1 ? lineOf(item) + jump : undefined)
      return
    }
    const target = order[order.indexOf(item) + step]
    if (!target) return
    remember(scope)
    move(item, target)
  }

  const removeDivider = (key: string) => {
    const row = read(id)
    remember(scope)
    const space = { ...row.space }
    delete space[key]
    write(id, { ...row, order: row.order.filter((k) => k !== key), space, dividers: row.dividers.filter((k) => k !== key) })
  }

  const grab = uk ? 'Тягніть, щоб переставити (або стрілки)' : 'Drag to reorder (or arrow keys)'
  const remove = uk ? 'Прибрати роздільник' : 'Remove the divider'
  const button = (key: string) => {
      const item = byId.get(key)!
      const space = free ? stored.space[key] ?? 0 : 0
      return <Fragment key={key}>
        <span data-sort-row={id} data-sort-item={key}
          className={cn(editing && item.wideOnly && 'max-md:!hidden', !editing ? 'contents' : 'relative inline-flex shrink-0 touch-none cursor-move rounded-md outline-1 outline-offset-1 outline-dashed outline-cta/60 focus-visible:outline-2',
            dragging === key && 'opacity-70 ring-2 ring-cta')}
          {...(editing ? { tabIndex: 0, role: 'button', title: grab, 'aria-label': `${item.label}. ${grab}`,
            onPointerDown: (e: PointerEvent<HTMLElement>) => down(e, key), onKeyDown: (e: KeyboardEvent<HTMLElement>) => keys(e, key) } : {})}>
          {item.node}
          {/* while arranging, a press moves the button instead of pressing it */}
          {editing && <span aria-hidden="true" className="absolute inset-0 z-10" />}
          {editing && key.startsWith(DIVIDER) && <button type="button" title={remove} aria-label={remove}
            className="absolute -top-1.5 -right-1.5 z-20 flex size-4 items-center justify-center rounded-full border border-border bg-card text-muted-foreground hover:text-destructive"
            onPointerDown={(e) => e.stopPropagation()} onClick={() => removeDivider(key)}><X aria-hidden="true" className="size-2.5" /></button>}
        </span>
        {/* the empty space after the button: it gives way first when the window gets narrower */}
        {/* on a wrapping line it grows from nothing: a fixed basis would break the line before it could shrink */}
        {space > 6 && <span aria-hidden="true" data-sort-space={key} className="max-md:hidden"
          style={lines > 1 ? { flex: '1 1 0', maxWidth: space - 6 } : { flex: `0 1 ${space - 6}px` }} />}
      </Fragment>
  }
  if (lines <= 1) return <>{order.map(button)}</>
  // one empty line waits under the last one while arranging, so there is somewhere new to drop to
  const used = Math.max(0, ...order.map((key) => lineOf(key))) + 1
  const count = Math.min(lines, used + (editing ? 1 : 0))
  return <>
    {Array.from({ length: count }, (_, n) => (
      <div key={n} data-sort-line={id} className={cn(lineClass, editing && 'min-h-9 rounded-md border border-dashed border-border/60')}>
        {order.filter((key) => lineOf(key) === n).map(button)}
      </div>
    ))}
  </>
}
