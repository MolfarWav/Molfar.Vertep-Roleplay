// The mark of a reply that told news from off screen (Meanwhile, #449): a small hourglass button at the end of the reply's actions,
// beside "what changed". Its popup says what the news was, how it came and when it happened, and opens the Meanwhile window; the newest
// reply can be written again without the news.
import { useState } from 'react'
import { Hourglass } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { TONES } from '@/components/ui/tone'
import { wayText } from '@/components/world/meanwhile-text'
import { MeanwhileWindow } from '@/components/world/meanwhile-window'
import { useT } from '@/hooks/use-t'
import { actMeanwhile, useMeanwhileLive } from '@/lib/meanwhile'
import { useApp } from '@/lib/store'
import type { Message } from '@/lib/types'

export function MeanwhileNote({ chatId, message, last }: { chatId: string; message: Message; last: boolean }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [windowOpen, setWindowOpen] = useState(false)
  const key = `${message.id}#${message.activeSwipe}`
  const mark = useMeanwhileLive((s) => s.chats[chatId]?.marks?.find((m) => m.key === key))
  const regenerate = useApp((s) => s.regenerate)
  const busy = useApp((s) => s.streaming !== null)
  // being written again: what the old version told is not said of the new one
  const writing = useApp((s) => s.streaming?.messageId === message.id)
  if (!mark || writing) return null
  const without = async () => {
    setOpen(false)
    try {
      if (!(await actMeanwhile(chatId, 'without', { key }))) return void toast.error(t('mw.act.gone'))
      regenerate(chatId, message.id)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }
  const happened = [mark.when, mark.where].filter(Boolean).join(', ')
  const label = `${t('mw.mark')} · ${wayText(t, mark)}`
  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={
          <Button variant="outline" size="sm" className="ls-changes" aria-label={label} title={label} data-testid="mw-note">
            <Hourglass weight="fill" className={TONES.pink.ink} aria-hidden="true" />
          </Button>
        } />
        <PopoverContent align="start" className="w-96 max-w-[calc(100vw-1.5rem)] gap-3 p-4" data-testid="mw-note-popup">
          <PopoverTitle className="font-heading text-lg leading-tight">{t('mw.mark')}</PopoverTitle>
          <p className="text-body break-words">{mark.text}</p>
          <p className="text-caption text-muted-foreground">{wayText(t, mark)}{happened && <><br />{t('mw.mark.when', { when: happened })}</>}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="max-md:min-h-11" onClick={() => { setOpen(false); setWindowOpen(true) }}>{t('mw.open')}</Button>
            {last && <Button variant="outline" size="sm" className="max-md:min-h-11" disabled={busy} onClick={() => void without()} data-testid="mw-note-without">{t('mw.mark.without')}</Button>}
          </div>
        </PopoverContent>
      </Popover>
      {windowOpen && <MeanwhileWindow chatId={chatId} open onOpenChange={setWindowOpen} />}
    </>
  )
}
