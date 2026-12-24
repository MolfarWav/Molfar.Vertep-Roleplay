// "New chat": pick who to play with. One tap goes on to the chat (through the short step when it has something to ask).

import { useMemo } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CharacterPicker, NoCharacters } from '@/components/chat/character-picker'
import { useT } from '@/hooks/use-t'
import { useApp } from '@/lib/store'
import { soloCharacters } from '@/lib/group-picker'

export function NewChatPicker({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT()
  const characters = useApp((s) => s.characters)
  const startChatAndOpen = useApp((s) => s.startChatAndOpen)
  const solo = useMemo(() => soloCharacters(characters), [characters])
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[960px] max-md:top-0 max-md:left-0 max-md:h-dvh max-md:max-h-dvh max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:ring-0"
        data-testid="new-chat-picker"
      >
        <DialogHeader className="px-4 pt-4 pr-12 pb-2">
          <DialogTitle>{t('home.newChat')}</DialogTitle>
          <DialogDescription>{t('chats.new.desc')}</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-4">
          {solo.length === 0
            ? <NoCharacters title={t('chats.new.noneTitle')} hint={t('chats.new.noneHint')} onLeave={() => onOpenChange(false)} />
            : <CharacterPicker characters={solo} onPick={(id) => { onOpenChange(false); void startChatAndOpen(id) }} />}
        </div>
      </DialogContent>
    </Dialog>
  )
}
