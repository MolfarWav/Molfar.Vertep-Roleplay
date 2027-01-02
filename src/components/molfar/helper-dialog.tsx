// The small window every "with Molfar" helper opens in (#630, and #624 after it): a request in words, what came back,
// one main button. It stands over the place it was opened from without dimming or closing it: lower left on a desktop
// (drag it by its top strip), a sheet at the bottom of a phone that leaves the upper part of the screen in sight.
// What is asked, what an answer means and where it goes belong to the helper that uses it (components/molfar/look-helper.tsx).
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { MagicWand, Stop } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'

export interface HelperRequest {
  label: string
  placeholder: string
  value: string
  max: number
  onChange: (v: string) => void
  onAsk: () => void
  /** a model is answering */
  busy: boolean
  onStop: () => void
  /** why it cannot be asked now, in words; '' = it can */
  blocked: ReactNode
  /** who answers and what is sent */
  note: ReactNode
}

export function HelperDialog({ open, onOpenChange, title, hint, scope, request, quick, children, answerKey, footer, testId, returnFocus }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  hint: string
  /** where a change is kept: shown before anything is asked */
  scope?: ReactNode
  request: HelperRequest
  /** what works without a model */
  quick?: ReactNode
  /** the answer: a question, a proposal to look over, an error */
  children?: ReactNode
  /** changes with every answer, so a new one is scrolled into sight */
  answerKey?: unknown
  /** the main button and its neighbours; absent = nothing to decide */
  footer?: ReactNode
  testId: string
  /** where the keyboard goes when it closes, if the button that opened it is gone */
  returnFocus?: () => HTMLElement | null
}) {
  const t = useT()
  const id = useId()
  const opener = useRef<HTMLElement | null>(null)
  if (open && !opener.current) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
  if (!open && opener.current) opener.current = null
  // the answer stands under the request: on a phone it would be out of sight
  const result = useRef<HTMLDivElement>(null)
  useEffect(() => { if (answerKey) result.current?.scrollIntoView({ block: 'nearest' }) }, [answerKey])
  const ready = request.value.trim() !== '' && !request.blocked && !request.busy
  const from = opener.current
  return (
    <Dialog open={open} onOpenChange={onOpenChange} modal={false} disablePointerDismissal>
      <DialogContent
        data-testid={testId}
        overlayClassName="pointer-events-none bg-transparent supports-backdrop-filter:backdrop-blur-none"
        finalFocus={() => (from && from !== document.body && from.isConnected ? from : returnFocus?.() ?? true)}
        className={cn('top-auto left-4 flex max-h-[min(42rem,calc(100dvh-2rem))] translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden p-0 shadow-xl ring-1 ring-cta/50 md:bottom-4 md:w-[25rem] md:max-w-[25rem]',
          'max-md:bottom-[calc(100dvh-var(--vvh,100dvh))] max-md:left-0 max-md:max-h-[calc(var(--vvh,100dvh)*0.56)] max-md:w-full max-md:max-w-none max-md:rounded-b-none')}
      >
        <div className="shrink-0 border-b border-border px-4 py-3 pr-12">
          <DialogTitle className="flex items-center gap-2"><MagicWand className="size-4 shrink-0 text-cta" weight="duotone" aria-hidden="true" />{title}</DialogTitle>
          <DialogDescription className="sr-only">{hint}</DialogDescription>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-3">
          {scope}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-body font-medium">{request.label}</label>
            <Textarea id={id} rows={2} value={request.value} maxLength={request.max} placeholder={request.placeholder} aria-describedby={id + '-note'}
              className="max-h-32 min-h-14 resize-none"
              onChange={(e) => request.onChange(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (ready) request.onAsk() } }} />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
              {request.busy
                ? <Button variant="outline" size="sm" className="ml-auto shrink-0 max-md:h-10" onClick={request.onStop}><Stop weight="fill" aria-hidden="true" />{t('helper.stop')}</Button>
                : <Button variant="tonal" size="sm" className="ml-auto shrink-0 max-md:h-10" disabled={!ready} onClick={request.onAsk}>{t('helper.ask')}</Button>}
              <div id={id + '-note'} className="w-full min-w-0 text-caption text-muted-foreground">{request.blocked || request.note}</div>
            </div>
            {request.busy && <p role="status" className="animate-pulse text-caption text-foreground motion-reduce:animate-none">{t('helper.waiting')}</p>}
          </div>
          <div ref={result} aria-live="polite" className="flex flex-col gap-3 empty:hidden">{children}</div>
          {quick}
        </div>
        {footer && <div className="shrink-0 border-t border-border bg-popover px-4 py-3">{footer}</div>}
      </DialogContent>
    </Dialog>
  )
}
