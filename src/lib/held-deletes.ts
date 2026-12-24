/**
 * Deleted messages wait here before they leave the disk (Undo). The engine has no way back: a deletion also rolls the
 * World DM back, so "putting a message back" later would not put its world back. Instead the messages leave the screen at
 * once and the engine hears about it when the notice closes, when the page goes away, or before anything else is written
 * to that chat (`flushHeld`, called by `j()` in engine.ts), so no reply is ever built on a message the user deleted.
 */
interface Held {
  chatId: string
  ids: Set<string>
  write: () => Promise<void>
  /** the deletion is on its way: Undo is over */
  onWrite?: () => void
}

/** How long the notice with Undo stays. */
export const UNDO_MS = 10_000
/** The notice pauses under a pointer or in a hidden tab; a deletion does not wait longer than this. */
const MAX_HOLD_MS = 120_000

const waiting = new Map<string, Held[]>()
const writing = new Map<string, Promise<void>>()
/** chat id → messages the screen must not show; they stay here until the engine has dropped them */
const hidden = new Map<string, Set<string>>()

export function isHeld(chatId: string, messageId: string): boolean {
  return hidden.get(chatId)?.has(messageId) === true
}

/** The messages of an engine answer without the ones being deleted. */
export function withoutHeld<T extends { id: string }>(chatId: string, msgs: T[]): T[] {
  const ids = hidden.get(chatId)
  return ids?.size ? msgs.filter((m) => !ids.has(m.id)) : msgs
}

function unhide(h: Held) {
  const ids = hidden.get(h.chatId)
  if (!ids) return
  for (const id of h.ids) ids.delete(id)
  if (!ids.size) hidden.delete(h.chatId)
}

function take(h: Held): boolean {
  const list = waiting.get(h.chatId)
  if (!list?.includes(h)) return false
  const left = list.filter((x) => x !== h)
  if (left.length) waiting.set(h.chatId, left)
  else waiting.delete(h.chatId)
  return true
}

/** One chat's deletions are written one after another, in the order they were made. `write` never throws. */
function start(h: Held): Promise<void> {
  try { h.onWrite?.() } catch { /* a notice that cannot close must not stop the write */ }
  const run = (writing.get(h.chatId) ?? Promise.resolve()).then(h.write).catch(() => undefined).then(() => unhide(h))
  writing.set(h.chatId, run)
  void run.then(() => { if (writing.get(h.chatId) === run) writing.delete(h.chatId) })
  return run
}

export function holdDelete(chatId: string, ids: string[], write: () => Promise<void>, onWrite?: () => void): { commit: () => void; undo: () => boolean } {
  const h: Held = { chatId, ids: new Set(ids), write, onWrite }
  waiting.set(chatId, [...(waiting.get(chatId) ?? []), h])
  hidden.set(chatId, new Set([...(hidden.get(chatId) ?? []), ...ids]))
  const timer = setTimeout(() => commit(), MAX_HOLD_MS)
  const commit = () => { clearTimeout(timer); if (take(h)) void start(h) }
  const undo = () => {
    clearTimeout(timer)
    if (!take(h)) return false
    unhide(h)
    return true
  }
  return { commit, undo }
}

/** Writes what waits for this chat and resolves when the engine has it. */
export async function flushHeld(chatId: string): Promise<void> {
  for (const h of waiting.get(chatId) ?? []) if (take(h)) void start(h)
  await writing.get(chatId)
}

/** The page is going away: everything that waits is written now. */
export function flushAllHeld(): void {
  for (const id of [...waiting.keys()]) void flushHeld(id)
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('pagehide', flushAllHeld)

/** The chat a request writes to, or null when it does not need the deletions first. */
export function chatWritten(path: string, method: string | undefined, body: unknown): string | null {
  if (!method || method === 'GET') return null
  const m = /^\/chats\/([^/?]+)/.exec(path)
  if (m) return decodeURIComponent(m[1]!)
  if (!/^\/(dashboard\/update|world\/run)\b/.test(path) || typeof body !== 'string') return null
  try {
    const id = (JSON.parse(body) as { chatId?: unknown }).chatId
    return typeof id === 'string' ? id : null
  } catch { return null }
}

/** `prev` with the undone messages back in their places; what changed or arrived since stays as it is now. */
export function putBack<T extends { id: string }>(prev: T[], now: T[], ids: ReadonlySet<string>): T[] {
  const cur = new Map(now.map((m) => [m.id, m]))
  const before = new Set(prev.map((m) => m.id))
  // a page of older messages loaded meanwhile stands before the first message both lists know
  const at = now.findIndex((m) => before.has(m.id))
  const older = at > 0 ? now.slice(0, at) : []
  const olderIds = new Set(older.map((m) => m.id))
  return [
    ...older,
    ...prev.flatMap((m) => (cur.has(m.id) ? [cur.get(m.id)!] : ids.has(m.id) ? [m] : [])),
    ...now.filter((m) => !before.has(m.id) && !olderIds.has(m.id)),
  ]
}
