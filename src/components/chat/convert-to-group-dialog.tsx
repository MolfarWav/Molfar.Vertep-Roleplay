import { useRef, useState } from 'react'
import { Plus, UploadSimple } from '@phosphor-icons/react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useT } from '@/hooks/use-t'
import { importCardFiles } from '@/lib/card-import'
import { useApp } from '@/lib/store'
import type { Chat, Character } from '@/lib/types'
import { toast } from 'sonner'
import { DEFAULT_AVATAR } from '@/lib/utils'

export function ConvertToGroupDialog({
  chat, character, open, onOpenChange,
}: { chat: Chat; character: Character; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <ConvertToGroupBody chat={chat} character={character} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function ConvertToGroupBody({ chat, character, onClose }: { chat: Chat; character: Character; onClose: () => void }) {
  const t = useT()
  const characters = useApp((s) => s.characters)
  const convertToGroup = useApp((s) => s.convertToGroup)
  const openCard = useApp((s) => s.openCard)
  const [selected, setSelected] = useState<string[]>([])
  const importRef = useRef<HTMLInputElement>(null)

  const candidates = characters.filter((c) => !c.isGroup && c.id !== character.id)

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  const convert = () => {
    const picked = selected
    onClose()
    setSelected([])
    // a long chat takes seconds to save: say that it is under way
    const wait = toast.loading(t('convert.working'))
    void convertToGroup(chat.id, picked).then((gid) => {
      if (!gid) { toast.dismiss(wait); return }
      toast.success(t('convert.done'), { id: wait })
      // its settings open over the chat: who speaks and how is the next thing to set
      openCard(gid)
    }).catch((e: unknown) => toast.error(String((e as Error).message ?? e), { id: wait }))
  }

  // the same import as Characters; the dialog stays, and the new character is there to pick
  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return
    const res = await importCardFiles(files, useApp.getState().hydrate)
    setSelected(res.characters)
  }

  if (candidates.length === 0) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>{t('convert.alone')}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground" data-testid="convert-alone">{t('convert.aloneHint', { name: character.name })}</p>
        <input
          ref={importRef}
          type="file"
          accept=".png,.json"
          multiple
          className="sr-only"
          aria-label={t('convert.import')}
          onChange={(e) => { void importFiles(e.target.files); e.target.value = '' }}
        />
        <DialogFooter>
          <Button variant="ghost" className="max-md:h-11" onClick={onClose}>{t('convert.cancel')}</Button>
          <Button variant="outline" className="max-md:h-11" onClick={() => importRef.current?.click()} data-testid="convert-import">
            <UploadSimple aria-hidden="true" /> {t('convert.import')}
          </Button>
          <Button className="max-md:h-11" onClick={() => { onClose(); useApp.setState({ newCharacterOpen: true }) }} data-testid="convert-create">
            <Plus aria-hidden="true" /> {t('convert.create')}
          </Button>
        </DialogFooter>
      </>
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('convert.title')}</DialogTitle>
      </DialogHeader>
      <p className="text-sm text-muted-foreground">{t('convert.intro', { name: character.name })}</p>
      <div className="flex max-h-72 flex-col gap-1 overflow-y-auto">
        {candidates.map((c) => (
          <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-accent">
            <Checkbox checked={selected.includes(c.id)} onCheckedChange={() => toggle(c.id)} aria-label={t('convert.add', { name: c.name })} />
            <Avatar className="size-7">
              <AvatarImage src={c.avatar || DEFAULT_AVATAR} alt="" />
              <AvatarFallback>{c.name.slice(0, 2)}</AvatarFallback>
            </Avatar>
            <span className="truncate text-sm">{c.name}</span>
          </label>
        ))}
      </div>
      {selected.length === 0 && <p className="text-caption text-muted-foreground">{t('convert.pickFirst')}</p>}
      <DialogFooter>
        <Button variant="ghost" className="max-md:h-11" onClick={onClose}>{t('convert.cancel')}</Button>
        <Button className="max-md:h-11" disabled={selected.length === 0} onClick={convert}>
          {t('convert.go', { n: selected.length + 1 })}
        </Button>
      </DialogFooter>
    </>
  )
}
