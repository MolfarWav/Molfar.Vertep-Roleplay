// The grip on top of a grown message box: how tall the box may get before it scrolls, so a long message does not
// cover the chat. Remembered on this device; a double click gives the automatic height back.
import { useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { useT } from '@/hooks/use-t'

const KEY = 'rp.composer.max'
const MIN = 56
const STEP = 24

const read = () => {
  try { return Number(localStorage.getItem(KEY)) || 0 } catch { return 0 }
}

export function useComposerCap(box: RefObject<HTMLTextAreaElement | null>) {
  const [cap, setCap] = useState(read)
  const set = (next: number) => {
    const el = box.current
    const before = el?.offsetHeight ?? 0
    const value = next ? Math.round(Math.min(window.innerHeight * 0.5, Math.max(MIN, next))) : 0
    setCap(value)
    try {
      if (value) localStorage.setItem(KEY, String(value))
      else localStorage.removeItem(KEY)
    } catch { /* this visit only */ }
    if (!el) return
    el.style.maxHeight = value ? `min(${value}px, 50dvh)` : ''
    // the log keeps the line being read in place, as it does while the box grows with the text
    const log = document.querySelector<HTMLElement>('[data-chat-log]')
    if (log) log.scrollTop += el.offsetHeight - before
  }
  return { cap, set, style: cap ? { maxHeight: `min(${cap}px, 50dvh)` } : undefined }
}

export function ComposerGrip({ box, set }: { box: RefObject<HTMLTextAreaElement | null>; set: (next: number) => void }) {
  const t = useT()
  const from = useRef<{ y: number; height: number } | null>(null)
  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    from.current = { y: e.clientY, height: box.current?.offsetHeight ?? MIN }
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (from.current) set(from.current.height + from.current.y - e.clientY)
  }
  const up = () => { from.current = null }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    set((box.current?.offsetHeight ?? MIN) + (e.key === 'ArrowUp' ? STEP : -STEP))
  }
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={t('composer.resize')}
      title={t('composer.resize')}
      tabIndex={0}
      data-testid="composer-grip"
      className="absolute -top-3 left-1/2 z-10 flex h-5 w-24 -translate-x-1/2 cursor-ns-resize touch-none items-center justify-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={() => set(0)}
      onKeyDown={key}
    >
      <span aria-hidden="true" className="h-1.5 w-12 rounded-full bg-muted-foreground/60" />
    </div>
  )
}
