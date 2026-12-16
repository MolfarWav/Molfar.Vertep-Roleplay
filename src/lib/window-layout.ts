export type WindowRect = { x: number; y: number; w: number; h: number }
const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), high)

export function fitWindow(r: WindowRect, width: number, height: number): WindowRect {
  const w = clamp(r.w, 560, width - 16)
  const h = clamp(r.h, 320, height - 16)
  return { w, h, x: clamp(r.x, 8, width - w - 8), y: clamp(r.y, 8, height - h - 8) }
}

export function adjustWindow(start: WindowRect, edge: string, dx: number, dy: number, width: number, height: number) {
  const r = fitWindow(start, width, height)
  if (edge === 'move') return fitWindow({ ...r, x: r.x + dx, y: r.y + dy }, width, height)
  if (edge.includes('w')) {
    const left = clamp(r.x + dx, 8, r.x + r.w - 560)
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
  return fitWindow(r, width, height)
}
