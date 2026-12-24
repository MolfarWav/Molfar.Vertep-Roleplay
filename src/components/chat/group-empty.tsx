// What a group chat with no message yet shows: what to do, one button that lets a member open the scene, and who answers.
import { Play } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { settingsOf } from '@/components/chat/group-member-bar'
import { useT } from '@/hooks/use-t'
import { useApp } from '@/lib/store'
import type { Character, Chat } from '@/lib/types'

export function GroupEmptyState({ chat, group }: { chat: Chat; group: Character }) {
  const t = useT()
  const characters = useApp((s) => s.characters)
  const triggerMember = useApp((s) => s.triggerMember)
  const sendMessage = useApp((s) => s.sendMessage)
  const gs = settingsOf(chat, group)
  const narrator = gs.generationMode === 'narrator'
  const first = gs.order.filter((id) => !gs.muted.includes(id)).map((id) => characters.find((c) => c.id === id)).find(Boolean)
  const who = narrator
    ? t('group.empty.narrator')
    : !first
      ? t('group.empty.silent')
      : gs.activation === 'manual'
        ? t('group.empty.manual')
        : t(gs.activation === 'list' ? 'group.empty.list' : 'group.empty.natural', { name: first.name })
  // the narrator answers a bare send; otherwise the first member of the order opens
  const start = () => {
    if (narrator) void sendMessage(chat.id, '', { noEmptySend: true })
    else if (first) triggerMember(chat.id, first.id)
  }
  return (
    <div className="mx-auto my-8 flex max-w-md flex-col items-center gap-3 rounded-xl border border-border bg-card/90 p-5 text-center" data-testid="group-empty">
      <p className="font-heading text-title">{t('group.empty.title')}</p>
      {(narrator || first) && (
        <Button size="lg" onClick={start} data-testid="group-empty-start">
          <Play weight="fill" aria-hidden="true" /> {t('group.empty.start')}
        </Button>
      )}
      <p className="text-caption text-muted-foreground">{who}</p>
    </div>
  )
}
