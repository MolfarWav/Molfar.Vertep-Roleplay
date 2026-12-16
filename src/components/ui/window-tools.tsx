import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowsOutCardinal, Check, ArrowCounterClockwise, DotsSix } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/use-t'
import { adjustWindow, fitWindow, type WindowRect } from '@/lib/window-layout'

const edges = ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se']
const available = () => window.innerWidth >= 768 && window.innerHeight >= 420
function readRect(key: string) {
  try {
    const r = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (r && [r.x, r.y, r.w, r.h].every(Number.isFinite)) return r as WindowRect
  } catch { /* local storage is optional */ }
  return null
}

export function WindowTools({ name }: { name: string }) {
  const t = useT()
  const tools = useRef<HTMLDivElement>(null)
  const [editing, setEditing] = useState(false)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [visible, setVisible] = useState(false)
  const key = 'vertep.window.v1.' + name
  const reset = useRef(() => {})

  useLayoutEffect(() => {
    const header = tools.current?.parentElement
    const popup = header?.closest<HTMLElement>('[data-slot="dialog-content"]')
    if (!header || !popup) return
    const original = { left: popup.style.left, top: popup.style.top, width: popup.style.width,
      height: popup.style.height, maxWidth: popup.style.maxWidth, maxHeight: popup.style.maxHeight }
    let rect = readRect(key)
    function apply() {
      setVisible(available())
      if (!available() || !rect) {
        Object.assign(popup!.style, original)
        return
      }
      const { x, y, w, h } = fitWindow(rect, innerWidth, innerHeight)
      Object.assign(popup!.style, { left: x + w / 2 + 'px', top: y + h / 2 + 'px',
        width: w + 'px', height: h + 'px', maxWidth: 'none', maxHeight: 'none' })
    }
    const save = () => {
      try {
        if (rect) localStorage.setItem(key, JSON.stringify(rect))
        else localStorage.removeItem(key)
      } catch { /* still usable until close */ }
    }
    reset.current = () => { rect = null; save(); apply() }
    apply()
    setHost(popup)
    window.addEventListener('resize', apply)
    const getRect = () => {
      const { left: x, top: y, width: w, height: h } = popup.getBoundingClientRect()
      return { x, y, w, h }
    }
    let drag: { start: WindowRect; edge: string; x: number; y: number; id: number } | null = null
    function down(e: PointerEvent) {
      if (!editing || !available() || e.button !== 0 || !e.isPrimary || !(e.target instanceof Element)) return
      const edge = e.target.getAttribute('data-window-edge')
      if (!edge && (!header!.contains(e.target) || e.target.closest('button, input, a, select, [role="button"]'))) return
      e.preventDefault()
      popup!.setPointerCapture(e.pointerId)
      drag = { start: getRect(), edge: edge ?? 'move', x: e.clientX, y: e.clientY, id: e.pointerId }
    }
    function move(e: PointerEvent) {
      if (!drag || drag.id !== e.pointerId) return
      rect = adjustWindow(drag.start, drag.edge, e.clientX - drag.x, e.clientY - drag.y, innerWidth, innerHeight)
      apply()
    }
    function up(e: PointerEvent) {
      if (drag?.id !== e.pointerId) return
      drag = null
      save()
    }
    function arrows(e: KeyboardEvent) {
      if (!editing || !tools.current?.contains(e.target as Node) || !e.key.startsWith('Arrow')) return
      e.preventDefault()
      const dx = e.key === 'ArrowLeft' ? -20 : e.key === 'ArrowRight' ? 20 : 0
      const dy = e.key === 'ArrowUp' ? -20 : e.key === 'ArrowDown' ? 20 : 0
      rect = adjustWindow(getRect(), e.shiftKey ? 'se' : 'move', dx, dy, innerWidth, innerHeight)
      apply()
      save()
    }
    if (editing) {
      header.style.cursor = 'move'
      header.style.userSelect = 'none'
      popup.addEventListener('pointerdown', down)
      popup.addEventListener('pointermove', move)
      popup.addEventListener('lostpointercapture', up)
      popup.addEventListener('keydown', arrows)
    }
    return () => {
      Object.assign(popup.style, original)
      header.style.cursor = ''
      header.style.userSelect = ''
      window.removeEventListener('resize', apply)
      popup.removeEventListener('pointerdown', down)
      popup.removeEventListener('pointermove', move)
      popup.removeEventListener('lostpointercapture', up)
      popup.removeEventListener('keydown', arrows)
    }
  }, [key, editing])

  return <div ref={tools} className={visible ? 'flex shrink-0 items-center gap-1' : 'hidden'}>
    {editing && <>
      <DotsSix aria-hidden className="size-5 text-cta" />
      <Button variant="ghost" size="sm" onClick={() => reset.current()}><ArrowCounterClockwise />{t('window.reset')}</Button>
    </>}
    <Button variant={editing ? 'outline' : 'ghost'} size={editing ? 'sm' : 'icon-sm'}
      aria-pressed={editing} aria-label={t(editing ? 'window.done' : 'window.edit')}
      data-guide="window.edit" title={t(editing ? 'window.move' : 'window.edit')}
      onClick={() => setEditing(!editing)}>
      {editing ? <><Check />{t('window.done')}</> : <ArrowsOutCardinal />}
    </Button>
    {editing && visible && host && createPortal(<>
      <div className="pointer-events-none absolute inset-0 z-40 rounded-[inherit] ring-2 ring-inset ring-cta/70" />
      {edges.map(edge => <div key={edge} data-window-edge={edge} aria-hidden="true"
        className="absolute z-50 touch-none"
        style={{ cursor: edge + '-resize', top: edge.includes('s') ? undefined : edge.includes('n') ? 0 : 10,
          bottom: edge.includes('n') ? undefined : edge.includes('s') ? 0 : 10,
          left: edge.includes('e') ? undefined : edge.includes('w') ? 0 : 10,
          right: edge.includes('w') ? undefined : edge.includes('e') ? 0 : 10,
          width: /e|w/.test(edge) ? (edge.length === 2 ? 14 : 7) : undefined,
          height: /n|s/.test(edge) ? (edge.length === 2 ? 14 : 7) : undefined }} />)}
    </>, host)}
  </div>
}
