import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { ArrowSquareIn, CircleNotch, Lightbulb, PencilSimple, Trash } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CharacterCreator } from '@/components/create/character-creator'
import { SHEET, SourceTile } from '@/components/create/source-tile'
import { useT } from '@/hooks/use-t'
import { importCardFiles } from '@/lib/card-import'
import { draftName, wasPaid, worthKeeping, type CreatorDraft } from '@/lib/creator/draft'
import { DRAFT_TOAST, creatorClosed, useCreator } from '@/lib/creator/wizard'
import { useApp } from '@/lib/store'

/** Where the kept draft stopped, in one line. */
const stoppedAt = (d: CreatorDraft) => (d.written ? 'characters.create.atCard' as const : d.slots.length ? 'characters.create.atConcepts' as const : 'characters.create.atIdea' as const)

/** "New character" (#629): the ways to start a character. Opening and closing it writes nothing; a card is only made when
 *  a way is picked, or when the Creator's wizard ("From an idea") saves. A wizard closed half way keeps its draft, and
 *  the strip on top brings it back. */
export function CharacterNewDialog() {
  const t = useT()
  const open = useApp((s) => s.newCharacterOpen)
  const { view, show, draft, busy, load, fresh, drop } = useCreator()
  const importRef = useRef<HTMLInputElement>(null)
  const [confirm, confirmDialog] = useConfirm()
  useEffect(() => { if (open) { load(); toast.dismiss(DRAFT_TOAST) } }, [open, load])

  const close = () => { useApp.setState({ newCharacterOpen: false }); show('choose') }
  /** closed by the user, not by a way that was picked: a draft in the wizard is kept, and says so */
  const leave = () => { const wizard = view === 'idea'; close(); if (wizard) creatorClosed() }

  const writeIt = () => {
    close()
    const app = useApp.getState()
    app.openCharacterOnTab(app.newCharacter(), 'core')
  }

  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return
    close()
    const app = useApp.getState()
    const res = await importCardFiles(files, app.hydrate)
    // one card: open it, the way "Write it myself" opens the blank one; several: show the list
    if (res.characters.length === 1) app.openCharacterOnTab(res.characters[0], 'core')
    else if (res.characters.length > 1) { app.openCharacter(null); app.navigate('characters') }
  }

  const kept = worthKeeping(draft) ? draft : null
  const discard = async () => {
    if (await confirm({ title: t('characters.create.discardTitle'), ...(wasPaid(draft) ? { description: t('characters.create.discardBody') } : {}), actionLabel: t('characters.create.discard') })) drop()
  }
  const fromIdea = async () => {
    // only words so far: they are where the user wants to be
    if (kept && !wasPaid(kept)) { show('idea'); return }
    if (wasPaid(draft) && !await confirm({ title: t('characters.create.startOverTitle'), description: t('characters.create.discardBody'), actionLabel: t('characters.create.startOver') })) return
    fresh()
    show('idea')
  }
  const name = kept ? draftName(kept) : ''

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) leave() }}>
      <DialogContent className={view === 'idea'
        ? 'flex h-[min(54rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 max-md:inset-0 max-md:h-dvh max-md:max-h-dvh max-md:max-w-full max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none sm:max-w-3xl lg:max-w-5xl'
        : `${SHEET} flex flex-col sm:max-w-lg`} data-testid="character-new-dialog">
        {view === 'idea' && draft ? <CharacterCreator onBack={() => show('choose')} onClose={close} onBlank={writeIt} /> : <>
        <DialogHeader>
          <DialogTitle>{t('characters.new.title')}</DialogTitle>
          <DialogDescription>{t('characters.new.hint')}</DialogDescription>
        </DialogHeader>
        {kept && (
          <section aria-label={t('characters.create.unfinishedPlain')} className="flex flex-col gap-3 rounded-xl border border-cta/40 bg-cta/10 p-3" data-testid="creator-unfinished">
            <div className="flex items-center gap-3">
              {busy !== null && <CircleNotch className="size-5 shrink-0 animate-spin" aria-hidden="true" />}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{name ? t('characters.create.unfinished', { name }) : t('characters.create.unfinishedPlain')}</p>
                <p className="text-xs text-muted-foreground">{busy !== null ? t('characters.create.keptRunning') : t(stoppedAt(kept))}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button className="h-11 flex-1" onClick={() => show('idea')} data-testid="creator-continue">{t('characters.create.continue')}</Button>
              <Button variant="outline" className="h-11" onClick={() => void discard()} data-testid="creator-discard"><Trash className="size-4" aria-hidden="true" />{t('characters.create.discard')}</Button>
            </div>
          </section>
        )}
        <section className="grid gap-2" aria-labelledby="new-character-model">
          <h3 id="new-character-model" className="text-xs font-semibold text-muted-foreground">{t('characters.create.modelGroup')}</h3>
          <SourceTile icon={<Lightbulb className="size-5" aria-hidden="true" />} title={t('characters.new.idea')} hint={t('characters.new.ideaHint')} cost={t('characters.create.costFrom')} onClick={() => void fromIdea()} testId="character-new-idea" />
        </section>
        <section className="grid gap-2" aria-labelledby="new-character-plain">
          <h3 id="new-character-plain" className="text-xs font-semibold text-muted-foreground">{t('characters.create.plainGroup')}</h3>
          <SourceTile icon={<PencilSimple className="size-5" aria-hidden="true" />} title={t('characters.new.blank')} hint={t('characters.new.blankHint')} cost={t('characters.create.costNone')} onClick={writeIt} testId="character-new-blank" />
          <SourceTile icon={<ArrowSquareIn className="size-5" aria-hidden="true" />} title={t('characters.new.import')} hint={t('characters.new.importHint')} cost={t('characters.create.costNone')} onClick={() => importRef.current?.click()} testId="character-new-import" />
        </section>
        <input
          ref={importRef}
          type="file"
          accept=".png,.json"
          multiple
          className="sr-only"
          aria-label={t('characters.new.import')}
          onChange={(e) => { void importFiles(e.target.files); e.target.value = '' }}
        />
        </>}
        {confirmDialog}
      </DialogContent>
    </Dialog>
  )
}
