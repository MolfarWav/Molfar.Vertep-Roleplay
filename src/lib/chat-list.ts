import { messageTotal } from './chat-page'
import type { Chat } from './types'
// The Chats page list: sorting and the time groups (pinned, today, this week,
// earlier). Pure, so the page and the tests share one definition.

export type ChatSort = 'recent' | 'messages' | 'name'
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

/** A section's key: a time group, or one list. */
export type SectionKey = TimeGroup | 'all'

/** Pinned chats first, then (sorting by recent only) one group per period; other sorts keep one list after the pins.
 *  The list one ticks chats in; the shelf itself uses stackChats. */
export function groupChats<T extends ListChat>(chats: T[], sort: ChatSort, now: number = Date.now()): { key: SectionKey; chats: T[] }[] {
  const pinned = chats.filter((c) => c.pinned)
  const rest = chats.filter((c) => !c.pinned)
  const out: { key: SectionKey; chats: T[] }[] = []
  if (pinned.length) out.push({ key: 'pinned', chats: pinned })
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

/** The shelf: one stack per character or group, in the order its first chat has in the (already sorted) list, so
 *  "recent" puts the character played last first. Stacks with a pinned chat lead, and a pinned chat leads its stack. */
export function stackChats<T extends ListChat>(sorted: T[], ownerOf: (c: T) => string): { ownerId: string; chats: T[] }[] {
  const byOwner = new Map<string, T[]>()
  for (const c of sorted) {
    const id = ownerOf(c)
    const list = byOwner.get(id)
    if (list) list.push(c)
    else byOwner.set(id, [c])
  }
  const pinsFirst = <X,>(list: X[], pinned: (x: X) => boolean): X[] => [...list.filter(pinned), ...list.filter((x) => !pinned(x))]
  const stacks = [...byOwner].map(([ownerId, chats]) => ({ ownerId, chats: pinsFirst(chats, (c) => !!c.pinned) }))
  return pinsFirst(stacks, (s) => !!s.chats[0]?.pinned)
}

type StartedFields = Partial<Pick<Chat, 'hasUser' | 'messages' | 'messageCount' | 'firstIndex' | 'total' | 'parentChatId' | 'branches' | 'folderId' | 'pinned' | 'archived' | 'chatTags' | 'authorNote'>>

/** A chat with no line from the player, only its greeting at most: listed apart, deleted only when the user says so.
 *  A group chat, a branch or a branched chat, and a chat the user filed, pinned, tagged, archived or noted never count. */
export function isNotStarted(c: StartedFields, isGroup = false): boolean {
  if (isGroup || c.hasUser || c.messages?.some((m) => m.role === 'user')) return false
  // replies played on without a line of the player's are still a story
  if (messageTotal(c) > 1) return false
  return !(c.parentChatId || c.branches?.length || c.folderId || c.pinned || c.archived || c.chatTags?.length || c.authorNote?.text.trim())
}

/** The chat a "Continue" button opens: the newest started one, else the newest of all. */
export function chatToResume<T extends StartedFields & { updatedAt: number }>(chats: readonly T[], isGroup: (c: T) => boolean = () => false): T | null {
  const newest = (list: readonly T[]) => list.reduce<T | null>((a, b) => (!a || b.updatedAt > a.updatedAt ? b : a), null)
  return newest(chats.filter((c) => !isNotStarted(c, isGroup(c)))) ?? newest(chats)
}
