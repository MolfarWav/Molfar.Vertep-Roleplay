// Marks a field the draft changed: an amber edge on its box and the word "changed" beside its label. The editor gives the
// set of changed rows (the same ones the save bar lists); a field asks for itself by the row's id.

import { createContext, useContext, type CSSProperties, type ReactNode } from 'react'
import { useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'

export const ChangedFields = createContext<ReadonlySet<string>>(new Set())
export const useChanged = (id: string) => useContext(ChangedFields).has(id)

/** For a box that stands alone (the persona's name in the header). */
export const CHANGED_BOX = 'border-amber-500 shadow-[inset_3px_0_0_0_var(--color-amber-500)]'

export function Marked({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const t = useT()
  const on = useChanged(id)
  return (
    <div
      data-changed={on ? id : undefined}
      style={on ? { '--changed': JSON.stringify(t('cd.changed')) } as CSSProperties : undefined}
      className={cn(
        'min-w-0', className,
        on && '[&_:is(input,textarea)]:border-amber-500 [&_:is(input,textarea)]:shadow-[inset_3px_0_0_0_var(--color-amber-500)] [&_label]:after:ml-1.5 [&_label]:after:font-medium [&_label]:after:text-amber-700 [&_label]:after:content-(--changed) dark:[&_label]:after:text-amber-300',
      )}
    >
      {children}
    </div>
  )
}

/** The word alone, for a control without a text box of its own (tags, a switch, a colour). */
export function ChangedWord({ id }: { id: string }) {
  const t = useT()
  return useChanged(id) ? <span data-changed={id} className="text-xs font-medium text-amber-700 dark:text-amber-300">{t('cd.changed')}</span> : null
}
