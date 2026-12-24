// The author's note's "How strongly to hold to it": three steps over the exact values the engine reads.
import type { Chat } from '@/lib/types'

export type AuthorNote = Chat['authorNote']
export type NoteHold = 'light' | 'normal' | 'strong'
export const NOTE_HOLDS: readonly NoteHold[] = ['light', 'normal', 'strong']

/** Normal is what a new chat has; strong sits next to the newest message, light further up. */
const DEPTH: Record<NoteHold, number> = { light: 10, normal: 4, strong: 1 }

/** The step the note's values are exactly, or null when the player set their own. */
export function holdOf(note: AuthorNote): NoteHold | null {
  if (note.position !== 'in-chat' || note.role !== 'system' || note.frequency !== 1) return null
  return NOTE_HOLDS.find((h) => DEPTH[h] === note.depth) ?? null
}

/** The note with a step's values; the text and the lorebook switch stay. */
export function withHold(note: AuthorNote, hold: NoteHold): AuthorNote {
  return { ...note, position: 'in-chat', depth: DEPTH[hold], role: 'system', frequency: 1 }
}
