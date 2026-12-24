// The mark under a reply that told news from off screen (Meanwhile, #449). A tap says what it was, when it happened and who brought it;
// on the newest reply it can be written again without the news.
import { useState } from 'react'
import { Hourglass } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { TONES } from '@/components/ui/tone'
import { wayText } from '@/components/world/meanwhile-text'
import { useT } from '@/hooks/use-t'
import { actMeanwhile, useMeanwhileLive } from '@/lib/meanwhile'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'
import type { Message } from '@/lib/types'

export function MeanwhileNote({ chatId, message, last, onOpen }: { chatId: string; message: Message; last: boolean; onOpen: () => void }) {
  const t = useT()
  const [open, setOpen] = useState(false)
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
  return (
    <div className="px-4 py-1" data-testid="mw-note">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger className="flex min-h-6 items-center gap-1.5 rounded text-left text-xs text-muted-foreground underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-9">
          <Hourglass className={cn('size-3.5 shrink-0', TONES.pink.ink)} aria-hidden="true" />
          <span>{t('mw.mark')} · {wayText(t, mark)}</span>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 max-w-[calc(100vw-1rem)] gap-2">
          <p className="flex items-center gap-1.5 text-body font-semibold"><Hourglass className={cn('size-4 shrink-0', TONES.pink.ink)} aria-hidden="true" />{t('mw.mark')}</p>
          <p className="text-body break-words">{mark.text}</p>
          {happened && <p className="text-caption text-muted-foreground">{t('mw.mark.when', { when: happened })}</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="max-md:min-h-11" onClick={() => { setOpen(false); onOpen() }}>{t('mw.open')}</Button>
            {last && <Button variant="outline" size="sm" className="max-md:min-h-11" disabled={busy} onClick={() => void without()} data-testid="mw-note-without">{t('mw.mark.without')}</Button>}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
