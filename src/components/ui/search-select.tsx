import { useState, type ReactNode } from 'react'
import { CaretDown, Check } from '@phosphor-icons/react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { useApp } from '@/lib/store'
import { resolveLanguage } from '@/lib/i18n'
import { useT } from '@/hooks/use-t'

export interface SearchOption {
  value: string
  label: string
  /** The heading the option sits under; options without one come first. */
  group?: string
}

/** Every word typed must be somewhere in the name or the group, in any order. */
export function matchOptions(options: SearchOption[], query: string): SearchOption[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return words.length ? options.filter((o) => {
    const text = `${o.label} ${o.group ?? ''} ${o.value}`.toLowerCase()
    return words.every((w) => text.includes(w))
  }) : options
}

/** A dropdown of names with a search field on top, for lists too long to read (models). */
export function SearchSelect({ value, options, onChange, ariaLabel, disabled, display }: {
  value: string; options: SearchOption[]; onChange: (v: string) => void; ariaLabel: string; disabled?: boolean
  /** What the closed control shows when the value is not among the options. */
  display?: ReactNode
}) {
  const t = useT()
  const uk = useApp((s) => resolveLanguage(s.settings.language) === 'uk')
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const current = options.find((o) => o.value === value)
  const shown = matchOptions(options, query)
  const groups = [...new Set(shown.map((o) => o.group ?? ''))]
  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); setQuery('') }}>
      <PopoverTrigger
        disabled={disabled}
        render={
          <button type="button" aria-label={`${ariaLabel}: ${current?.label ?? ''}`}
            className="flex min-h-10 w-full min-w-0 items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 py-2 text-left text-sm outline-none transition-colors hover:bg-accent/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50">
            <span className="min-w-0 flex-1 truncate">{current?.label ?? display ?? value}</span>
            <CaretDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        }
      />
      <PopoverContent align="start" className="w-80 p-0">
        <Command shouldFilter={false}>
          <CommandInput placeholder={t('u.searchSelect.searchPlaceholder')} value={query} onValueChange={setQuery} />
          <CommandList>
            <CommandEmpty>{t('u.searchSelect.nothingFound')}</CommandEmpty>
            {groups.map((group) => (
              <CommandGroup key={group} heading={group || undefined}>
                {shown.filter((o) => (o.group ?? '') === group).map((o) => (
                  <CommandItem key={o.value} value={o.value || '__none'} onSelect={() => { onChange(o.value); setOpen(false) }}>
                    <span className="min-w-0 flex-1 truncate" title={o.label}>{o.label}</span>
                    {o.value === value && <Check className="size-4 shrink-0" aria-hidden="true" />}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
