import { useMemo } from 'react'
import { UserCircle, UserFocus } from '@phosphor-icons/react'
import { useApp } from '@/lib/store'
import { useT } from '@/hooks/use-t'
import { ALL, characterOptions, chatHasCharacter, type ChatFilter } from '@/lib/chat-filters'
import { PickerChip } from '@/components/ui/picker-chip'
import { DEFAULT_AVATAR } from '@/lib/utils'

/** Character and Persona chips for a chat list, each a searchable popup. Personas list every defined
 *  persona (there are only a few); characters list only what the chats actually use, with how many
 *  chats each has. "All" is the default. Renders bare chips: the caller puts them in its filter row. */
export function ChatFilters({ value, onChange }: {
  value: ChatFilter
  onChange: (next: ChatFilter) => void
}) {
  const t = useT()
  const chats = useApp((s) => s.chats)
  const personas = useApp((s) => s.personas)
  const characters = useApp((s) => s.characters)
  const characterOpts = useMemo(() => characterOptions(chats, characters).map((c) => ({
    value: c.id,
    label: c.name,
    avatar: c.avatar || DEFAULT_AVATAR,
    count: chats.filter((chat) => chatHasCharacter(chat, characters, c.id)).length,
  })), [chats, characters])
  const personaOpts = useMemo(() => personas.map((p) => ({
    value: p.id,
    label: p.name,
    avatar: p.avatar || DEFAULT_AVATAR,
    count: chats.filter((c) => c.personaId === p.id).length,
  })), [personas, chats])
  return (
    <>
      {characterOpts.length > 1 && (
        <PickerChip
          testId="chats-character-filter"
          label={t('home.character')}
          icon={<UserFocus className="size-3.5 shrink-0" aria-hidden="true" />}
          allLabel={t('home.all')}
          value={value.characterId === ALL ? null : value.characterId}
          options={characterOpts}
          onChange={(v) => onChange({ ...value, characterId: v ?? ALL })}
        />
      )}
      {/* every persona: when all visible chats share one, a used-only list would hide the filter */}
      {personaOpts.length > 1 && (
        <PickerChip
          testId="chats-persona-filter"
          label={t('home.persona')}
          icon={<UserCircle className="size-3.5 shrink-0" aria-hidden="true" />}
          allLabel={t('home.all')}
          value={value.personaId === ALL ? null : value.personaId}
          options={personaOpts}
          onChange={(v) => onChange({ ...value, personaId: v ?? ALL })}
        />
      )}
    </>
  )
}
