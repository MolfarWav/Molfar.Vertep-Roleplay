// A tile of the phone chat menu. With `sections` it opens the same grouped popup as the desktop ⋮ menu, without
// them it is one action.
import { useState, type ReactNode } from 'react'
import { CaretRight } from '@phosphor-icons/react'
import { ColorMenu, type ColorSection } from '@/components/ui/color-menu'
import { TONES, type ToneName } from '@/components/ui/tone'
import { cn } from '@/lib/utils'

export function MenuTile({ title, hint, icon, tone, sections, onSelect, guide, testId }: {
  title: string
  /** what is behind the tile, or the value it shows */
  hint: string
  icon: ReactNode
  tone: ToneName
  sections?: ColorSection[]
  onSelect?: () => void
  guide?: string
  testId?: string
}) {
  const [open, setOpen] = useState(false)
  const tile = (
    <button
      type="button"
      data-guide={guide}
      data-testid={testId}
      onClick={sections ? undefined : onSelect}
      className={cn('flex min-h-14 min-w-0 flex-col items-start justify-center gap-0.5 rounded-lg border px-2.5 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/60', TONES[tone].fill)}
    >
      <span className="flex w-full items-center gap-2 text-sm font-medium">
        <span className={cn('shrink-0 [&_svg]:size-4.5', TONES[tone].ink)} aria-hidden="true">{icon}</span>
        <span className="min-w-0 flex-1 leading-tight">{title}</span>
        {sections && <CaretRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
      </span>
      <span className="line-clamp-2 w-full text-caption leading-snug text-muted-foreground">{hint}</span>
    </button>
  )
  if (!sections) return tile
  return <ColorMenu testId={(testId ?? 'menu-tile') + '-popup'} title={title} open={open} onOpenChange={setOpen} sections={sections} trigger={tile} />
}
