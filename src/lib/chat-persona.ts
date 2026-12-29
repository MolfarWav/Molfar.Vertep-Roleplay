// The persona named on a chat's row in Chats (Molfar.Vertep#432). No React, so a test can call it.
import type { Chat, Persona } from './types'

/** The chat's own persona, else the default one, as the chat's details already resolve it. '' when there is only one
 *  persona (the label would tell nothing) or the chat's persona no longer exists. */
export function rowPersonaName(chat: Pick<Chat, 'personaId'>, personas: readonly Pick<Persona, 'id' | 'name' | 'isDefault'>[]): string {
  if (personas.length < 2) return ''
  const p = chat.personaId ? personas.find((x) => x.id === chat.personaId) : personas.find((x) => x.isDefault)
  return p?.name ?? ''
}
