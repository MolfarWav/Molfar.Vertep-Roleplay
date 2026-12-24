// Who Home offers before the first chat. Pure.

import type { Character } from './types'

/** The character that ships with the app (data/characters/dzvinka). */
export const READY_CHARACTER = 'dzvinka'

/** The newest card the player brought or made, else the ready one. Groups are not offered: they need setting up first. */
export function firstCharacter<T extends Pick<Character, 'id' | 'createdAt' | 'isGroup'>>(characters: readonly T[]): T | null {
  const solo = characters.filter((c) => !c.isGroup)
  const own = solo.filter((c) => c.id !== READY_CHARACTER)
  if (own.length === 0) return solo[0] ?? null
  return own.reduce((a, b) => ((b.createdAt ?? 0) > (a.createdAt ?? 0) ? b : a))
}
