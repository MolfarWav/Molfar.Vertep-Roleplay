import type { ReactNode } from 'react'
import type { Icon } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { TONES, type ToneName } from '@/components/ui/tone'
import { cn } from '@/lib/utils'

/** A live summary in the chat's World DM overview. Only the chosen settings open over it. */
export function WorldTask({ title, summary, icon: Mark, tone, children, open, onOpenChange }: {
  title: string
  summary: string
  icon: Icon
  tone: ToneName
  children: ReactNode
  open?: boolean
  onOpenChange?: (value: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        render={
          <Button
            variant="ghost"
            className={cn(
              'h-auto min-h-16 min-w-0 flex-col items-start justify-center gap-1 whitespace-normal p-2 text-left sm:min-h-20 sm:p-3',
              TONES[tone].fill, 'bg-transparent hover:border-foreground/50',
            )}
          />
        }
      >
        <span className="flex w-full min-w-0 items-center gap-2 font-semibold">
          <Mark className={cn('size-4 sm:size-5', TONES[tone].ink)} aria-hidden="true" />
          <span className="min-w-0 wrap-anywhere">{title}</span>
        </span>
        <span className="line-clamp-1 w-full sm:line-clamp-2 text-caption font-normal wrap-anywhere text-muted-foreground" title={summary}>{summary}</span>
      </DialogTrigger>
      <DialogContent className="flex min-w-0 flex-col gap-0 overflow-hidden pt-11 sm:max-w-2xl">
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <div className="min-h-0 overflow-y-auto overscroll-contain">{children}</div>
      </DialogContent>
    </Dialog>
  )
}
