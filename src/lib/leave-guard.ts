// "Leaving with unsaved changes asks" (GitHub #103). The card editor registers a guard while it
// holds changes; the store's `set` asks the guard before a change that takes the user away from
// the editor (another section, another card, a chat, the drawer closing). The guard shows its
// dialog and lets the change go ahead only when the user has saved or discarded. Pure module.

export interface LeaveGuard {
  /** The editor holds changes that are not saved. */
  dirty: () => boolean
  /** Whether a state change takes the user away from this editor; without it, `movesAway` (the card editor) answers. */
  moves?: (current: Record<string, unknown>, next: Record<string, unknown> | null | undefined) => boolean
  /** Ask the user; call `go` when the change may proceed (after Save or Discard), never when they stay. */
  ask: (go: () => void) => void
}

// a card and a persona can be open in two windows at once, so there can be two
let guards: LeaveGuard[] = []

/** Registers a guard; the returned function removes it. */
export function setLeaveGuard(g: LeaveGuard): () => void {
  guards = [...guards, g]
  return () => { guards = guards.filter((x) => x !== g) }
}

// Which editors hold unsaved changes, for the dot in their window's title.
export type UnsavedWindow = 'card' | 'persona' | 'book'
const unsaved: Record<UnsavedWindow, boolean> = { card: false, persona: false, book: false }
const watchers = new Set<() => void>()
export function noteUnsaved(where: UnsavedWindow, value: boolean): void {
  if (unsaved[where] === value) return
  unsaved[where] = value
  for (const w of watchers) w()
}
export const cardUnsaved = () => unsaved.card
export const personaUnsaved = () => unsaved.persona
export const bookUnsaved = () => unsaved.book

// How many save bars stand on the screen (with changes, or offering to bring the discarded ones back). Things that pop up in
// the lower right corner keep away from them.
let bars = 0
export function noteSaveBar(): () => void {
  bars++
  for (const w of watchers) w()
  return () => { bars--; for (const w of watchers) w() }
}
export const saveBarShown = () => bars > 0
export const hasUnsaved = () => unsaved.card || unsaved.persona || unsaved.book
export function watchUnsaved(fn: () => void): () => void {
  watchers.add(fn)
  return () => { watchers.delete(fn) }
}

/** The parts of the app state that say where the user is. */
const PLACE_KEYS = ['view', 'drawer', 'activeCharacterId', 'activeChatId'] as const

/** Whether `next` (a state change) moves the user to another place than `current`. */
export function movesAway(current: Record<string, unknown>, next: Record<string, unknown> | null | undefined): boolean {
  if (!next) return false
  // An open section stays mounted however its window is stacked, so the editor in it keeps its changes.
  const cardSection = (place: Record<string, unknown>) =>
    [...(Array.isArray(place.drawerParents) ? place.drawerParents : []), place.drawer]
      .find((key) => key === 'characters' || key === 'groups')
  if ('drawerParents' in next) {
    const before = cardSection(current)
    const after = cardSection({ ...current, ...next })
    // closing the window under the front one leaves `drawer` alone, so say it here
    if (before && !after) return true
    if (before && before === after
      && !('view' in next && next.view !== current.view)
      && !('activeCharacterId' in next && next.activeCharacterId !== current.activeCharacterId)
      && !('activeChatId' in next && next.activeChatId !== current.activeChatId)) return false
  }
  return PLACE_KEYS.some((k) => k in next && next[k] !== current[k])
}

/** A section with its own list and page: it is left when the section closes, or when the app opens another record in it. */
const movesFrom = (section: string, focus: string) => (current: Record<string, unknown>, next: Record<string, unknown> | null | undefined): boolean => {
  if (!next) return false
  if (next[focus]) return true
  const open = (s: Record<string, unknown>) =>
    s.view === section || s.drawer === section || (Array.isArray(s.drawerParents) && s.drawerParents.includes(section))
  return open(current) && !open({ ...current, ...next })
}
export const movesFromPersona = movesFrom('personas', 'focusPersonaId')
export const movesFromBooks = movesFrom('lorebooks', 'focusLorebookId')

/**
 * Wraps a store `set`: a change that moves the user away from a dirty editor waits for the
 * guard's answer (two dirty editors ask one after the other). Everything else (and every change while nothing is dirty) goes straight through.
 */
export function guardLeaving<S extends Record<string, unknown>>(
  raw: (partial: unknown, replace?: unknown) => void,
  get: () => S,
): (partial: unknown, replace?: unknown) => void {
  return (partial, replace) => {
    const dirty = guards.filter((g) => g.dirty())
    if (dirty.length) {
      const current = get()
      const next = typeof partial === 'function' ? (partial as (s: S) => Record<string, unknown>)(current) : (partial as Record<string, unknown>)
      const held = dirty.filter((g) => (g.moves ?? movesAway)(current, next))
      if (held.length) {
        const from = (i: number): void => { const g = held[i]; if (g) g.ask(() => from(i + 1)); else raw(partial, replace) }
        from(0)
        return
      }
    }
    raw(partial, replace)
  }
}
