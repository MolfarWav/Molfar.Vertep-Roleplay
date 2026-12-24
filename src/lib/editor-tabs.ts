/** The character editor's seven tabs and the panels each one holds.
 *
 *  One row of tabs, the same on a desktop and on a phone. A tab with more than one panel shows them as a second, smaller
 *  row while it is open. The panels keep their old names (that is what links, the store and older builds pass), and
 *  `tabOfPanel` maps an old name to the tab that holds it, so anything that asked for an old tab still opens the panel
 *  it named. */

/** The seven tabs, in the order they are shown. */
export const EDITOR_TABS = ['core', 'profile', 'soul', 'memory', 'lorebook', 'look', 'advanced'] as const
export type EditorTab = (typeof EDITOR_TABS)[number]

/** The panels each tab holds, in order. */
export const TAB_PANELS: Record<EditorTab, readonly string[]> = {
  core: ['core', 'dialogue'],
  profile: ['profile', 'relations'],
  soul: ['soul'],
  memory: ['memory'],
  lorebook: ['lorebook'],
  look: ['sprites', 'gallery', 'colors', 'voice'],
  advanced: ['advanced', 'regex'],
}

/** Which tab holds a panel, or a tab name itself. `more` was the last tab of the six-tab row. Anything unknown opens Core. */
export function tabOfPanel(panel: string | null | undefined): EditorTab {
  if (!panel) return 'core'
  if (panel === 'more') return 'advanced'
  if ((EDITOR_TABS as readonly string[]).includes(panel)) return panel as EditorTab
  for (const tab of EDITOR_TABS) if (TAB_PANELS[tab].includes(panel)) return tab
  return 'core'
}

/** The panel an arrow / Home / End key should move to within a row, undefined for any
 *  other key. Tabs are a keyboard widget, so the editor's rows answer the same keys. */
export function panelStep(panels: readonly string[], panel: string, key: string): string | undefined {
  const i = panels.indexOf(panel)
  if (i < 0) return undefined
  if (key === 'ArrowRight' || key === 'ArrowDown') return panels[(i + 1) % panels.length]
  if (key === 'ArrowLeft' || key === 'ArrowUp') return panels[(i - 1 + panels.length) % panels.length]
  if (key === 'Home') return panels[0]
  if (key === 'End') return panels[panels.length - 1]
  return undefined
}
