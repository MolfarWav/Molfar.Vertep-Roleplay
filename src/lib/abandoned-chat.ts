import type { EngineChatMeta } from './engine'

/** A chat made elsewhere a moment ago (the phone, another tab) is not abandoned yet. */
export const ABANDONED_AFTER_MS = 24 * 60 * 60 * 1000

/**
 * Whether the boot sweep may delete this chat: made by opening a card, holding its greeting at most, and untouched for a
 * day. Anything the user made on purpose stays: a branch, a group chat, a chat that was pinned, filed, tagged, archived
 * or given a note. A meta without a count (an unread or torn transcript) means "don't know", never "empty".
 */
export function isAbandonedChat(meta: EngineChatMeta | undefined, now: number): boolean {
  if (!meta || typeof meta.messageCount !== 'number') return false
  if (meta.messageCount > 1 || meta.hasUser === true || meta.tainted === true) return false
  if (meta.parentChatId || meta.groupId) return false
  if (meta.pinned || meta.archived || meta.folderId || meta.chatTags?.length || meta.lorebookIds?.length) return false
  if (meta.authorNoteObject?.text?.trim() || meta.authorNote?.trim()) return false
  return now - (meta.updatedAt ?? meta.createdAt ?? now) > ABANDONED_AFTER_MS
}
