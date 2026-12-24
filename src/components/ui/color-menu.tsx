// A menu as a popup: its actions sit in groups, each in its own colour. On a desktop the popup behaves like any
// other window (drag, resize, remembered place). An action with `choices` opens them under itself.
import { useId, useState, type ReactElement, type ReactNode } from 'react'
import { CaretDown } from '@phosphor-icons/react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { TONES, type ToneName } from '@/components/ui/tone'
import { guideTarget } from '@/components/guide/events'
import { cn } from '@/lib/utils'

export interface ColorAction {
  key: string
  label: string
  hint?: string
  icon: ReactNode
  onSelect?: () => void
  disabled?: boolean
  /** at the row's end: a shortcut */
  note?: ReactNode
  testId?: string
  choices?: { key: string; label: string; note?: string; onSelect: () => void }[]
}

export interface ColorGroup { id: string; title: string; tone: ToneName; actions: ColorAction[] }

/** Groups kept together under one guide target (`data-guide`). */
export interface ColorSection { guide?: string; groups: ColorGroup[] }

function Row({ action, tone, onDone }: { action: ColorAction; tone: ToneName; onDone: () => void }) {
  const hintId = useId()
  const [open, setOpen] = useState(false)
  return (
    <div className={cn('flex min-w-0 flex-col', open && 'col-span-full')}>
      <button
        type="button"
        data-testid={action.testId}
        aria-label={action.label}
        aria-describedby={action.hint ? hintId : undefined}
        aria-expanded={action.choices ? open : undefined}
        disabled={action.disabled}
        onClick={() => {
          if (action.choices) return setOpen((v) => !v)
          onDone()
          action.onSelect?.()
        }}
        className="flex min-h-12 w-full min-w-0 flex-1 items-start gap-2 rounded-lg border border-border bg-popover px-2.5 py-2 text-left hover:border-foreground/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
      >
        <span className={cn('mt-0.5 shrink-0 [&_svg]:size-4', TONES[tone].ink)} aria-hidden="true">{action.icon}</span>
        <span className="flex min-w-0 flex-1 flex-col break-words">
          <span className="text-sm">{action.label}</span>
          {action.hint && <span id={hintId} className="text-caption leading-snug text-muted-foreground">{action.hint}</span>}
        </span>
        {action.note}
        {action.choices && <CaretDown className={cn('mt-1 size-3 shrink-0 text-muted-foreground', open && 'rotate-180')} aria-hidden="true" />}
      </button>
      {open && action.choices && (
        <div className="flex flex-wrap gap-1.5 px-1 pt-1.5">
          {action.choices.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => { onDone(); c.onSelect() }}
              className={cn('flex min-h-10 max-w-full items-center gap-1.5 rounded-md border px-2.5 text-sm hover:border-foreground/50 md:min-h-8', TONES[tone].fill)}
            >
              <span className="min-w-0 truncate">{c.label}</span>
              {c.note && <span className="shrink-0 text-xs text-muted-foreground">{c.note}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function ColorMenu({ trigger, title, open, onOpenChange, testId, sections, aside }: {
  /** the button that opens the menu */
  trigger: ReactElement
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
  testId: string
  sections: ColorSection[]
  /** beside the title (the "?" of the place) */
  aside?: ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={(o, d) => { if (!o && guideTarget(d.event)) return; onOpenChange(o) }}>
      <DialogTrigger render={trigger} />
      <DialogContent data-testid={testId} className="flex max-h-[calc(var(--vvh,100dvh)-1rem)] flex-col gap-3 overflow-y-auto sm:max-w-2xl">
        <div className="flex items-center gap-1 pr-10"><DialogTitle>{title}</DialogTitle>{aside}</div>
        {sections.map((section, i) => (
          <div key={section.guide ?? i} data-guide={section.guide} className="flex flex-col gap-2">
            {section.groups.filter((g) => g.actions.length > 0).map((g) => (
              <section key={g.id} aria-label={g.title} className={cn('rounded-xl border p-2', TONES[g.tone].fill)}>
                <h3 className="flex items-center gap-2 px-1 pb-1.5 text-caption font-semibold uppercase tracking-wider">
                  <span className={cn('size-2 shrink-0', TONES[g.tone].square)} aria-hidden="true" />
                  {g.title}
                </h3>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {g.actions.map((a) => <Row key={a.key} action={a} tone={g.tone} onDone={() => onOpenChange(false)} />)}
                </div>
              </section>
            ))}
          </div>
        ))}
      </DialogContent>
    </Dialog>
  )
}
