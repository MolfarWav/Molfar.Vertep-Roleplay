// One action in a popup of actions: a coloured icon, a name, and a line saying what it does. Used by the card's Actions and
// the "+" of the lorebook list.

import type { Icon } from '@phosphor-icons/react'
import { TONES, type ToneName } from '@/components/ui/tone'
import { cn } from '@/lib/utils'

export function ActionTile({ icon: I, tone, danger, label, hint, onClick }: { icon: Icon; tone: ToneName; danger?: boolean; label: string; hint: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('flex min-h-14 items-start gap-2.5 rounded-lg border border-transparent p-2 text-left hover:border-border hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', danger && 'hover:border-destructive/40 hover:bg-destructive/10')}
    >
      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', danger ? 'bg-destructive/15 text-destructive' : `${TONES[tone].fill} ${TONES[tone].ink}`)}>
        <I className="size-5" weight="fill" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className={cn('block text-sm font-semibold', danger && 'text-destructive')}>{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </button>
  )
}
