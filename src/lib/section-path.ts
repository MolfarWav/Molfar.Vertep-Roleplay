import type { ViewKey } from './store'

export interface SectionPath {
  drawer: ViewKey | null
  drawerParents: ViewKey[]
}

/** A section owns one editor. A cross-link to an ancestor returns to that instance. */
export function openSection(state: SectionPath, drawer: ViewKey): SectionPath {
  const path = state.drawer ? [...state.drawerParents, state.drawer] : []
  const existing = path.indexOf(drawer)
  return { drawer, drawerParents: existing < 0 ? path : path.slice(0, existing) }
}

export function closeSection(state: SectionPath): SectionPath {
  return { drawer: state.drawerParents.at(-1) ?? null, drawerParents: state.drawerParents.slice(0, -1) }
}
