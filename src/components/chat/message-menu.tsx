import { useState } from 'react'
import { CaretDown, DotsThree, Wrench, type Icon } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
  DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useIsMobile } from '@/hooks/use-mobile'
import { useT } from '@/hooks/use-t'
import type { MessageActionId } from '@/lib/message-actions'
import { cn } from '@/lib/utils'

export interface MessageMenuItem {
  id: MessageActionId
  label: string
  description: string
  /** the description is shown as a second line, not only on hover */
  hint?: boolean
  icon: Icon
  danger?: boolean
  disabled?: boolean
}

export interface MessageMenuGroup {
  id: 'message' | 'story' | 'tech' | 'delete'
  label: string
  items: MessageMenuItem[]
}

/** The "More" menu of a message: a dropdown, or a bottom sheet on a phone. Delete stays in sight in both. */
export function MessageMenu({ groups, onRun }: { groups: MessageMenuGroup[]; onRun: (id: MessageActionId) => void }) {
  const t = useT()
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(false)
  const [techOpen, setTechOpen] = useState(false)
  const main = groups.filter((g) => g.id === 'message' || g.id === 'story')
  const tech = groups.find((g) => g.id === 'tech')
  const remove = groups.find((g) => g.id === 'delete')

  const trigger = (
    <Button variant="ghost" size="sm" className="ls-act" aria-label={t('msg.more')}>
      <DotsThree aria-hidden="true" />
      <span className="ls-act-label">{t('msg.more')}</span>
    </Button>
  )

  const body = (item: MessageMenuItem) => (
    <>
      <item.icon className={cn('size-4 shrink-0', item.hint && 'mt-0.5 self-start')} aria-hidden="true" />
      <span className="flex min-w-0 flex-col text-left">
        <span>{item.label}</span>
        {item.hint && <span className="text-caption font-normal leading-snug whitespace-normal text-muted-foreground">{item.description}</span>}
      </span>
    </>
  )

  if (isMobile) {
    const row = (item: MessageMenuItem) => (
      <Button
        key={item.id}
        variant="ghost"
        disabled={item.disabled}
        className={cn('h-auto min-h-11 w-full shrink-0 justify-start gap-3 px-3 py-1.5', item.danger && 'text-destructive hover:text-destructive')}
        onClick={() => { setOpen(false); onRun(item.id) }}
      >
        {body(item)}
      </Button>
    )
    const heading = 'px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground'
    return (
      <>
        <Button
          variant="ghost" size="sm" className="ls-act" aria-label={t('msg.more')} aria-haspopup="dialog" aria-expanded={open}
          onClick={() => { setTechOpen(false); setOpen(true) }}
        >
          <DotsThree aria-hidden="true" />
          <span className="ls-act-label">{t('msg.more')}</span>
        </Button>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" className="gap-0 rounded-t-xl" data-testid="message-sheet">
            <SheetHeader className="pr-14 pb-1">
              <SheetTitle>{t('msg.actionsTitle')}</SheetTitle>
            </SheetHeader>
            <div className="min-h-0 overflow-y-auto px-2 pb-1">
              {main.map((group, gi) => (
                <div key={group.id} role="group" aria-label={group.label} className={cn('flex flex-col', gi > 0 && 'mt-1 border-t border-border')}>
                  <p className={heading} aria-hidden="true">{group.label}</p>
                  {group.items.map(row)}
                </div>
              ))}
              {tech && (
                <div className="mt-1 flex flex-col border-t border-border pt-1">
                  <Button variant="ghost" className="min-h-11 w-full shrink-0 justify-start gap-3 px-3" aria-expanded={techOpen} onClick={() => setTechOpen((o) => !o)}>
                    <Wrench className="size-4" aria-hidden="true" />
                    {tech.label}
                    <CaretDown className={cn('ml-auto size-4 transition-transform', techOpen && 'rotate-180')} aria-hidden="true" />
                  </Button>
                  {techOpen && tech.items.map(row)}
                </div>
              )}
            </div>
            {remove && (
              <div role="group" aria-label={remove.label} className="flex shrink-0 flex-col border-t border-border px-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                {remove.items.map(row)}
              </div>
            )}
          </SheetContent>
        </Sheet>
      </>
    )
  }

  const entry = (item: MessageMenuItem) => (
    <DropdownMenuItem
      key={item.id}
      variant={item.danger ? 'destructive' : 'default'}
      disabled={item.disabled}
      title={item.hint ? undefined : item.description}
      onClick={() => onRun(item.id)}
      className="min-h-8 gap-2"
    >
      {body(item)}
    </DropdownMenuItem>
  )

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent align="end" className="w-60 scroll-pb-20">
        {main.map((group, gi) => (
          <DropdownMenuGroup key={group.id}>
            {gi > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
            {group.items.map(entry)}
          </DropdownMenuGroup>
        ))}
        {tech && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="min-h-8 gap-2">
                <Wrench aria-hidden="true" />
                {tech.label}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-52">{tech.items.map(entry)}</DropdownMenuSubContent>
            </DropdownMenuSub>
          </>
        )}
        {remove && (
          <div className="sticky -bottom-1 z-10 -mx-1 -mb-1 border-t border-border bg-popover px-1 py-1">
            <DropdownMenuGroup aria-label={remove.label}>{remove.items.map(entry)}</DropdownMenuGroup>
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
