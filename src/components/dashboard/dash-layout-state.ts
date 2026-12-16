import type { DashTabId } from './dash-tabs'

export const DASH_LAYOUT_KEY = 'rp.dashCardLayouts'
export const DASH_LAYOUT_VERSION = 1
export const DASH_LAYOUT_DEFAULT_SPAN = 2
export const DASH_LAYOUT_MIN_HEIGHT = 120
export const DASH_LAYOUT_MAX_HEIGHT = 560

export interface DashCardSize { span: number; height: number }
export interface DashTabLayout { order: string[]; sizes: Record<string, DashCardSize> }
export type DashLayouts = Partial<Record<DashTabId, DashTabLayout>>

const emptyLayout = (): DashTabLayout => ({ order: [], sizes: {} })
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n)))

export function normalizeDashLayout(value: unknown, ids: string[]): DashTabLayout {
  const raw = value && typeof value === 'object' ? value as Partial<DashTabLayout> : {}
  const valid = new Set(ids)
  const order = Array.isArray(raw.order) ? [...new Set(raw.order.filter((id): id is string => typeof id === 'string' && valid.has(id)))] : []
  for (const id of ids) if (!order.includes(id)) order.push(id)
  const sizes: Record<string, DashCardSize> = {}
  if (raw.sizes && typeof raw.sizes === 'object') {
    for (const id of ids) {
      const size = (raw.sizes as Record<string, unknown>)[id]
      if (!size || typeof size !== 'object') continue
      const { span, height } = size as Partial<DashCardSize>
      sizes[id] = { span: clamp(typeof span === 'number' ? span : DASH_LAYOUT_DEFAULT_SPAN, 1, 4), height: height ? clamp(height, DASH_LAYOUT_MIN_HEIGHT, DASH_LAYOUT_MAX_HEIGHT) : 0 }
    }
  }
  return { order, sizes }
}

export function readDashLayout(tab: DashTabId, ids: string[], storage?: Pick<Storage, 'getItem'> | null): DashTabLayout {
  try {
    const source = storage ?? (typeof localStorage === 'undefined' ? null : localStorage)
    if (!source) return normalizeDashLayout(emptyLayout(), ids)
    const parsed: unknown = JSON.parse(source.getItem(DASH_LAYOUT_KEY) ?? '{}')
    const record = parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : {}
    return normalizeDashLayout(record[tab], ids)
  } catch { return normalizeDashLayout(emptyLayout(), ids) }
}

export function writeDashLayout(tab: DashTabId, layout: DashTabLayout, storage?: Pick<Storage, 'setItem' | 'getItem'> | null): void {
  try {
    const target = storage ?? (typeof localStorage === 'undefined' ? null : localStorage)
    if (!target) return
    const parsed: unknown = JSON.parse(target.getItem(DASH_LAYOUT_KEY) ?? '{}')
    const record = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {}
    target.setItem(DASH_LAYOUT_KEY, JSON.stringify({ ...record, [tab]: layout, version: DASH_LAYOUT_VERSION }))
  } catch { /* Storage can be blocked; the current session remains usable. */ }
}

export function moveDashCard(layout: DashTabLayout, id: string, delta: number): DashTabLayout {
  const from = layout.order.indexOf(id)
  const to = clamp(from + delta, 0, layout.order.length - 1)
  if (from < 0 || to === from) return layout
  const order = [...layout.order]
  order.splice(from, 1)
  order.splice(to, 0, id)
  return { ...layout, order }
}

export function resizeDashCard(layout: DashTabLayout, id: string, patch: Partial<DashCardSize>): DashTabLayout {
  const old = layout.sizes[id] ?? { span: DASH_LAYOUT_DEFAULT_SPAN, height: 0 }
  return { ...layout, sizes: { ...layout.sizes, [id]: { span: clamp(patch.span ?? old.span, 1, 4), height: patch.height === undefined ? old.height : clamp(patch.height, DASH_LAYOUT_MIN_HEIGHT, DASH_LAYOUT_MAX_HEIGHT) } } }
}

export function resetDashLayout(ids: string[]): DashTabLayout { return normalizeDashLayout(emptyLayout(), ids) }
