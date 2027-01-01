// The way back to blocks that were put away (#630). It is not a block itself: it cannot be hidden, folded or moved.
import { EyeSlash } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'

export function HiddenRow({ names, here, onRestore, className }: {
  names: string[]
  /** put away in this chat only */
  here?: boolean
  onRestore: () => void
  className?: string
}) {
  const t = useT()
  return (
    <div data-testid="hidden-row" className={cn('mt-2 flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-dashed border-border px-2 py-1 text-caption text-muted-foreground', className)}>
      <EyeSlash className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 basis-24 truncate" title={names.join(', ')}>{t(here ? 'look.hidden.here' : 'look.hidden.device', { n: names.length })}: {names.join(', ')}</span>
      <Button type="button" variant="outline" size="sm" className="shrink-0 max-md:h-10" onClick={onRestore}>{t('look.hidden.restore')}</Button>
    </div>
  )
}
