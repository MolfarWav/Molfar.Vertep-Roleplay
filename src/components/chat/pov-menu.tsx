// "Continue from someone's view": the + menu's way to follow one character once the persona and the others
// have split up. It sends a stage direction alone ([[...]], Molfar.Vertep#368: an out-of-character instruction
// for that reply, no words of the player's own), so nothing is said in the story and no scene is held back.

import { useDashMaybe } from '@/components/dashboard/dash-context'
import type { ColorAction } from '@/components/ui/color-menu'
import { useT } from '@/hooks/use-t'
import { useApp } from '@/lib/store'
import { povCast, povDirection } from '@/lib/pov'
import type { Character } from '@/lib/types'

/** The names of the chat's card, or of every member of its group. */
function cardNamesOf(characters: Character[], characterId: string | null): string[] {
  const card = characters.find((c) => c.id === characterId)
  if (!card) return []
  if (!card.isGroup) return [card.name]
  return (card.members ?? []).map((id) => characters.find((c) => c.id === id)?.name ?? '').filter(Boolean)
}

/** Who the next reply can follow, as the choices of the + menu's row. */
export function usePovChoices(chatId: string, onSomeoneElse: () => void): NonNullable<ColorAction['choices']> {
  const t = useT()
  const dash = useDashMaybe()
  const sendMessage = useApp((s) => s.sendMessage)
  const characters = useApp((s) => s.characters)
  const characterId = useApp((s) => s.chats.find((c) => c.id === chatId)?.characterId ?? null)
  const usable = !!dash && (dash.status === 'ready' || dash.status === 'empty')
  const view = usable ? dash?.view ?? null : null
  const cast = povCast(view, cardNamesOf(characters, characterId))
  return [
    ...cast.map((p) => ({
      key: p.name,
      label: p.name,
      note: p.inScene ? t('composer.pov.here') : undefined,
      onSelect: () => void sendMessage(chatId, povDirection(p.name)),
    })),
    { key: ':other', label: t('composer.pov.other'), onSelect: onSomeoneElse },
  ]
}
