import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowCounterClockwise, ArrowsIn, ArrowsOut } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/use-t'
import { SNAP_EDGE, adjustWindow, fitWindow, fullRect, ladderRect, snapRect, type WindowRect } from '@/lib/window-layout'

const edges = ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se']
const available = () => window.innerWidth >= 768 && window.innerHeight >= 420
/** What the side rail takes on the left. */
const railWidth = () => document.querySelector('[data-window-inset]')?.getBoundingClientRect().right ?? 0
// whether a mouse button or a finger is down anywhere
let pressed = false
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { pressed = true }, true)
  for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, () => { pressed = false }, true)
}
type Saved = { rect: WindowRect | null; max: boolean }

function readSaved(key: string): Saved {
  try {
    const r = JSON.parse(localStorage.getItem(key) ?? 'null')
    const rect = r && [r.x, r.y, r.w, r.h].every(Number.isFinite) ? { x: r.x, y: r.y, w: r.w, h: r.h } : null
    return { rect, max: r?.max === true }
  } catch { return { rect: null, max: false } /* local storage is optional */ }
}

/**
 * Makes the dialog around it behave as a desktop window: the title bar drags it, the edges and corners resize
 * it, a side of the screen takes it to that half and the top (or a double click on the title bar) maximises it.
 * A `windowed` popup (a section) starts and stays beside the rail; until it is moved it stands in a ladder with the
 * others (`index` of `total`, from the back), so every title bar shows.
 * Other popups keep their own first size and may use the whole screen.
 */
export function WindowTools({ name, index = 0, total = 1, windowed = false, menu }: {
  name: string
  index?: number
  total?: number
  windowed?: boolean
  /** Holds the reset, and whatever else the window has, in place of the reset button. */
  menu?: (reset: () => void) => React.ReactNode
}) {
  const t = useT()
  const tools = useRef<HTMLDivElement>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [visible, setVisible] = useState(false)
  const [max, setMax] = useState(false)
  const step = useRef({ index, total })
  const key = 'vertep.window.v1.' + name
  const actions = useRef({ reset: () => {}, toggleMax: () => {}, settle: () => {} })

  useLayoutEffect(() => {
    const header = tools.current?.parentElement
    const popup = header?.closest<HTMLElement>('[data-slot="dialog-content"]')
    if (!header || !popup) return
    const original = { left: popup.style.left, top: popup.style.top, width: popup.style.width,
      height: popup.style.height, maxWidth: popup.style.maxWidth, maxHeight: popup.style.maxHeight,
      marginLeft: popup.style.marginLeft, marginTop: popup.style.marginTop }
    const saved = readSaved(key)
    function place({ x, y, w, h }: WindowRect) {
      Object.assign(popup!.style, { left: x + w / 2 + 'px', top: y + h / 2 + 'px', width: w + 'px', height: h + 'px',
        maxWidth: 'none', maxHeight: 'none', marginLeft: '0px', marginTop: '0px' })
    }
    const inset = () => (windowed ? railWidth() : 0)
    const first = (): WindowRect => {
      return ladderRect(step.current.index, step.current.total, innerWidth, innerHeight, inset())
    }
    function apply() {
      setVisible(available())
      setMax(saved.max)
      if (!available() || (!windowed && !saved.rect && !saved.max)) {
        Object.assign(popup!.style, original)
        return
      }
      place(saved.max ? fullRect(innerWidth, innerHeight, inset()) : fitWindow(saved.rect ?? first(), innerWidth, innerHeight, inset()))
    }
    const save = () => {
      try {
        if (saved.rect || saved.max) localStorage.setItem(key, JSON.stringify({ ...saved.rect, max: saved.max }))
        else localStorage.removeItem(key)
      } catch { /* still usable until close */ }
    }
    const getRect = () => {
      const { left: x, top: y, width: w, height: h } = popup.getBoundingClientRect()
      return { x, y, w, h }
    }
    actions.current = {
      reset: () => { saved.rect = null; saved.max = false; save(); apply() },
      toggleMax: () => { saved.max = !saved.max; save(); apply() },
      settle: () => { if (windowed && !saved.rect && !saved.max) apply() },
    }
    apply()
    setHost(popup)
    const ghost = document.createElement('div')
    ghost.className = 'pointer-events-none fixed z-[47] rounded-xl border-2 border-cta bg-cta/10'
    const preview = (r: WindowRect | null) => {
      if (!r) return ghost.remove()
      Object.assign(ghost.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' })
      if (!ghost.isConnected) document.body.append(ghost)
    }
    const target = (e: PointerEvent): WindowRect | 'max' | null =>
      e.clientY <= SNAP_EDGE ? 'max' : snapRect(e.clientX, innerWidth, innerHeight, inset())
    const onTitle = (el: EventTarget | null) => el instanceof Element && header.contains(el)
      && !el.closest('button, input, textarea, a, select, [role="button"], [role="tab"]')
    let drag: { start: WindowRect; edge: string; x: number; y: number; id: number; moved: boolean } | null = null
    function down(e: PointerEvent) {
      if (!available() || e.button !== 0 || !e.isPrimary || !(e.target instanceof Element)) return
      const edge = e.target.getAttribute('data-window-edge')
      if (!edge && !onTitle(e.target)) return
      e.preventDefault()
      // preventDefault keeps the focus where it was: the window taken hold of must get it, for Escape and typing
      if (!popup!.contains(document.activeElement)) popup!.focus({ preventScroll: true })
      popup!.setPointerCapture(e.pointerId)
      drag = { start: getRect(), edge: edge ?? 'move', x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }
    }
    function move(e: PointerEvent) {
      if (!drag || drag.id !== e.pointerId) return
      const dx = e.clientX - drag.x
      const dy = e.clientY - drag.y
      // a click or a double click on the title bar must not nudge the window
      if (!drag.moved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return
      drag.moved = true
      if (saved.max) {
        // dragging a maximised window restores it under the pointer
        saved.max = false
        setMax(false)
        const w = saved.rect?.w ?? Math.min(1180, innerWidth * 0.8)
        const h = saved.rect?.h ?? innerHeight * 0.8
        const share = (drag.x - drag.start.x) / drag.start.w
        drag.start = { x: drag.x - w * share, y: drag.start.y, w, h }
      }
      saved.rect = adjustWindow(drag.start, drag.edge, dx, dy, innerWidth, innerHeight, inset())
      place(saved.rect)
      if (drag.edge === 'move') {
        const to = target(e)
        preview(to === 'max' ? fullRect(innerWidth, innerHeight, inset()) : to)
      }
    }
    function up(e: PointerEvent) {
      if (drag?.id !== e.pointerId) return
      if (drag.moved && drag.edge === 'move') {
        const to = target(e)
        if (to === 'max') { saved.max = true; saved.rect = drag.start; apply() }
        else if (to) { saved.rect = fitWindow(to, innerWidth, innerHeight, inset()); apply() }
      }
      if (drag.moved) save()
      drag = null
      preview(null)
    }
    function double(e: MouseEvent) {
      // the pointer capture of the drag retargets this event to the popup, so look at what is under it
      if (available() && onTitle(document.elementFromPoint(e.clientX, e.clientY))) actions.current.toggleMax()
    }
    function arrows(e: KeyboardEvent) {
      if (!tools.current?.contains(e.target as Node) || !e.key.startsWith('Arrow')) return
      e.preventDefault()
      const dx = e.key === 'ArrowLeft' ? -20 : e.key === 'ArrowRight' ? 20 : 0
      const dy = e.key === 'ArrowUp' ? -20 : e.key === 'ArrowDown' ? 20 : 0
      saved.max = false
      setMax(false)
      saved.rect = adjustWindow(getRect(), e.shiftKey ? 'se' : 'move', dx, dy, innerWidth, innerHeight, inset())
      place(saved.rect)
      save()
    }
    header.style.cursor = 'move'
    header.style.userSelect = 'none'
    header.style.touchAction = 'none'
    window.addEventListener('resize', apply)
    popup.addEventListener('pointerdown', down)
    popup.addEventListener('pointermove', move)
    popup.addEventListener('pointerup', up)
    popup.addEventListener('pointercancel', up)
    popup.addEventListener('dblclick', double)
    popup.addEventListener('keydown', arrows)
    return () => {
      preview(null)
      Object.assign(popup.style, original)
      header.style.cursor = ''
      header.style.userSelect = ''
      header.style.touchAction = ''
      window.removeEventListener('resize', apply)
      popup.removeEventListener('pointerdown', down)
      popup.removeEventListener('pointermove', move)
      popup.removeEventListener('pointerup', up)
      popup.removeEventListener('pointercancel', up)
      popup.removeEventListener('dblclick', double)
      popup.removeEventListener('keydown', arrows)
    }
  }, [key, windowed])

  // Another window came, went or was brought to the front: the ladder closes up. A press on this window may be what did
  // it, so it moves only after the press has done its work.
  useEffect(() => {
    step.current = { index, total }
    if (!pressed) { actions.current.settle(); return }
    const later = () => { timer = setTimeout(() => actions.current.settle()) }
    let timer: ReturnType<typeof setTimeout> | undefined
    window.addEventListener('pointerup', later, { once: true })
    window.addEventListener('pointercancel', later, { once: true })
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerup', later)
      window.removeEventListener('pointercancel', later)
    }
  }, [index, total])

  return <div ref={tools} data-window-tools="" className={visible ? 'flex shrink-0 items-center gap-1' : 'hidden'} title={t('window.move')}>
    {menu ? menu(() => actions.current.reset()) : <Button variant="ghost" size="icon-sm" data-guide="window.edit" aria-label={t('window.reset')} title={t('window.reset')}
      onClick={() => actions.current.reset()}><ArrowCounterClockwise /></Button>}
    <Button variant="ghost" size="icon-sm" aria-pressed={max}
      aria-label={t(max ? 'nav.drawerRestore' : 'nav.drawerFull')} title={t(max ? 'nav.drawerRestore' : 'nav.drawerFull')}
      onClick={() => actions.current.toggleMax()}>
      {max ? <ArrowsIn /> : <ArrowsOut />}
    </Button>
    {visible && host && createPortal(<>
      {edges.map(edge => <div key={edge} data-window-edge={edge} aria-hidden="true"
        className="absolute z-50 touch-none"
        style={{ cursor: edge + '-resize', top: edge.includes('s') ? undefined : edge.includes('n') ? 0 : 10,
          bottom: edge.includes('n') ? undefined : edge.includes('s') ? 0 : 10,
          left: edge.includes('e') ? undefined : edge.includes('w') ? 0 : 10,
          right: edge.includes('w') ? undefined : edge.includes('e') ? 0 : 10,
          width: /e|w/.test(edge) ? (edge.length === 2 ? 14 : 6) : undefined,
          height: /n|s/.test(edge) ? (edge.length === 2 ? 14 : 6) : undefined }} />)}
    </>, host)}
  </div>
}
