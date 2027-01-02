// Keeping an accepted change and taking it back (#630). Each place has its own storage and no other is touched:
// a chat's look in that chat's file, a layout in this browser, a theme in the library plus the choice of it.
// Everything is laid over what is there at that moment, so a change made by hand while the window was open stays.
import { layoutChanged, remember } from '@/lib/layout-history'
import { arrangement, layoutOrder } from '@/lib/layout-state'
import { loadLayout, saveLayout } from '@/lib/layout-store'
import { defaultSettings } from '@/lib/seed'
import { useApp } from '@/lib/store'
import { uid } from '@/lib/tokens'
import { applyDiff, chatToFlat, diffOf, flatToChat, flatToLayout, layoutToFlat, newThemeOf, undoDiff, type DiffRow, type Flat, type ThemeDraft } from './apply'
import type { LookScope } from './ops'

/** What was kept: enough to take back exactly that. */
export type Applied =
  | { scope: 'chat'; chatId: string; done: DiffRow[]; skipped: number }
  | { scope: 'layout'; view: string; ids: string[]; done: DiffRow[]; skipped: number }
  | { scope: 'newTheme'; themeId: string; name: string; done: DiffRow[]; skipped: number }

const chatOf = (id: string) => useApp.getState().chats.find((c) => c.id === id)

export async function keepChat(chatId: string, diff: DiffRow[]): Promise<Applied | null> {
  const chat = chatOf(chatId)
  if (!chat) return null
  const { next, done, skipped } = applyDiff(chatToFlat(chat.look), diff)
  if (done.length && !(await useApp.getState().setChatLook(chatId, flatToChat(next)))) return null
  return { scope: 'chat', chatId, done, skipped: skipped.length }
}

export function keepLayout(view: string, ids: string[], diff: DiffRow[]): Applied | null {
  const now = loadLayout(view)
  const { next, done, skipped } = applyDiff(layoutToFlat(now, ids), diff)
  if (done.length) {
    remember(view)
    if (!saveLayout(view, flatToLayout(now, next, ids))) return null
    layoutChanged()
  }
  return { scope: 'layout', view, ids, done, skipped: skipped.length }
}

const themeChoice = (): Flat => {
  const { activeThemeId, quoteColor, italicsColor } = useApp.getState().settings
  return { activeThemeId, quoteColor, italicsColor }
}
const choose = (flat: Flat) => useApp.getState().updateSettings({ activeThemeId: String(flat.activeThemeId), quoteColor: String(flat.quoteColor ?? ''), italicsColor: String(flat.italicsColor ?? '') })

/** A new theme beside the others, then the switch to it. Not saved = the theme in use stays in use. */
export async function keepTheme(draft: ThemeDraft, name: string, before: Flat): Promise<Applied | null> {
  const theme = newThemeOf(draft, name, useApp.getState().themes, uid('theme'))
  if (!(await useApp.getState().saveTheme(theme))) return null
  const diff = diffOf(before, { activeThemeId: theme.id, quoteColor: draft.own.quoteColor, italicsColor: draft.own.italicsColor })
  const { next, done, skipped } = applyDiff(themeChoice(), diff)
  choose(next)
  return { scope: 'newTheme', themeId: theme.id, name: theme.name, done, skipped: skipped.length }
}
export const themeSnapshot = themeChoice

/** Takes back what was kept and nothing else. false = it could not be saved. */
export async function takeBack(a: Applied): Promise<boolean> {
  if (a.scope === 'chat') {
    const chat = chatOf(a.chatId)
    return !!chat && useApp.getState().setChatLook(a.chatId, flatToChat(undoDiff(chatToFlat(chat.look), a.done).next))
  }
  if (a.scope === 'layout') {
    const now = loadLayout(a.view)
    remember(a.view)
    const ok = saveLayout(a.view, flatToLayout(now, undoDiff(layoutToFlat(now, a.ids), a.done).next, a.ids))
    layoutChanged()
    return ok
  }
  choose(undoDiff(themeChoice(), a.done).next)
  // a theme picked again since is in use: it stays
  return !a.themeId || useApp.getState().settings.activeThemeId === a.themeId || useApp.getState().dropTheme(a.themeId)
}

// ---------- back to how the app comes ----------

/** What "Reset" would take away in this place; [] = nothing. */
export function resetRows(scope: LookScope, chatId: string, view: string, ids: string[]): DiffRow[] {
  if (scope === 'chat') return diffOf(chatToFlat(chatOf(chatId)?.look), {})
  if (scope === 'layout') {
    const now = loadLayout(view)
    // the blocks nobody moved stand in the screen's own order, pinned ones first as before
    return diffOf(layoutToFlat(now, ids), { order: layoutOrder({ ...arrangement(null), pins: now.pins }, ids).join('|') })
  }
  const { activeThemeId, quoteColor, italicsColor } = defaultSettings()
  return diffOf(themeChoice(), { activeThemeId, quoteColor, italicsColor })
}

export async function keepReset(scope: LookScope, chatId: string, view: string, ids: string[]): Promise<Applied | null> {
  const rows = resetRows(scope, chatId, view, ids)
  if (scope === 'chat') return keepChat(chatId, rows)
  if (scope === 'layout') return keepLayout(view, ids, rows)
  choose(applyDiff(themeChoice(), rows).next)
  return { scope: 'newTheme', themeId: '', name: '', done: rows, skipped: 0 }
}

/** The blocks put away in a chat are shown again; its colours and sizes stay. */
export async function restoreHidden(chatId: string): Promise<Applied | null> {
  const flat = chatToFlat(chatOf(chatId)?.look)
  return keepChat(chatId, diffOf(flat, Object.fromEntries(Object.entries(flat).filter(([k]) => !k.startsWith('hidden.')))))
}
