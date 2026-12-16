import type { ReactNode } from 'react'
import { CaretRight } from '@phosphor-icons/react'

/** One way to start something new (a blank page, an interview, a file): a wide tile with an icon, a title and a hint.
 *  Shared by the New persona and New character popups. */
export function SourceTile({ icon, title, hint, onClick, testId }: { icon: ReactNode; title: string; hint: string; onClick: () => void; testId: string }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/60 hover:bg-accent/40" data-testid={testId}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
      <CaretRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  )
}

/** Phones get a sheet pinned to the bottom edge; desktop keeps the centred dialog. */
export const SHEET = 'max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:max-h-[92dvh] max-md:w-full max-md:max-w-full max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-b-none'
