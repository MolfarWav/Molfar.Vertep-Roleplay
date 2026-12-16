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

const pathOf = (state: SectionPath) => (state.drawer ? [...state.drawerParents, state.drawer] : [])
const toPath = (path: ViewKey[]): SectionPath => ({ drawer: path.at(-1) ?? null, drawerParents: path.slice(0, -1) })

/** Desktop windows: the path is the stacking order. Opening a section brings its window to the front and
 *  leaves the others open. */
export function raiseSection(state: SectionPath, key: ViewKey): SectionPath {
  return toPath([...pathOf(state).filter((k) => k !== key), key])
}

/** Sends a window to the back (a minimised one), so the front one stays a visible window. */
export function lowerSection(state: SectionPath, key: ViewKey): SectionPath {
  const path = pathOf(state)
  return path.includes(key) ? toPath([key, ...path.filter((k) => k !== key)]) : toPath(path)
}

/** Closes one window wherever it stands in the order. */
export function removeSection(state: SectionPath, key: ViewKey): SectionPath {
  return toPath(pathOf(state).filter((k) => k !== key))
}

/** What stays open when the page behind changes: the pinned windows. */
export function keepSections(state: SectionPath, keep: readonly ViewKey[]): SectionPath {
  return toPath(pathOf(state).filter((k) => keep.includes(k)))
}

export function closeSection(state: SectionPath): SectionPath {
  return { drawer: state.drawerParents.at(-1) ?? null, drawerParents: state.drawerParents.slice(0, -1) }
}
