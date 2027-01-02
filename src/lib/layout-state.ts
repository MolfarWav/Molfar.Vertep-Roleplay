export interface Arrangement {
  order: string[]
  pins: string[]
  folded: string[]
  accordions: string[]
  /** `start` is the column a block narrowed from its left side begins at; without it the block flows. */
  sizes: Record<string, { span: number; height: number; start?: number }>
  /** places in free mode: x and w are shares of the width (they follow the window), y and h are pixels */
  rects: Record<string, FreeRect>
  /** free mode stacking: the last is in front */
  front: string[]
  /** blocks put away (#630): not drawn, offered back under the blocks. Absent = none. */
  hidden?: string[]
}

export type FreeRect = { x: number; y: number; w: number; h: number }
const MIN_SHARE = 0.15
const MIN_HEIGHT = 60
/** The lowest a block in the grid can be pulled: a row of portraits is shorter than a card. */
export const MIN_BLOCK_HEIGHT = 40
const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), high)

export function fitFree(r: FreeRect): FreeRect {
  const w = clamp(r.w, MIN_SHARE, 1)
  return { w, x: clamp(r.x, 0, 1 - w), y: clamp(Math.round(r.y), 0, 8000), h: clamp(Math.round(r.h), MIN_HEIGHT, 2400) }
}

/** A drag in free mode: `edge` is '' to move, or 'e', 'w', 's', 'se' to resize. `width` is the area's, in pixels. */
export function dragFree(start: FreeRect, edge: string, dx: number, dy: number, width: number): FreeRect {
  const share = width > 0 ? dx / width : 0
  if (!edge) return fitFree({ ...start, x: start.x + share, y: start.y + dy })
  if (edge === 'w') {
    const x = clamp(start.x + share, 0, Math.max(0, start.x + start.w - MIN_SHARE))
    return fitFree({ ...start, x, w: start.x + start.w - x })
  }
  return fitFree({ ...start,
    w: edge.includes('e') ? Math.min(start.w + share, 1 - start.x) : start.w,
    h: edge.includes('s') ? start.h + dy : start.h })
}

export interface RowBox { id: string; left: number; width: number }

/**
 * A button of a row dragged along its whole width: `boxes` are where the buttons stood when the drag began.
 * The others stay put unless they are in the way. Returns the order and the empty space after each button,
 * which is what the row stores: a narrower window shrinks the space, so nothing ever overlaps.
 */
export function placeRow(boxes: RowBox[], id: string, dx: number, width: number, gap: number) {
  const next = boxes.map(box => box.id === id
    ? { ...box, left: clamp(box.left + dx, 0, Math.max(0, width - box.width)) } : { ...box })
  next.sort((a, b) => a.left + a.width / 2 - (b.left + b.width / 2))
  let edge = 0
  for (const box of next) { box.left = Math.max(box.left, edge); edge = box.left + box.width + gap }
  let limit = width
  for (let i = next.length - 1; i >= 0; i--) {
    const box = next[i]!
    box.left = Math.min(box.left, limit - box.width)
    limit = box.left - gap
  }
  const space: Record<string, number> = {}
  next.forEach((box, i) => {
    const end = i + 1 < next.length ? next[i + 1]!.left - gap : width
    // rounded down: a pixel too many would push the last button onto another line
    const free = Math.floor(end - box.left - box.width)
    if (free > 0) space[box.id] = free
  })
  return { order: next.map(box => box.id), space }
}

export const toFront = (state: Arrangement, id: string): Arrangement =>
  state.front.at(-1) === id ? state : { ...state, front: [...state.front.filter(k => k !== id), id] }

export function arrangement(raw: unknown): Arrangement {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Partial<Arrangement>
  const list = (v: unknown) => Array.isArray(v) ? [...new Set(v.filter((id): id is string => typeof id === 'string'))] : []
  const sizes: Arrangement['sizes'] = {}
  for (const [id, size] of Object.entries(data.sizes ?? {})) {
    if (!size || !Number.isFinite(size.span)) continue
    sizes[id] = { span: Math.min(24, Math.max(1, Math.round(size.span))),
      height: Number.isFinite(size.height) && size.height > 0 ? Math.max(MIN_BLOCK_HEIGHT, Math.min(1600, Math.round(size.height))) : 0 }
    if (Number.isFinite(size.start) && size.start! > 1) sizes[id].start = Math.min(24, Math.round(size.start!))
  }
  const rects: Arrangement['rects'] = {}
  for (const [id, r] of Object.entries(data.rects ?? {})) {
    if (r && [r.x, r.y, r.w, r.h].every(Number.isFinite)) rects[id] = fitFree(r)
  }
  return { order: list(data.order), pins: list(data.pins), folded: list(data.folded), accordions: list(data.accordions), sizes,
    rects, front: list(data.front), ...(list(data.hidden).length ? { hidden: list(data.hidden) } : {}) }
}

export function layoutOrder(state: Arrangement, ids: string[]): string[] {
  const visible = new Set(ids)
  const order = [...new Set([...state.order, ...ids])].filter(id => visible.has(id))
  return [...order.filter(id => state.pins.includes(id)), ...order.filter(id => !state.pins.includes(id))]
}

export function moveBlock(state: Arrangement, ids: string[], id: string, target: string): Arrangement {
  const order = layoutOrder(state, ids)
  const from = order.indexOf(id)
  const to = order.indexOf(target)
  if (from < 0 || to < 0 || from === to || state.pins.includes(id) !== state.pins.includes(target)) return state
  order.splice(from, 1)
  order.splice(to, 0, id)
  return { ...state, order: [...order, ...state.order.filter(k => !order.includes(k))] }
}
