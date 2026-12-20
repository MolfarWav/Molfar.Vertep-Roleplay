import { useState, type ReactNode } from 'react'
import { CaretDown, Check, X } from '@phosphor-icons/react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { matchOptions } from '@/components/ui/search-select'
import { useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'

export interface PickerOption {
  value: string
  label: string
  /** A small portrait beside the name. */
  avatar?: string
  /** How many things this option holds (chats, cards), shown on the right. */
  count?: number
}

/** A filter chip that opens a searchable list: "Character: All ▾". The chosen value gets its own x to clear it.
 *  Same height and shape as the other chips of a filter row; 40 px tall on a phone. */
export function PickerChip({ label, icon, value, allLabel, options, onChange, testId }: {
  label: string
  icon?: ReactNode
  /** The chosen option, or null for all. */
  value: string | null
  allLabel: string
  options: PickerOption[]
  onChange: (value: string | null) => void
  testId?: string
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const current = value === null ? undefined : options.find((o) => o.value === value)
  const shown = matchOptions(options, query) as PickerOption[]
  const active = value !== null
  const pickAndClose = (v: string | null) => { onChange(v); setOpen(false) }
  return (
    <span className={cn('flex h-8 max-w-full shrink-0 items-center rounded-full border text-xs max-sm:h-10', active ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground')}>
      <Popover open={open} onOpenChange={(next) => { setOpen(next); setQuery('') }}>
        <PopoverTrigger
          render={
            <button type="button" data-testid={testId} aria-label={`${label}: ${current?.label ?? allLabel}`}
              className={cn('flex h-full min-w-0 items-center gap-1.5 rounded-full pl-2.5 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60', active ? 'pr-1' : 'pr-2')}>
              {icon}
              <span className={cn(active && 'sr-only sm:not-sr-only')}>{label}:</span>
              {current?.avatar && <img src={current.avatar} alt="" className="size-4 shrink-0 rounded-sm object-cover" />}
              <span className={cn('min-w-0 max-w-[9rem] truncate', active ? 'font-medium' : 'text-foreground/85')}>{current?.label ?? allLabel}</span>
              {!active && <CaretDown className="size-3 shrink-0" aria-hidden="true" />}
            </button>
          }
        />
        <PopoverContent align="start" className="w-72 p-0">
          <Command shouldFilter={false}>
            <CommandInput placeholder={t('picker.search')} value={query} onValueChange={setQuery} />
            <CommandList>
              <CommandEmpty>{t('picker.none')}</CommandEmpty>
              <CommandGroup>
                {!query && (
                  <CommandItem value="__all" onSelect={() => pickAndClose(null)}>
                    <span className="min-w-0 flex-1 truncate">{allLabel}</span>
                    {!active && <Check className="size-4 shrink-0" aria-hidden="true" />}
                  </CommandItem>
                )}
                {shown.map((o) => (
                  <CommandItem key={o.value} value={o.value} onSelect={() => pickAndClose(o.value)}>
                    {o.avatar !== undefined && <img src={o.avatar} alt="" className="size-6 shrink-0 rounded-md object-cover" />}
                    <span className="min-w-0 flex-1 truncate" title={o.label}>{o.label}</span>
                    {o.count !== undefined && <span className="shrink-0 tabular-nums text-muted-foreground">{o.count}</span>}
                    {o.value === value && <Check className="size-4 shrink-0" aria-hidden="true" />}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {active && (
        <button type="button" onClick={() => onChange(null)} aria-label={t('picker.clear', { label })}
          className="mr-1 flex size-6 shrink-0 items-center justify-center rounded-full hover:bg-primary/15 max-sm:size-8">
          <X className="size-3" aria-hidden="true" />
        </button>
      )}
    </span>
  )
}
