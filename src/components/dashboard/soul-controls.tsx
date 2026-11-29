// Small building blocks of the Soul tab: sharp-cornered cards, a segmented
// control and range bars (a native range input under a drawn track, so keyboard,
// touch and screen readers work as usual).

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function SoulCard({ title, hint, children, className, 'data-guide': guide }: { title: string; hint?: string; children: ReactNode; className?: string; 'data-guide'?: string }) {
  return (
    <section data-guide={guide} className={cn('border border-border bg-card', className)}>
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-border px-3 py-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {hint && <span className="text-caption text-muted-foreground">{hint}</span>}
      </header>
      <div className="flex flex-col gap-3 p-3">{children}</div>
    </section>
  )
}

export function SubLabel({ children }: { children: ReactNode }) {
  return <div className="text-caption text-muted-foreground">{children}</div>
}

export function Segmented<T extends string>({ value, options, onChange, label, className, was, wasLabel }: {
  value: T
  options: readonly { id: T; label: string }[]
  onChange: (v: T) => void
  label: string
  className?: string
  /** the choice that is saved on the card, outlined faintly when it differs from the current one */
  was?: T
  wasLabel?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex flex-wrap gap-1.5', className)}>
      {options.map((o) => {
        const on = o.id === value
        const wasThis = was !== undefined && was !== value && o.id === was
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.id)}
            className={cn(
              'border px-2.5 py-1 text-xs transition-colors outline-none max-md:min-h-10 focus-visible:ring-2 focus-visible:ring-ring/60',
              // the picked one must read at a glance on the dark theme too (#405: /15 was too faint at desktop width)
              on ? 'border-primary bg-primary/25 font-medium text-foreground' : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground',
              wasThis && 'outline outline-1 -outline-offset-1 outline-dashed outline-foreground/40',
            )}
            title={wasThis ? wasLabel : undefined}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** Thumb is 12 px wide; both the drawn thumb and the native one use the same
 *  travel so the pointer lands where the diamond is. */
const pos = (frac: number) => `calc(6px + (100% - 12px) * ${frac})`

export function RangeBar({ value, min, max, onChange, color, disabled, label, fillFrom, was }: {
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  color: string
  disabled?: boolean
  label: string
  /** the value the fill grows from (0 for signed values, 50 for a spectrum); default: the left end */
  fillFrom?: number
  /** the saved value: a faint marker on the track while the current one differs */
  was?: number
}) {
  const span = max - min
  const f = span > 0 ? Math.min(1, Math.max(0, (value - min) / span)) : 0
  const f0 = fillFrom !== undefined && span > 0 ? Math.min(1, Math.max(0, (fillFrom - min) / span)) : 0
  const lo = Math.min(f0, f)
  const hi = Math.max(f0, f)
  return (
    <div className={cn('relative h-5 min-w-0 flex-1', disabled && 'opacity-50')}>
      <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 bg-foreground/15" />
      <div
        className="absolute top-1/2 h-1.5 -translate-y-1/2"
        style={{ left: pos(lo), right: `calc(100% - ${pos(hi)})`, background: color }}
      />
      <div className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-border" style={{ left: pos(fillFrom !== undefined ? f0 : 0.5) }} aria-hidden="true" />
      {was !== undefined && was !== value && span > 0 && (
        <div
          className="pointer-events-none absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-foreground/45"
          style={{ left: pos(Math.min(1, Math.max(0, (was - min) / span))) }}
          aria-hidden="true"
          data-was={was}
        />
      )}
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className={cn(
          'peer absolute inset-0 z-10 m-0 h-full w-full appearance-none bg-transparent opacity-0',
          disabled ? 'cursor-not-allowed' : 'cursor-pointer',
          '[&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:border-0',
        )}
      />
      <div
        className="pointer-events-none absolute top-1/2 h-4 w-3 -translate-x-1/2 -translate-y-1/2 bg-foreground/80 [clip-path:polygon(50%_0,100%_50%,50%_100%,0_50%)] peer-focus-visible:bg-primary"
        style={{ left: pos(f) }}
        aria-hidden="true"
      />
    </div>
  )
}
