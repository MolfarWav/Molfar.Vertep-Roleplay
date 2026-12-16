export interface Arrangement {
  order: string[]
  pins: string[]
  folded: string[]
  accordions: string[]
  sizes: Record<string, { span: number; height: number }>
}

export function arrangement(raw: unknown): Arrangement {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Partial<Arrangement>
  const list = (v: unknown) => Array.isArray(v) ? [...new Set(v.filter((id): id is string => typeof id === 'string'))] : []
  const sizes: Arrangement['sizes'] = {}
  for (const [id, size] of Object.entries(data.sizes ?? {})) {
    if (!size || !Number.isFinite(size.span)) continue
    sizes[id] = { span: Math.min(4, Math.max(1, Math.round(size.span))),
      height: Number.isFinite(size.height) && size.height > 0 ? Math.max(100, Math.min(1600, Math.round(size.height))) : 0 }
  }
  return { order: list(data.order), pins: list(data.pins), folded: list(data.folded), accordions: list(data.accordions), sizes }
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
