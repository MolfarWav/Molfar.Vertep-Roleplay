import type { ReactNode } from 'react'
import { CaretRight } from '@phosphor-icons/react'
import { Chip } from '@/components/create/creator-parts'
import { TONES, type ToneName } from '@/components/ui/tone'
import { cn } from '@/lib/utils'

/** A way to start that stands beside others in a row: its icon and what it costs in one colour. */
export function WayTile({ icon, tone, title, hint, cost, onClick, testId }: { icon: ReactNode; /** cta = the way most people take */ tone: ToneName | 'cta'; title: string; hint: string; cost: string; onClick: () => void; testId: string }) {
  const main = tone === 'cta'
  return (
    <button type="button" onClick={onClick} className="flex min-w-0 flex-col items-start gap-2 rounded-xl border border-border bg-card p-4 text-left outline-none transition-colors hover:border-cta/60 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/60" data-testid={testId}>
      <span className="flex items-center gap-2.5"><span className={cn('shrink-0', main ? 'text-cta' : TONES[tone].ink)}>{icon}</span><span className="text-heading leading-snug font-semibold">{title}</span></span>
      <span className="flex-1 text-base text-muted-foreground">{hint}</span>
      <Chip tone={main ? 'neutral' : tone} className={main ? 'border-cta/50 text-[color-mix(in_oklch,var(--cta),var(--foreground)_35%)] dark:text-cta' : ''}>{cost}</Chip>
    </button>
  )
}

/** One way to start something new (a blank page, an interview, a file): a wide tile with an icon, a title and a hint, and
 *  with `cost` what it takes in model calls. Shared by the New persona and New character popups. */
export function SourceTile({ icon, title, hint, cost, onClick, testId }: { icon: ReactNode; title: string; hint: string; cost?: string; onClick: () => void; testId: string }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/60 hover:bg-accent/40" data-testid={testId}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-sm font-semibold">{title}</span>
          {cost && <span className="rounded-full border border-border px-2 text-caption text-muted-foreground">{cost}</span>}
        </span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
      <CaretRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  )
}

/** Phones get a sheet pinned to the bottom edge; desktop keeps the centred dialog. */
export const SHEET = 'max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:max-h-[92dvh] max-md:w-full max-md:max-w-full max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-b-none'
