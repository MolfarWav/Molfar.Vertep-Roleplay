// One cover on the Chats shelf: a character (or a group) with all its chats behind it. A press opens the popup with
// those chats; the round button on the picture goes straight into the newest one.

import { Archive, ChatCircleText, PushPin, Users } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { ChatAvatar } from '@/components/chats/chat-avatar'
import { NeedsYouBadge } from '@/components/shell/needs-you-badge'
import { useRelativeTime, useT } from '@/hooks/use-t'
import { chatToResume, suggestArchive } from '@/lib/chat-list'
import type { Character, Chat } from '@/lib/types'
import { cn } from '@/lib/utils'

export function ChatCover({ owner, members, chats, waiting, onOpen, onContinue }: {
  owner: Character | undefined
  members: Character[]
  /** the chats behind this cover, in the shelf's order; never empty */
  chats: Chat[]
  /** Library proposals waiting in these chats */
  waiting: number
  /** both get the newest started chat, else the newest */
  onOpen: (chatId: string) => void
  onContinue: (chatId: string) => void
}) {
  const t = useT()
  const ago = useRelativeTime()
  const name = owner?.name ?? t('chats.panel.unknown')
  const newest = chatToResume(chats, () => !!owner?.isGroup)!
  const many = chats.length > 1
  const quiet = chats.some((c) => suggestArchive(c))
  return (
    <li className="relative pt-2.5" data-testid="chat-cover">
      {/* the edges of the chats behind the first one */}
      {many && (
        <>
          <span aria-hidden="true" className="absolute inset-x-3 top-0 h-4 rounded-t-lg border border-border bg-muted" />
          <span aria-hidden="true" className="absolute inset-x-1.5 top-[5px] h-4 rounded-t-lg border border-border bg-muted" />
        </>
      )}
      <div className="relative rounded-xl border border-border bg-card p-1.5 transition-colors hover:border-foreground/40 has-[[data-cover-open]:focus-visible]:ring-2 has-[[data-cover-open]:focus-visible]:ring-ring">
        <button
          type="button"
          data-cover-open=""
          onClick={() => onOpen(newest.id)}
          aria-haspopup="dialog"
          aria-label={t('chats.cover.open', { name, n: chats.length })}
          className="absolute inset-0 z-10 cursor-pointer rounded-xl outline-none"
        />
        <div className="relative">
          <ChatAvatar owner={owner} members={members} size="fill" />
          {(chats.some((c) => c.pinned) || waiting > 0) && (
            <span className="absolute left-1.5 top-1.5 flex items-center gap-1">
              {chats.some((c) => c.pinned) && (
                <span className="grid size-6 place-items-center rounded-full bg-background/85 text-when-pinned">
                  <PushPin className="size-3.5" weight="fill" aria-label={t('chats.when.pinned')} />
                </span>
              )}
              {waiting > 0 && (
                <span title={t('attn.chatWaiting', { n: waiting })}>
                  <NeedsYouBadge count={waiting} />
                  <span className="sr-only">{t('attn.chatWaiting', { n: waiting })}</span>
                </span>
              )}
            </span>
          )}
          <Button
            variant="onImage"
            size="icon"
            className="absolute bottom-1.5 right-1.5 z-20 size-10 rounded-full"
            aria-label={t('chats.cover.continue', { name })}
            title={t('chats.cover.continue', { name })}
            onClick={() => onContinue(newest.id)}
          >
            <ChatCircleText className="size-5" weight="fill" aria-hidden="true" />
          </Button>
        </div>
        <div className="px-1.5 pb-1 pt-2">
          <p className={cn('truncate text-sm font-semibold', owner?.isGroup && 'text-group')} title={name}>{name}</p>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            {owner?.isGroup && (
              <span className="flex shrink-0 items-center gap-0.5 text-group">
                <Users className="size-3.5" weight="fill" aria-label={t('chats.panel.groupChat')} />{members.length}
                <span aria-hidden="true" className="text-muted-foreground">·</span>
              </span>
            )}
            <span className="truncate tabular-nums">{t('chats.cover.count', { n: chats.length })} · {ago(newest.updatedAt)}</span>
            {quiet && (
              <span className="relative z-20 ml-auto shrink-0 text-when-pinned" title={t('chats.suggest.mark')} data-testid="archive-suggest">
                <Archive className="size-4" weight="fill" aria-label={t('chats.suggest.mark')} />
              </span>
            )}
          </p>
        </div>
      </div>
    </li>
  )
}
