import type { ReactNode } from 'react'
import type { Icon } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { TONES, type ToneName } from '@/components/ui/tone'
import { cn } from '@/lib/utils'

/** A colored summary of one group of settings or one part of a world. It opens over the page in a popup. */
export function WorldTask({ title, summary, icon: Mark, tone, children, open, onOpenChange, testid, showTitle, className, footer }: {
  title: string
  summary: string
  icon: Icon
  tone: ToneName
  children: ReactNode
  open?: boolean
  onOpenChange?: (value: boolean) => void
  /** names the tile (`<testid>`) and its popup (`<testid>-popup`, which also keeps the popup's place) */
  testid?: string
  /** the popup's own heading, for content that has none */
  showTitle?: boolean
  className?: string
  /** stays under the scrolling part (a save bar) */
  footer?: ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        render={
          <Button
            variant="ghost"
            data-slot="tile"
            data-testid={testid}
            className={cn(
              'h-auto min-h-16 min-w-0 flex-col items-start justify-center gap-1 whitespace-normal p-2 text-left sm:min-h-20 sm:p-3',
              TONES[tone].fill, 'bg-transparent hover:border-foreground/50',
            )}
          />
        }
      >
        <span className="flex w-full min-w-0 items-center gap-2 font-semibold">
          <Mark className={cn('size-4 shrink-0 sm:size-5', TONES[tone].ink)} aria-hidden="true" />
          <span className="min-w-0 wrap-anywhere">{title}</span>
        </span>
        <span className="line-clamp-1 w-full sm:line-clamp-2 text-caption font-normal wrap-anywhere text-muted-foreground" title={summary}>{summary}</span>
      </DialogTrigger>
      <DialogContent data-testid={testid ? testid + '-popup' : undefined}
        className={cn('flex min-w-0 flex-col gap-0 overflow-hidden sm:max-w-2xl', showTitle ? 'gap-3' : 'pt-11', className)}>
        <DialogTitle className={showTitle ? 'flex items-center gap-2 pr-10' : 'sr-only'}>
          {showTitle && <Mark className={cn('size-4 shrink-0', TONES[tone].ink)} aria-hidden="true" />}{title}
        </DialogTitle>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer}
      </DialogContent>
    </Dialog>
  )
}

/** A popup opened from a tile fills a phone's screen. */
export const PHONE_FULL = 'max-md:top-0 max-md:left-0 max-md:h-dvh max-md:max-h-dvh max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none'
