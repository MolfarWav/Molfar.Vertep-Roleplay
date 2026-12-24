// What the Dashboard's sensor said about each character's mood, kept per reply so its sprite can use it.
// The Dashboard only holds the newest reply's reading; a reply that has moved up the log keeps the face it had
// for as long as the app is open. Nothing here is saved, and no model is called for it.
import { create } from 'zustand'
import type { DashView } from '@/lib/dashboard'
import type { MoodRead } from '@/lib/expressions'
import { sameName } from '@/lib/sprite-stage'
import type { Message } from '@/lib/types'

export type Moods = Record<string, MoodRead>
interface Kept { length: number; moods: Moods }

/** Readings kept at once: a session does not grow without end. */
const KEEP = 200

export const useSpriteMoods = create<{ byReply: Record<string, Kept> }>(() => ({ byReply: {} }))

/** The key of one swipe of one reply, as the Dashboard writes it (`DashView.key`). */
export const replyKey = (m: Pick<Message, 'id' | 'activeSwipe'>): string => `${m.id}#${m.activeSwipe}`

/** The moods a view holds, or null when it is not a reading of `message` as it stands now. */
export function moodsOf(view: Pick<DashView, 'key' | 'stale' | 'chars'> | null | undefined, message: Pick<Message, 'id' | 'activeSwipe' | 'role'> | undefined): Moods | null {
  if (!view || !message || view.stale || message.role !== 'assistant' || view.key !== replyKey(message)) return null
  const out: Moods = {}
  for (const [name, c] of Object.entries(view.chars)) if (c.mood) out[name] = { text: c.mood, changed: !!c.moodWas && c.moodWas !== c.mood }
  return Object.keys(out).length ? out : null
}

/** Keeps a reading for a reply; `length` is the reply's length, so an edited reply stops using it. */
export function keepMoods(key: string, length: number, moods: Moods): void {
  const had = useSpriteMoods.getState().byReply
  if (had[key]?.length === length && JSON.stringify(had[key].moods) === JSON.stringify(moods)) return
  const rest = Object.entries(had).filter(([k]) => k !== key).slice(-(KEEP - 1))
  useSpriteMoods.setState({ byReply: { ...Object.fromEntries(rest), [key]: { length, moods } } })
}

/** One character's mood in a reply, or null: not read, read for another text, or nobody by that name. */
export function moodFor(kept: Kept | undefined, length: number, name: string): MoodRead | null {
  if (!kept || kept.length !== length || !name) return null
  const hit = Object.keys(kept.moods).find((n) => sameName(n, name))
  return hit ? kept.moods[hit]! : null
}
