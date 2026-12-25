import { useMemo, useState, type ReactElement } from 'react'
import { Archive, CaretRight, ChatsCircle } from '@phosphor-icons/react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { ChatPreviewText } from '@/components/chat/chat-preview-text'
import { chatHasCharacter } from '@/lib/chat-filters'
import { isArchived } from '@/lib/chat-list'
import { messageTotal } from '@/lib/chat-page'
import { useApp } from '@/lib/store'
import { useRelativeTime, useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'

/** The chats a card is in (its own and the group chats it is a member of), newest first, archived last. */
export function useCardChats(characterId: string) {
  const chats = useApp((s) => s.chats)
  const characters = useApp((s) => s.characters)
  return useMemo(() => chats
    .filter((c) => chatHasCharacter(c, characters, characterId))
    .sort((a, b) => Number(isArchived(a)) - Number(isArchived(b)) || b.updatedAt - a.updatedAt), [chats, characters, characterId])
}

/** "N chats" on a card opens this: the card's chats, each opens on a tap; "All in Chats" shows them there
 *  with the card chosen in the Character filter. `trigger` is the button that opens it. */
export function CardChatsPopover({ characterId, name, trigger }: { characterId: string; name: string; trigger: ReactElement }) {
  const t = useT()
  const ago = useRelativeTime()
  const [open, setOpen] = useState(false)
  const list = useCardChats(characterId)
  const characters = useApp((s) => s.characters)
  const byId = useMemo(() => new Map(characters.map((c) => [c.id, c])), [characters])
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger} />
      <PopoverContent align="end" className="w-80 gap-0 p-0" data-testid="card-chats">
        <p className="flex items-center gap-1.5 border-b border-border px-3 py-2 text-xs font-semibold text-muted-foreground">
          <ChatsCircle className="size-3.5" aria-hidden="true" />{t('editor.cardChatsTitle', { name })}
        </p>
        <ul className="max-h-80 overflow-y-auto py-1">
          {list.map((chat) => {
            const owner = byId.get(chat.characterId)
            const inGroup = owner?.id !== characterId && !!owner?.isGroup
            return (
              <li key={chat.id}>
                <button
                  type="button"
                  onClick={() => { setOpen(false); useApp.getState().openChat(chat.id) }}
                  className="flex min-h-10 w-full items-start gap-2 px-3 py-1.5 text-left hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1">
                    <span className={cn('flex items-center gap-1 truncate text-sm font-medium', isArchived(chat) && 'text-muted-foreground')}>
                      {isArchived(chat) && <Archive className="size-3.5 shrink-0" aria-label={t('chats.kind.archive')} />}
                      <span className="truncate">{chat.title.trim() || owner?.name || name}</span>
                      {inGroup && <span className="shrink-0 rounded-full border border-group/50 px-1.5 text-caption text-group">{owner?.name}</span>}
                    </span>
                    <span className="line-clamp-1 text-xs text-muted-foreground"><ChatPreviewText chat={chat} max={90} fallback={t('editor.cardChatsEmpty')} /></span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end text-caption text-muted-foreground">
                    <span>{ago(chat.updatedAt)}</span>
                    <span className="tabular-nums">{t('chats.msgs', { n: messageTotal(chat) })}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <div className="border-t border-border p-1.5">
          <Button variant="ghost" size="sm" className="w-full justify-between max-sm:h-10" onClick={() => { setOpen(false); useApp.getState().openChatsFor(characterId) }}>
            {t('editor.cardChatsAll')}<CaretRight className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
