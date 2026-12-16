// The steps taken while a layout is being arranged, so they can be taken back. A "scope" is everything one
// "Customize layout" button changes: the storage keys of its blocks, switches, button rows and tab order.
import { useSyncExternalStore } from 'react'

type Snapshot = (string | null)[]
interface Session { keys: string[]; start: Snapshot; steps: Snapshot[] }

const sessions = new Map<string, Session>()
const listeners = new Set<() => void>()
let version = 0

function bump() {
  version++
  for (const listener of listeners) listener()
}
const read = (keys: string[]): Snapshot => keys.map((key) => {
  try { return localStorage.getItem(key) } catch { return null }
})
function write(keys: string[], values: Snapshot) {
  keys.forEach((key, i) => {
    try {
      const value = values[i]
      if (value == null) localStorage.removeItem(key)
      else localStorage.setItem(key, value)
    } catch { /* storage is optional */ }
  })
}
const same = (a: Snapshot, b: Snapshot) => a.length === b.length && a.every((value, i) => value === b[i])

export function beginSession(scope: string, keys: string[]) {
  sessions.set(scope, { keys, start: read(keys), steps: [] })
  bump()
}

export function endSession(scope: string) {
  if (sessions.delete(scope)) bump()
}

/** Call before a change the player makes: a click, or the first movement of a drag. */
export function remember(scope: string) {
  const session = sessions.get(scope)
  if (!session) return
  const now = read(session.keys)
  const last = session.steps.at(-1)
  if (last && same(last, now)) return
  session.steps.push(now)
  if (session.steps.length > 60) session.steps.shift()
  bump()
}

/** One step back. A step that changed nothing is skipped, so every press is seen. */
export function undoStep(scope: string) {
  const session = sessions.get(scope)
  if (!session) return
  const now = read(session.keys)
  let step = session.steps.pop()
  while (step && same(step, now)) step = session.steps.pop()
  if (step) write(session.keys, step)
  bump()
}

/** Back to how it stood when arranging began. It is a step itself, so it can be taken back. */
export function cancelSession(scope: string) {
  const session = sessions.get(scope)
  if (!session) return
  remember(scope)
  write(session.keys, session.start)
  bump()
}

/** Back to the factory layout: `values` gives what each key holds then (null removes it). */
export function restoreDefaults(scope: string, values: (key: string) => string | null) {
  const session = sessions.get(scope)
  if (!session) return
  remember(scope)
  write(session.keys, session.keys.map(values))
  bump()
}

export function sessionState(scope: string): { canUndo: boolean; changed: boolean } {
  const session = sessions.get(scope)
  if (!session) return { canUndo: false, changed: false }
  const now = read(session.keys)
  return { canUndo: session.steps.some((step) => !same(step, now)), changed: !same(session.start, now) }
}

/** Ticks on every step and restore: whoever keeps a layout in state reads it again then. */
export function useLayoutVersion() {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }, () => version, () => version)
}

/** Ticks a change that was stored directly, so the buttons that depend on it are drawn again. */
export const layoutChanged = bump
