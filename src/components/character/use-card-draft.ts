import { useMemo } from 'react'
import { useRecordDraft, type DraftKind, type SideDraft } from '@/components/character/use-record-draft'
import { changedPanels } from '@/lib/card-draft'
import { cardOperations } from '@/lib/card-operations'
import { movesAway } from '@/lib/leave-guard'
import { useApp } from '@/lib/store'
import type { Character } from '@/lib/types'

export type { SideDraft }

const CARD: DraftKind<Character> = {
  stored: (id) => useApp.getState().characters.find((x) => x.id === id),
  refresh: (id) => useApp.getState().refreshCharacter(id),
  write: (id, patch) => new Promise((resolve) => { useApp.getState().updateCharacter(id, patch, resolve) }),
  panels: changedPanels,
  window: 'card',
  moves: movesAway,
}

/** The card editor's working copy (GitHub #103), with the operations Molfar's `cards` plugin runs on it (#623). */
export function useCardDraft(character: Character, opts: { frozen: boolean; sides?: readonly SideDraft[] }) {
  const draft = useRecordDraft(character, CARD, opts)
  const { access } = draft
  const operations = useMemo(() => cardOperations(access), [access])
  return { ...draft, operations }
}
