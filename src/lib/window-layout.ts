export type WindowRect = { x: number; y: number; w: number; h: number }
const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), high)

/** `left` is what the side rail takes: windows never cover it, so the menu stays in reach. */
export function fitWindow(r: WindowRect, width: number, height: number, left = 0): WindowRect {
  const w = clamp(r.w, Math.min(560, width - left - 16), width - left - 16)
  const h = clamp(r.h, 320, height - 16)
  return { w, h, x: clamp(r.x, left + 8, width - w - 8), y: clamp(r.y, 8, height - h - 8) }
}

/** The whole work area: what a maximised window takes. */
export const fullRect = (width: number, height: number, left = 0): WindowRect =>
  ({ x: left + 8, y: 8, w: width - left - 16, h: height - 16 })

/** How far one window stands below the one under it: a whole title bar, so every open window can be read and clicked. */
const LADDER = 52
const LADDER_MAX = 5

/** The place of a window nobody moved: `index` counts from the back of `total` open ones, the front one is lowest.
 *  Past five windows the oldest share the first step. */
export function ladderRect(index: number, total: number, width: number, height: number, left = 0): WindowRect {
  const n = clamp(total, 1, LADDER_MAX)
  const step = clamp(index - (total - n), 0, n - 1)
  const drop = LADDER * (n - 1)
  const w = Math.min(1180, width - left - 48)
  const h = Math.max(320, Math.min(height * 0.86, height - 24 - drop))
  const x = left + (width - left - w) / 2 + (step - (n - 1) / 2) * Math.min(24, (width - left - w) / n)
  return { w, h, x, y: Math.max(8, (height - h - drop) / 2) + step * LADDER }
}

/** How near an edge the pointer has to be to snap. Wider than on a real desktop: the app is a frame inside the
 *  shell, and the pointer may stop being reported once it leaves it. */
export const SNAP_EDGE = 24

/** Dragging a window to a side of the screen gives it that half, as desktop systems do. */
export function snapRect(px: number, width: number, height: number, left = 0): WindowRect | null {
  const half = (width - left) / 2
  if (px <= left + SNAP_EDGE) return { x: left + 8, y: 8, w: half - 12, h: height - 16 }
  if (px >= width - SNAP_EDGE) return { x: left + half + 4, y: 8, w: half - 12, h: height - 16 }
  return null
}

export function adjustWindow(start: WindowRect, edge: string, dx: number, dy: number, width: number, height: number, inset = 0) {
  const r = fitWindow(start, width, height, inset)
  if (edge === 'move') return fitWindow({ ...r, x: r.x + dx, y: r.y + dy }, width, height, inset)
  if (edge.includes('w')) {
    const left = clamp(r.x + dx, inset + 8, Math.max(inset + 8, r.x + r.w - 560))
    r.w += r.x - left
    r.x = left
  }
  if (edge.includes('n')) {
    const top = clamp(r.y + dy, 8, r.y + r.h - 320)
    r.h += r.y - top
    r.y = top
  }
  if (edge.includes('e')) r.w = clamp(r.w + dx, 560, width - r.x - 8)
  if (edge.includes('s')) r.h = clamp(r.h + dy, 320, height - r.y - 8)
  return fitWindow(r, width, height, inset)
}
