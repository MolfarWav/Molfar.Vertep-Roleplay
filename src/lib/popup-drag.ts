// Every popup on a desktop behaves like a window: its top strip drags it, its edges resize it, a side of the
// screen takes it to that half, the top (or a double click on the strip) maximises it, and it opens where it was
// left. Sections have their own frame (WindowTools); this is for the popups opened from them and from each other.

import { SNAP_EDGE, fitWindow, fullRect, snapRect, type WindowRect } from '@/lib/window-layout'

const GRIP = 52
const EDGE = 7
const MIN_W = 320
const MIN_H = 200
/** Narrower popups are confirmations and pickers: they move, but keep their size and their place in the middle. */
const RESIZABLE = 420
const INTERACTIVE = 'button, input, textarea, a, select, label, [role="button"], [role="tab"], [role="slider"], [role="switch"], [contenteditable="true"]'

type Box = { x: number; y: number; w: number; h: number }
const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), Math.max(low, high))

/** The new place of a popup after a drag: `edge` is '' for a move, or the sides being pulled ('e', 'sw'…). */
export function dragBox(start: Box, edge: string, dx: number, dy: number, width: number, height: number): Box {
  if (!edge) {
    // a strip of the popup stays on screen, so it can always be taken back
    return { ...start, x: clamp(start.x + dx, 80 - start.w, width - 80), y: clamp(start.y + dy, 0, height - GRIP) }
  }
  const box = { ...start }
  if (edge.includes('e')) box.w = clamp(start.w + dx, MIN_W, width - start.x)
  if (edge.includes('s')) box.h = clamp(start.h + dy, MIN_H, height - start.y)
  if (edge.includes('w')) {
    box.x = clamp(start.x + dx, 0, start.x + start.w - MIN_W)
    box.w = start.w + start.x - box.x
  }
  if (edge.includes('n')) {
    box.y = clamp(start.y + dy, 0, start.y + start.h - MIN_H)
    box.h = start.h + start.y - box.y
  }
  return box
}

type Saved = { rect: Box | null; max: boolean }
function readSaved(key: string): Saved {
  try {
    const r = JSON.parse(localStorage.getItem(key) ?? 'null')
    const rect = r && [r.x, r.y, r.w, r.h].every(Number.isFinite) ? { x: r.x, y: r.y, w: r.w, h: r.h } : null
    return { rect, max: r?.max === true }
  } catch { return { rect: null, max: false } /* local storage is optional */ }
}

export interface PopupWindow { detach: () => void; reset: () => void; toggleMax: () => void }

/** `onFrame` says whether the popup is big enough for window buttons, and whether it is maximised. */
export function attachPopupDrag(popup: HTMLElement, onFrame: (frame: { max: boolean } | null) => void = () => {}): PopupWindow {
  const original = popup.getAttribute('style')
  const section = () => !!popup.querySelector('[data-window-tools]')
  const active = () => window.innerWidth >= 768 && !section()
  // a yes-or-no question has only its × and its answers
  const question = popup.hasAttribute('data-question')
  const big = !question && !section() && window.innerWidth >= 768 && popup.offsetWidth >= RESIZABLE
  const name = popup.dataset.testid || popup.querySelector('[data-slot="dialog-title"]')?.textContent?.trim() || ''
  const key = big && name ? 'vertep.popup.v1.' + name : ''
  const saved: Saved = key ? readSaved(key) : { rect: null, max: false }
  let drag: { box: Box; edge: string; x: number; y: number; id: number; moved: boolean; transition: string } | null = null
  let placed = false

  function place(b: Box) {
    placed = true
    Object.assign(popup.style, {
      left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px',
      maxWidth: 'none', maxHeight: 'none', margin: '0px', translate: 'none', transform: 'none',
    })
  }
  const frame = () => onFrame(big ? { max: saved.max } : null)
  function restore() {
    if (!placed) return
    placed = false
    if (original === null) popup.removeAttribute('style')
    else popup.setAttribute('style', original)
  }
  /** Puts the popup where it was left; without a place of its own it stays as it was designed. */
  function apply() {
    frame()
    if (!active() || (!saved.max && !saved.rect)) return restore()
    place(saved.max ? fullRect(innerWidth, innerHeight) : fitWindow(saved.rect!, innerWidth, innerHeight))
  }
  function save() {
    if (!key) return
    try {
      if (saved.rect || saved.max) localStorage.setItem(key, JSON.stringify({ ...saved.rect, max: saved.max }))
      else localStorage.removeItem(key)
    } catch { /* still usable until close */ }
  }
  function toggleMax() {
    saved.max = !saved.max
    save()
    apply()
  }
  function reset() {
    saved.rect = null
    saved.max = false
    save()
    apply()
  }

  /** What a press here would do: resize from those sides, move (''), or nothing (null). */
  function zone(e: MouseEvent): string | null {
    if (!(e.target instanceof Element) || !popup.contains(e.target)) return null
    const r = popup.getBoundingClientRect()
    if (r.width >= RESIZABLE && !question) {
      // a popup that scrolls as a whole keeps its scrollbar: only the very edge beside it resizes
      const right = popup.offsetWidth - popup.clientWidth > 2 ? 3 : EDGE
      const edge = (e.clientY - r.top <= EDGE ? 'n' : r.bottom - e.clientY <= EDGE ? 's' : '')
        + (e.clientX - r.left <= EDGE ? 'w' : r.right - e.clientX <= right ? 'e' : '')
      if (edge) return edge
    }
    return e.clientY - r.top <= GRIP && !e.target.closest(INTERACTIVE) ? '' : null
  }

  const ghost = document.createElement('div')
  ghost.className = 'pointer-events-none fixed z-[60] rounded-xl border-2 border-cta bg-cta/10'
  const preview = (r: WindowRect | null) => {
    if (!r) return ghost.remove()
    Object.assign(ghost.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' })
    if (!ghost.isConnected) document.body.append(ghost)
  }
  const target = (e: PointerEvent): WindowRect | 'max' | null => !big ? null
    : e.clientY <= SNAP_EDGE ? 'max' : snapRect(e.clientX, innerWidth, innerHeight)

  function move(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    if (!drag.moved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return
    drag.moved = true
    popup.style.transition = 'none'
    if (saved.max) {
      // dragging a maximised popup restores it under the pointer
      saved.max = false
      frame()
      const w = saved.rect?.w ?? Math.min(1000, innerWidth * 0.7)
      const h = saved.rect?.h ?? innerHeight * 0.8
      const share = (drag.x - drag.box.x) / drag.box.w
      drag.box = { x: drag.x - w * share, y: drag.box.y, w, h }
    }
    saved.rect = dragBox(drag.box, drag.edge, dx, dy, innerWidth, innerHeight)
    place(saved.rect)
    if (!drag.edge) {
      const to = target(e)
      preview(to === 'max' ? fullRect(innerWidth, innerHeight) : to)
    }
  }
  function up(e: PointerEvent) {
    if (drag?.id !== e.pointerId) return
    popup.style.transition = drag.transition
    if (drag.moved) {
      const to = drag.edge || e.type === 'pointercancel' ? null : target(e)
      if (to === 'max') { saved.max = true; saved.rect = drag.box; apply() }
      else if (to) { saved.rect = fitWindow(to, innerWidth, innerHeight); apply() }
      save()
    }
    drag = null
    preview(null)
    unlisten()
  }
  function unlisten() {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
  }
  function down(e: PointerEvent) {
    if (!active() || e.button !== 0 || !e.isPrimary) return
    const edge = zone(e)
    if (edge === null) return
    e.preventDefault()
    const r = popup.getBoundingClientRect()
    drag = { box: { x: r.left, y: r.top, w: r.width, h: r.height }, edge, x: e.clientX, y: e.clientY, id: e.pointerId,
      moved: false, transition: popup.style.transition }
    // listen on the window: a fast drag leaves the popup between two events
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  function hover(e: PointerEvent) {
    if (drag) return
    const edge = active() ? zone(e) : null
    popup.style.cursor = edge === null ? '' : edge ? edge + '-resize' : 'move'
  }
  function double(e: MouseEvent) {
    if (big && active() && zone(e) === '') toggleMax()
  }

  if (big) popup.dataset.popupWindow = ''
  apply()
  window.addEventListener('resize', apply)
  popup.addEventListener('pointerdown', down)
  popup.addEventListener('pointermove', hover)
  popup.addEventListener('dblclick', double)
  return {
    reset,
    toggleMax,
    detach: () => {
      preview(null)
      unlisten()
      delete popup.dataset.popupWindow
      window.removeEventListener('resize', apply)
      popup.removeEventListener('pointerdown', down)
      popup.removeEventListener('pointermove', hover)
      popup.removeEventListener('dblclick', double)
    },
  }
}
