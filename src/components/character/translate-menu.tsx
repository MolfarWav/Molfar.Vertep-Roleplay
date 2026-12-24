import { useEffect, useState } from 'react'
import { Translate, ArrowCounterClockwise } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useConfirm } from '@/components/ui/confirm'
import { useApp } from '@/lib/store'
import { TRANSLATE_LANGUAGES, loadTranslateTo, saveTranslateTo, restoreOriginal } from '@/lib/card-translate'
import { previewTranslation, isTranslating, usePendingTranslations } from '@/lib/card-translate-store'
import { installTranslationToasts } from '@/lib/card-translate-toast'
import { resolveLanguage } from '@/lib/i18n'
import { useT } from '@/hooks/use-t'
import type { Character } from '@/lib/types'

/** Translate an installed card into the Store's language, or put the original
 *  texts back. It works on the saved card (the editor blocks it while it holds unsaved
 *  changes); a field edited while it runs is left as the user wrote it. */
installTranslationToasts()

export function useCardTranslate(c: Character) {
  const appLanguage = useApp((s) => s.settings.language)
  const waiting = usePendingTranslations((s) => !!s.byId[c.id])
  const translation = useApp((s) => s.settings.translation)
  const updateCharacter = useApp((s) => s.updateCharacter)
  const [target, setTarget] = useState(() => loadTranslateTo(resolveLanguage(appLanguage) === 'uk' ? 'Ukrainian' : 'English'))
  useEffect(() => { saveTranslateTo(target) }, [target])
  const [busy, setBusy] = useState(isTranslating(c.id))
  const locked = busy || waiting
  const [confirm, confirmDialog] = useConfirm()
  const record = restoreOriginal(c)

  const run = async () => {
    setBusy(true)
    try {
      await previewTranslation(c.id, c.name, { target, translation })
    } finally {
      setBusy(false)
    }
  }

  const restore = async () => {
    if (!record) return
    const ok = await confirm({
      title: 'Restore the original texts?',
      description: `The translation${record.target ? ` to ${record.target}` : ''} is replaced by the texts the card came with. The lorebook stays as it is: its originals are not stored (translated keys were added next to the original ones, so they still work).`,
      actionLabel: 'Restore',
      destructive: false,
    })
    if (!ok) return
    const again = restoreOriginal(useApp.getState().characters.find((x) => x.id === c.id) ?? c)
    if (!again) return
    updateCharacter(c.id, again.patch)
    toast.success(`${c.name}: original texts restored`)
  }

  return { target, setTarget, busy, locked, waiting, canRestore: !!record, run, restore, confirmDialog }
}

/** What the Translate tile of the card's Actions opens: the language, the start, and the way back to the originals.
 *  `blocked`: the editor holds unsaved changes, and the translation works on the saved card. `onDone` closes the popup. */
export function TranslateForm({ tr, blocked, onDone }: { tr: ReturnType<typeof useCardTranslate>; blocked: boolean; onDone: () => void }) {
  const t = useT()
  return (
        <div className="flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">
            Translates the card's texts and its embedded lorebook with the app's translator
            (Tools, Translation). The originals are kept in the card.
          </p>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Translate to</span>
            <Select value={tr.target} onValueChange={(v) => { if (v) tr.setTarget(String(v)) }}>
              <SelectTrigger className="h-9 text-sm max-md:h-10" aria-label="Translate to">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRANSLATE_LANGUAGES.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
          <Button className="gap-1.5 max-md:h-10" disabled={tr.locked || blocked} onClick={() => { onDone(); void tr.run() }}>
            <Translate className="size-4" aria-hidden="true" />{t('tr.button')}
          </Button>
          {blocked && <p className="text-xs text-amber-700 dark:text-amber-300">{t('cd.translateNeedsSave')}</p>}
          {tr.waiting && <p className="text-xs text-muted-foreground">{t('tr.waiting')}</p>}
          {tr.canRestore && (
            <Button variant="outline" className="gap-1.5 max-md:h-10" disabled={tr.locked || blocked} onClick={() => { onDone(); void tr.restore() }}>
              <ArrowCounterClockwise className="size-4" aria-hidden="true" />Restore original
            </Button>
          )}
        </div>
  )
}
