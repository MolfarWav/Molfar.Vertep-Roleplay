// The sections of one editor tab as blocks the player can arrange. Without a layout mode (the same component used
// somewhere that has no "Customize layout") the sections render as they are, one after another.
import { createContext, Fragment, useContext, useRef, useState } from 'react'
import { LayoutGrid, type LayoutItem, type LayoutMode } from '@/components/ui/layout-grid'

export type TabBlock = LayoutItem | false | null | undefined

/** The editor's tab is a centred column: a side pulled past it makes the whole tab wider. */
export const TabWiden = createContext<((extra: number, final: boolean) => void) | undefined>(undefined)

/** The width the player gave a tab by pulling a side of one of its blocks; it is part of that tab's layout. */
export function useTabWidth(key: string) {
  const ref = useRef<HTMLFieldSetElement>(null)
  const from = useRef<number | null>(null)
  const [, tick] = useState(0)
  let width = 0
  try { width = Number(localStorage.getItem(key)) || 0 } catch { /* storage is optional */ }
  const widen = (extra: number, final: boolean) => {
    from.current ??= ref.current?.getBoundingClientRect().width ?? 0
    // a centred column grows on both sides, so the pulled one moves half of what the column gains
    const next = Math.min(1600, Math.round(from.current + extra * 2))
    try { localStorage.setItem(key, String(next)) } catch { /* this visit only */ }
    tick((n) => n + 1)
    if (final) from.current = null
  }
  return { ref, widen, style: width ? { maxWidth: width } : undefined }
}

export function TabBlocks({ mode, items }: { mode?: LayoutMode; items: TabBlock[] }) {
  const widen = useContext(TabWiden)
  const shown = items.filter((item): item is LayoutItem => !!item)
  if (!mode) return <>{shown.map((item) => <Fragment key={item.id}>{item.content}</Fragment>)}</>
  // twelve steps of width, so two sections can stand side by side; each starts at the full width
  return <LayoutGrid mode={mode} columns={12} onWiden={widen} widenRight items={shown.map((item) => ({ span: 12, minSpan: 4, ...item }))} />
}
