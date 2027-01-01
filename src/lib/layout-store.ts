// Where a layout's arrangement is kept: this browser's storage, one key per "Customize layout" scope.
import { arrangement, type Arrangement } from './layout-state'

export const layoutKey = (id: string) => 'vertep.layout.v2.' + id

export function loadLayout(id: string): Arrangement {
  try {
    const json = localStorage.getItem(layoutKey(id))
    if (json) return arrangement(JSON.parse(json))
    if (id.startsWith('scene.')) return arrangement(JSON.parse(localStorage.getItem('rp.dashCardLayouts') || '{}')[id.slice(6)])
  } catch { /* Storage is optional. */ }
  return arrangement(null)
}

/** false = the browser would not keep it. */
export function saveLayout(id: string, state: Arrangement): boolean {
  try { localStorage.setItem(layoutKey(id), JSON.stringify(state)); return true } catch { return false }
}
