// What can be done with a persona besides editing it, in one popup of tiles as on a card (character/card-actions.tsx).
// Delete stands last and red, away from the buttons pressed every day.

import { useState, type ReactElement } from 'react'
import { ChartBar, Copy, Export, Trash } from '@phosphor-icons/react'
import { ActionTile } from '@/components/ui/action-tile'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useT } from '@/hooks/use-t'

export function PersonaActions({ trigger, onDuplicate, onExport, onUsage, onDelete }: {
  trigger: ReactElement
  onDuplicate: () => void
  onExport: () => void
  onUsage: () => void
  onDelete: () => void
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const act = (fn: () => void) => () => { setOpen(false); fn() }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger} />
      <PopoverContent align="end" className="w-[26rem] max-w-[calc(100vw-1rem)] p-2" data-testid="persona-actions-popup">
        <div className="grid grid-cols-2 gap-1">
          <ActionTile icon={Copy} tone="emerald" label={t('personas.duplicate')} hint={t('ca.duplicateHint')} onClick={act(onDuplicate)} />
          <ActionTile icon={Export} tone="teal" label={t('personas.export')} hint={t('personas.page.exportHint')} onClick={act(onExport)} />
          <ActionTile icon={ChartBar} tone="amber" label={t('personas.page.usage')} hint={t('personas.page.usageHint')} onClick={act(onUsage)} />
          <ActionTile icon={Trash} tone="neutral" danger label={t('personas.delete')} hint={t('personas.page.deleteHint')} onClick={act(onDelete)} />
        </div>
      </PopoverContent>
    </Popover>
  )
}
