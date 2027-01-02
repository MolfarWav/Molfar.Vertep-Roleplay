// "Change with Molfar" beside the tools of a layout that is being arranged (#630). The window is a child of the button, so
// a popup under it stays open. Layouts the helper has no list of blocks for show no button.
import { useState } from 'react'
import { MagicWand } from '@phosphor-icons/react'
import { LookHelper, useOpenChatId } from '@/components/molfar/look-helper'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/use-t'
import { LK_VIEWS } from '@/lib/look/pack.js'
import { cn } from '@/lib/utils'

/** `view` is the layout's id; 'chat.header' (a row of buttons) has no blocks, so it opens on the chat itself. */
export function LookButton({ view, className }: { view: string; className?: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const chatId = useOpenChatId()
  const known = Object.hasOwn(LK_VIEWS, view)
  if (!known && view !== 'chat.header') return null
  return <>
    <Button type="button" variant="ghost" size="sm" className={cn('text-cta hover:bg-cta/10 hover:text-cta', className)} data-testid="look-open" onClick={() => setOpen(true)}>
      <MagicWand weight="duotone" aria-hidden="true" />{t('look.open')}
    </Button>
    <LookHelper open={open} onOpenChange={setOpen} start={known ? 'layout' : 'chat'} view={known ? view : undefined} chatId={chatId} />
  </>
}
