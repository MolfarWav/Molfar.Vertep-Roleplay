// Who the player is in a chat that is about to start.

import type { ID, Persona } from './types'

/** A persona bound to THIS character wins over the default; an auto-locked persona wins even when another persona is also bound. */
export function personaForNewChat(personas: Persona[], charId: ID): Persona | undefined {
  const bound = personas.filter((p) => p.binding === 'character' && p.boundCharacterIds.includes(charId))
  return bound.find((p) => p.autoLock) ?? bound[0] ?? personas.find((p) => p.isDefault)
}

/** The shipped persona still under its placeholder name: the step asks for one. A persona the user named is never touched. */
export const needsPlayerName = (p: Persona | undefined): boolean => p?.id === 'you' && p.name.trim() === 'You'
