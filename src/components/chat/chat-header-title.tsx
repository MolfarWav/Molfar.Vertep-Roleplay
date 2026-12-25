// The chat's name in the header (renames it), the switch between a card's chats (only when there is more than one),
// and the Rename / Delete windows and Export that the header menus share with the Chats screen's functions.

import { useEffect, useState, type ReactElement } from 'react'
import { CaretDown, Check } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useT } from '@/hooks/use-t'
import { useApp } from '@/lib/store'
import { exportChatJSONL, exportChatTxt } from '@/lib/export'
import { cn } from '@/lib/utils'
import type { Chat } from '@/lib/types'

/** An export counts every message, so the older pages of a long chat are loaded first. */
export async function exportWholeChat(chatId: string, kind: 'JSONL' | 'TXT', done: string): Promise<void> {
  await useApp.getState().ensureChatMessages(chatId, { whole: true })
  const { chats, characters } = useApp.getState()
  const chat = chats.find((c) => c.id === chatId)
  if (!chat) return
  if (kind === 'JSONL') exportChatJSONL(chat, characters)
  else exportChatTxt(chat, characters)
  toast.success(done)
}

function ChatMenu({ chats, currentId, onOpen, onRename, trigger }: {
  chats: Chat[]
  currentId: string
  onOpen: (id: string) => void
  /** on a phone the rename sits in the same list: the trigger is the whole title */
  onRename?: () => void
  trigger: ReactElement
}) {
  const t = useT()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent align="start" className="max-h-[min(60dvh,24rem)] w-64 max-w-[calc(100vw-1rem)] overflow-y-auto">
        <DropdownMenuGroup>
          {onRename && <DropdownMenuItem className="max-md:min-h-10" onClick={onRename}>{t('chats.renameTitle')}</DropdownMenuItem>}
          {chats.map((c, i) => (
            <DropdownMenuItem key={c.id} className="max-md:min-h-10" aria-current={c.id === currentId || undefined} onClick={() => { if (c.id !== currentId) onOpen(c.id) }}>
              <Check className={cn('size-4', c.id !== currentId && 'invisible')} aria-hidden="true" />
              <span className="shrink-0 tabular-nums text-muted-foreground">{i + 1}</span>
              <span className="min-w-0 truncate">{c.title}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface TitleProps {
  chats: Chat[]
  chat: Chat
  onOpen: (id: string) => void
  onRename: () => void
}

/** Desktop: the title renames, the chip beside it lists the card's chats. */
export function ChatTitleLine({ chats, chat, onOpen, onRename }: TitleProps) {
  const t = useT()
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-caption text-muted-foreground">
      <button type="button" data-testid="chat-title-rename" title={t('chats.renameTitle')} aria-label={`${t('chats.renameTitle')}: ${chat.title}`}
        onClick={onRename} className="min-w-0 truncate rounded py-1 text-left hover:text-foreground hover:underline">
        {chat.title}
      </button>
      {chats.length > 1 && (
        <ChatMenu chats={chats} currentId={chat.id} onOpen={onOpen} trigger={
          <button type="button" data-testid="chat-switch-count" title={t('chat.header.otherChats')}
            className="flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-border px-2.5 hover:bg-accent hover:text-foreground">
            {t('chat.header.chatOf', { n: chats.findIndex((c) => c.id === chat.id) + 1, m: chats.length })}
            <CaretDown className="size-3" aria-hidden="true" />
          </button>
        } />
      )}
    </div>
  )
}

/** Phone: the line under the name, its tap area stretched over the name (`className`). With one chat it renames; with several
 *  it lists them, rename on top. */
export function ChatTitlePhone({ chats, chat, onOpen, onRename, className }: TitleProps & { className?: string }) {
  const t = useT()
  const many = chats.length > 1
  const button = (
    <button type="button" data-testid="chat-title-phone" title={t(many ? 'chat.header.otherChats' : 'chats.renameTitle')}
      onClick={many ? undefined : onRename}
      className={cn("relative flex w-full min-w-0 items-center gap-1 rounded text-left text-caption leading-tight text-muted-foreground after:absolute after:inset-x-0 after:top-0 after:content-['']", className)}>
      <span className="min-w-0 truncate">{chat.title}</span>
      {many && (
        <span className="flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-border px-1.5">
          {t('chat.header.chatOf', { n: chats.findIndex((c) => c.id === chat.id) + 1, m: chats.length })}
          <CaretDown className="size-3" aria-hidden="true" />
        </span>
      )}
    </button>
  )
  return many ? <ChatMenu chats={chats} currentId={chat.id} onOpen={onOpen} onRename={onRename} trigger={button} /> : button
}

export function RenameChatDialog({ chat, open, onOpenChange }: { chat: Chat; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT()
  const [value, setValue] = useState(chat.title)
  // biome-ignore lint/correctness/useExhaustiveDependencies: the draft restarts only when the window opens
  useEffect(() => { if (open) setValue(chat.title) }, [open])
  const save = () => {
    useApp.getState().updateChat(chat.id, { title: value })
    onOpenChange(false)
    toast.success(t('chat.renamed'))
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>{t('chats.renameTitle')}</DialogTitle></DialogHeader>
        <Input value={value} onChange={(e) => setValue(e.target.value)} aria-label={t('chats.renameTitle')}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) save() }} />
        <DialogFooter>
          <Button onClick={save}>{t('chats.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function DeleteChatDialog({ chatId, open, onOpenChange }: { chatId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT()
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('chats.deleteTitle', { n: 1 })}</AlertDialogTitle>
          <AlertDialogDescription>{t('chats.deleteDesc')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('chats.cancel')}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => {
            onOpenChange(false)
            useApp.getState().deleteChat(chatId)
            toast.success(t('chats.deleted', { n: 1 }))
          }}>
            {t('chats.panel.delete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
