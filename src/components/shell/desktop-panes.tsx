import { useState, type ReactNode } from 'react'
import { ArrowsClockwise, CaretDown, CaretRight, ArrowCounterClockwise, SidebarSimple, X } from '@phosphor-icons/react'
import { useApp } from '@/lib/store'
import { resolveLanguage } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const sides = ['left','top','right','bottom'] as const
const defaults = { side: 0, width: 0, height: 0, collapsed: false }
type PaneState = typeof defaults
function read(key: string): PaneState {
  try {
    const s = JSON.parse(localStorage.getItem(key) || 'null')
    if (s && Number.isInteger(s.side) && s.side >= 0 && s.side < sides.length &&
      Number.isFinite(s.width) && Number.isFinite(s.height)) return s
  } catch { /* Keep defaults if storage is unavailable. */ }
  return defaults
}

export function DesktopPanes({ name, masterWidth, master, detail }: {
  name: string; masterWidth: string; master: ReactNode; detail: ReactNode
}) {
  const key = 'vertep.panes.v1.' + name
  const uk = useApp(s => resolveLanguage(s.settings.language) === 'uk')
  const [state, set] = useState(() => read(key))
  const [edit, setEdit] = useState(false)
  const update = (patch: Partial<PaneState>) => {
    const next = { ...state, ...patch }
    set(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* Session only. */ }
  }
  const side = sides[state.side]
  const horizontal = side === 'left' || side === 'right'
  const reverse = side === 'right' || side === 'bottom'
  const { collapsed } = state
  const size = horizontal ? state.width : state.height
  const label = (uk ? ['Зліва','Зверху','Справа','Знизу'] : ['Left','Top','Right','Bottom'])[state.side]
  const toggle = collapsed ? (uk ? 'Розгорнути список' : 'Expand list') : (uk ? 'Згорнути список' : 'Collapse list')
  const change = uk ? 'Панелі' : 'Panels'
  const reset = uk ? 'Скинути' : 'Reset'
  const done = uk ? 'Готово' : 'Done'
  const grip = uk ? 'Змінити розмір списку' : 'Resize list'
  const limit = (value: number) => Math.max(horizontal ? 210 : 140, Math.round(value))
  const adjust = (value: number, extent: number) => {
    const next = Math.min(limit(value), Math.floor(extent * 0.66))
    update(horizontal ? { width: next } : { height: next })
  }
  const icon = 'inline-flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-muted focus-visible:ring-2 focus-visible:ring-cta'
  return <div data-panes={name} data-side={side} className={cn('flex h-full min-h-0 min-w-0 overflow-hidden',
    horizontal ? reverse ? 'flex-row-reverse' : 'flex-row' : reverse ? 'flex-col-reverse' : 'flex-col')}>
    <div className={cn('flex min-h-0 min-w-0 shrink-0 flex-col border-border',
        horizontal ? [reverse ? 'border-l' : 'border-r', collapsed ? 'w-10' : masterWidth] :
        [reverse ? 'border-t' : 'border-b', collapsed ? 'h-10' : 'h-1/3'])}
      style={collapsed ? undefined : horizontal ? { width: size || undefined, maxWidth: '66%' } : { height: size || undefined, maxHeight: '66%' }}>
      <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-border px-1 py-0.5 text-xs text-muted-foreground">
        <button type="button" className={icon} title={toggle} aria-label={toggle} aria-expanded={!collapsed} onClick={() => update({ collapsed: !collapsed })}>
          {collapsed ? <CaretRight /> : <CaretDown />}
        </button>
        {!collapsed && <>
          {edit && <>
            <button type="button" className={cn(icon, 'w-auto gap-1 px-1 text-cta')} onClick={() => update({ side: (state.side+1)%4 })}>
              <ArrowsClockwise />{label}
            </button>
            <button type="button" className={icon} title={reset} aria-label={reset} onClick={() => update(defaults)}><ArrowCounterClockwise /></button>
          </>}
          <button type="button" className={cn(icon,'ml-auto w-auto gap-1.5 border border-cta/60 px-2 font-semibold text-cta hover:bg-cta/10')} aria-pressed={edit} onClick={() => setEdit(!edit)}>
            {edit ? <X /> : <SidebarSimple />}{edit ? done : change}
          </button>
        </>}
      </div>
      <div hidden={collapsed} className={cn("min-h-0 min-w-0 flex-1 overflow-hidden", !collapsed && "flex flex-col")}>{master}</div>
    </div>
    {!collapsed && <button type="button" aria-label={grip} title={grip} className={cn('shrink-0 touch-none hover:bg-cta/60 focus-visible:bg-cta', edit && 'bg-cta/40',
      horizontal ? 'w-1.5 cursor-ew-resize' : 'h-1.5 cursor-ns-resize')}
      onPointerDown={e => {
        if (e.button !== 0) return
        const el = e.currentTarget
        el.setPointerCapture(e.pointerId)
        const rect = el.previousElementSibling!.getBoundingClientRect()
        el.dataset.start = String(horizontal ? e.clientX : e.clientY)
        el.dataset.size = String(horizontal ? rect.width : rect.height)
      }}
      onPointerMove={e => {
        const el = e.currentTarget
        if (!el.hasPointerCapture(e.pointerId)) return
        const delta = (horizontal ? e.clientX : e.clientY) - Number(el.dataset.start)
        const rect = el.parentElement!.getBoundingClientRect()
        adjust(Number(el.dataset.size) + delta * (reverse ? -1 : 1), horizontal ? rect.width : rect.height)
      }}
      onKeyDown={e => {
        if (!(horizontal ? ['ArrowLeft','ArrowRight'] : ['ArrowUp','ArrowDown']).includes(e.key)) return
        e.preventDefault()
        const rect = e.currentTarget.previousElementSibling!.getBoundingClientRect()
        const area = e.currentTarget.parentElement!.getBoundingClientRect()
        const step = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 20 : -20
        adjust((horizontal ? rect.width : rect.height) + step * (reverse ? -1 : 1), horizontal ? area.width : area.height)
      }} />}
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">{detail}</div>
  </div>
}
