// Settings > Data: files that chats deleted before 4.214.0 left behind. The count comes first, the player's press removes them.
import { useCallback, useEffect, useState } from 'react'
import { Broom } from '@phosphor-icons/react'
import { toast } from 'sonner'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/use-t'
import { j } from '@/lib/engine'
import { deleteLeftovers, type Leftovers } from '@/lib/leftovers'
import { formatBytes } from '@/lib/world-backgrounds'

export function LeftoversRow() {
  const t = useT()
  const [found, setFound] = useState<Leftovers | 'failed' | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const look = useCallback(() => j<Leftovers>('/leftovers').then(setFound).catch(() => setFound('failed')), [])
  useEffect(() => { void look() }, [look])
  const some = found && found !== 'failed' && found.files > 0 ? found : null

  const run = async () => {
    setBusy(true)
    try {
      const { removed, left } = await deleteLeftovers(() => j<{ removed: number; left: number }>('/leftovers', { method: 'DELETE' }))
      if (left) toast.error(t('data.leftovers.partly', { n: removed, left }))
      else toast.success(t('data.leftovers.done', { n: removed }))
    } catch (e) {
      toast.error(String((e as Error).message ?? e))
    } finally {
      setBusy(false)
      void look()
    }
  }

  return (
    <>
      <Button variant="outline" className="justify-start gap-2 bg-transparent text-destructive hover:text-destructive" disabled={busy || !some} onClick={() => setOpen(true)}>
        <Broom className="size-4" aria-hidden /> {t('data.leftovers.action')}
      </Button>
      {found && (
        <p className="text-caption text-muted-foreground">
          {found === 'failed' ? t('data.leftovers.failed') : some ? t('data.leftovers.found', { n: some.files, c: some.chats, size: formatBytes(some.bytes) }) : t('data.leftovers.none')}
        </p>
      )}
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('data.leftovers.title')}</AlertDialogTitle>
            <AlertDialogDescription>{some && t('data.leftovers.body', { n: some.files, size: formatBytes(some.bytes) })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('chats.cancel')}</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={() => { setOpen(false); void run() }}>
              {t('data.leftovers.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
