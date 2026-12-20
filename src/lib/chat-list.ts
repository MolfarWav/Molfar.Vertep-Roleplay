import { messageTotal } from './chat-page'
// The Chats page list: sorting and the time groups (pinned, today, this week,
// earlier). Pure, so the page and the tests share one definition.

/** 'character': one section per character, the one played most recently first (the Chats page's "By character"). */
export type ChatSort = 'recent' | 'messages' | 'name' | 'character'
export type ChatKind = 'all' | 'single' | 'group'
export type TimeGroup = 'pinned' | 'today' | 'week' | 'earlier'

export interface ListChat { id: string; updatedAt: number; pinned?: boolean; title: string }

const DAY = 86_400_000

/** #263: an archived chat is a finished story: read only, out of the main list and Home. */
export const isArchived = (c: { archived?: boolean }): boolean => c.archived === true

/** A long chat that has been quiet a while: the list marks it and the panel suggests archiving it (#263). */
export const LONG_CHAT_MESSAGES = 100
export const QUIET_DAYS = 7
export function suggestArchive(c: { archived?: boolean; pinned?: boolean; updatedAt: number; messageCount?: number; messages?: unknown[] }, now: number = Date.now()): boolean {
  if (isArchived(c) || c.pinned) return false
  const n = c.messages ? messageTotal(c) : c.messageCount ?? 0
  return n >= LONG_CHAT_MESSAGES && now - c.updatedAt >= QUIET_DAYS * DAY
}

/** Today = the same local day as now; this week = the six days before it. */
export function timeGroupOf(ts: number, now: number = Date.now()): Exclude<TimeGroup, 'pinned'> {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const midnight = start.getTime()
  if (ts >= midnight) return 'today'
  if (ts >= midnight - 6 * DAY) return 'week'
  return 'earlier'
}

/** Sorted copy: by last activity, by size (then activity), or by name (then title). */
export function sortChats<T extends ListChat>(chats: T[], sort: ChatSort, sizeOf: (c: T) => number, nameOf: (c: T) => string): T[] {
  const out = [...chats]
  if (sort === 'messages') out.sort((a, b) => sizeOf(b) - sizeOf(a) || b.updatedAt - a.updatedAt)
  else if (sort === 'name') out.sort((a, b) => nameOf(a).localeCompare(nameOf(b)) || a.title.localeCompare(b.title))
  else out.sort((a, b) => b.updatedAt - a.updatedAt)
  return out
}

/** A section's key: a time group, one list, or `char:<characterId>` when grouping by character. */
export type SectionKey = TimeGroup | 'all' | `char:${string}`

/** Pinned chats first, then (sorting by recent) one group per period, (by character) one group per character
 *  in the order of their newest chat; other sorts keep one list after the pins. `ownerOf` names a chat's
 *  character (its card or group); only the character grouping reads it. */
export function groupChats<T extends ListChat>(chats: T[], sort: ChatSort, now: number = Date.now(), ownerOf?: (c: T) => string): { key: SectionKey; chats: T[] }[] {
  const pinned = chats.filter((c) => c.pinned)
  const rest = chats.filter((c) => !c.pinned)
  const out: { key: SectionKey; chats: T[] }[] = []
  if (pinned.length) out.push({ key: 'pinned', chats: pinned })
  if (sort === 'character' && ownerOf) {
    const byOwner = new Map<string, T[]>()
    for (const c of [...rest].sort((a, b) => b.updatedAt - a.updatedAt)) {
      const id = ownerOf(c)
      const list = byOwner.get(id)
      if (list) list.push(c)
      else byOwner.set(id, [c])
    }
    for (const [id, list] of byOwner) out.push({ key: `char:${id}`, chats: list })
    return out
  }
  if (sort !== 'recent') {
    if (rest.length) out.push({ key: 'all', chats: rest })
    return out
  }
  for (const key of ['today', 'week', 'earlier'] as const) {
    const part = rest.filter((c) => timeGroupOf(c.updatedAt, now) === key)
    if (part.length) out.push({ key, chats: part })
  }
  return out
}
