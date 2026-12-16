import { createContext, useContext, type ReactNode } from 'react'
import { LayoutGrid, LayoutToolbar, useLayoutMode, type LayoutMode, type LayoutItem } from '@/components/ui/layout-grid'
import type { DashTabId } from './dash-tabs'

export type DashLayoutItem = LayoutItem
const SceneMode = createContext<LayoutMode | null>(null)

export function SceneLayout({ tab, children }: { tab: DashTabId; children: ReactNode }) {
  const mode = useLayoutMode('scene.' + tab)
  return <SceneMode.Provider value={mode}>
    {tab !== 'history' && <LayoutToolbar mode={mode} className="min-h-10 border-b border-border px-2" />}
    {children}
  </SceneMode.Provider>
}

export function DashCustomGrid({ tab, items, defaultSpan = 2, className }: {
  tab: DashTabId; items: DashLayoutItem[]; editing?: boolean; resetToken?: number; defaultSpan?: number; className?: string
}) {
  const mode = useContext(SceneMode)
  const fallback = useLayoutMode('scene.' + tab)
  return <div data-testid={'dash-layout-' + tab} className="p-2">
    <LayoutGrid mode={mode ?? fallback} className={className} items={items.map(item => ({ span: defaultSpan, ...item }))} />
  </div>
}
