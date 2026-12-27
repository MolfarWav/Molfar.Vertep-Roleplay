import { useState } from 'react'
import { Plus } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/hooks/use-t'
import { PLACE_NAME_MAX, sceneName, sceneRecord } from '@/lib/place-story'
import type { WorldRecord } from '@/lib/world'
import { TEXT_LIMIT } from '@/lib/world-records'

/**
 * The short form behind "Add this place" (#521): the story stands somewhere the World book has no record of. Two fields, the name
 * filled in from the Dashboard's place line; the rest of a record is edited in the World section. `onAdd` = false when the book refused
 * it, and the form stays open with what was typed.
 */
export function PlaceAddDialog({ scene, open, onOpenChange, onAdd }: {
  scene: string
  open: boolean
  onOpenChange: (v: boolean) => void
  onAdd: (record: Partial<WorldRecord>) => Promise<boolean>
}) {
  const t = useT()
  const [name, setName] = useState(() => sceneName(scene))
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const ready = !!name.trim() && !!text.trim()
  const add = async () => {
    if (!ready || busy) return
    setBusy(true)
    if (await onAdd(sceneRecord(name, text, scene))) onOpenChange(false)
    else setBusy(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="place-add-dialog">
        <DialogHeader>
          <DialogTitle>{t('placeMap.addTitle')}</DialogTitle>
          <DialogDescription>{t('placeMap.addDesc')}</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void add() }}>
          <label className="flex flex-col gap-1 text-sm">
            <span>{t('placeMap.addName')}</span>
            <Input value={name} maxLength={PLACE_NAME_MAX} onChange={(e) => setName(e.target.value)} className="h-10 md:h-9" data-testid="place-add-name" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{t('placeMap.addText')}</span>
            <Textarea value={text} maxLength={TEXT_LIMIT.active} rows={3} placeholder={t('placeMap.addTextPh')} onChange={(e) => setText(e.target.value)} data-testid="place-add-text" />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" className="max-md:h-10" onClick={() => onOpenChange(false)}>{t('placeMap.travelCancel')}</Button>
            <Button type="submit" className="max-md:h-10" disabled={!ready || busy} data-testid="place-add-save">
              <Plus className="size-4" aria-hidden="true" />{t('placeMap.addGo')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
