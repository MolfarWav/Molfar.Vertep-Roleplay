import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useT } from '@/hooks/use-t'
import { ownBookOnlyFor } from '@/lib/lore-usage'
import { useApp } from '@/lib/store'

/** Asks before a card or a group is deleted: from the Characters list and from the card editor. A book that belongs only to
 *  this card goes with it unless the user says no. `id` null = closed. */
export function DeleteCardDialog({ id, onClose, onDeleted }: { id: string | null; onClose: () => void; onDeleted?: () => void }) {
  const t = useT()
  const characters = useApp((s) => s.characters)
  const lorebooks = useApp((s) => s.lorebooks)
  const deleteCharacter = useApp((s) => s.deleteCharacter)
  const [alsoBook, setAlsoBook] = useState(true)
  useEffect(() => { if (id) setAlsoBook(true) }, [id])
  const card = id ? characters.find((c) => c.id === id) : undefined
  const isGroup = !!card?.isGroup
  const own = id ? lorebooks.find((b) => b.id === ownBookOnlyFor(characters, id)) : undefined
  const shared = !own && !!card?.embeddedLorebookId && lorebooks.some((b) => b.id === card.embeddedLorebookId)
  const remove = () => {
    if (!id) return
    deleteCharacter(id, { withBook: !!own && alsoBook })
    onClose()
    toast.success(isGroup ? t('u.deleteCardDialog.groupDeleted') : t('u.deleteCardDialog.characterDeleted'))
    onDeleted?.()
  }
  return (
    <AlertDialog open={!!id} onOpenChange={(o) => { if (!o) onClose() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{isGroup ? t('u.deleteCardDialog.deleteGroupTitle') : t('u.deleteCardDialog.deleteCharacterTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{isGroup
            ? t('u.deleteCardDialog.groupDescription')
            : t('u.deleteCardDialog.characterDescription')}</AlertDialogDescription>
          {own && (
            <label className="mt-2 flex items-start gap-2 text-sm text-foreground">
              <input type="checkbox" className="mt-0.5 size-4 accent-cta" checked={alsoBook} onChange={(e) => setAlsoBook(e.target.checked)} />
              <span>{t('lore.del.alsoBook', { name: own.name })}</span>
            </label>
          )}
          {shared && <p className="mt-2 text-xs text-muted-foreground">{t('lore.del.sharedNote')}</p>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('u.deleteCardDialog.cancel')}</AlertDialogCancel>
          <AlertDialogAction onClick={remove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{t('u.deleteCardDialog.delete')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
