import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { CircleNotch, DownloadSimple, FileText, Image as ImageIcon, Lightbulb, PencilSimple } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { TONES } from '@/components/ui/tone'
import { CharacterCreator } from '@/components/create/character-creator'
import { Face, WINDOW, WindowHead } from '@/components/create/creator-parts'
import { SHEET, WayTile } from '@/components/create/source-tile'
import { useT } from '@/hooks/use-t'
import { importCardFiles } from '@/lib/card-import'
import { draftName, wasPaid, worthKeeping, type CreatorDraft, type CreatorSource } from '@/lib/creator/draft'
import { DRAFT_TOAST, creatorClosed, useCreator } from '@/lib/creator/wizard'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'

/** Where the kept draft stopped, in one line. */
const stoppedAt = (d: CreatorDraft) => (d.written ? 'characters.create.atCard' as const : d.slots.length ? 'characters.create.atConcepts' as const : 'characters.create.atIdea' as const)

/** "New character" (#629): the ways to start a character. Opening and closing it writes nothing; a card is only made when
 *  a way is picked, or when the Creator's wizard (from an idea, from notes, from a picture) saves. A wizard closed half way keeps its draft, and
 *  the strip on top brings it back. */
export function CharacterNewDialog() {
  const t = useT()
  const open = useApp((s) => s.newCharacterOpen)
  const { view, show, draft, busy, load, fresh, drop, edit } = useCreator()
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
  const start = async (source: CreatorSource) => {
    // only words so far: they stay, whichever way is taken with them
    if (kept && !wasPaid(kept)) { edit((d) => ({ ...d, source })); show('idea'); return }
    if (wasPaid(draft) && !await confirm({ title: t('characters.create.startOverTitle'), description: t('characters.create.discardBody'), actionLabel: t('characters.create.startOver') })) return
    fresh()
    edit((d) => ({ ...d, source }))
    show('idea')
  }
  const name = kept ? draftName(kept) : ''

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) leave() }}>
      <DialogContent showCloseButton={false} aria-describedby={undefined} className={cn(WINDOW, view === 'idea'
        ? 'h-[min(51.25rem,calc(100dvh-2rem))] sm:max-w-[min(73.75rem,calc(100%-2rem))] max-md:inset-0 max-md:h-dvh max-md:max-h-dvh max-md:max-w-full max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:border-0'
        : `${SHEET} sm:max-w-[min(56.25rem,calc(100%-2rem))]`)} data-testid="character-new-dialog">
        {view === 'idea' && draft ? <CharacterCreator onBack={() => show('choose')} onClose={close} onBlank={writeIt} /> : <>
        <WindowHead />
        <div className="flex min-h-0 flex-col gap-4.5 overflow-y-auto overscroll-contain p-4.5">
          {kept && (
            <section aria-label={t('characters.create.unfinishedPlain')} className={cn('flex items-center gap-3.5 rounded-xl border px-3.5 py-3 max-md:flex-wrap', TONES.amber.fill)} data-testid="creator-unfinished">
              <Face at={kept.picked} src={kept.portrait} className="h-14 w-11" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{name ? t('characters.create.unfinished', { name }) : t('characters.create.unfinishedPlain')}</p>
                <p className="flex items-center gap-1.5 text-base text-muted-foreground">{busy !== null && <CircleNotch className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />}{busy !== null ? t('characters.create.keptRunning') : t(stoppedAt(kept))}</p>
              </div>
              <div className="flex gap-2 max-md:w-full">
                <Button variant="ghost" className="h-10 max-md:h-11" onClick={() => void discard()} data-testid="creator-discard">{t('characters.create.discard')}</Button>
                <Button variant="outline" className={cn('h-10 border-amber-500 px-4 max-md:h-11 max-md:flex-1 dark:border-amber-500', TONES.amber.ink)} onClick={() => show('idea')} data-testid="creator-continue">{t('characters.create.continue')}</Button>
              </div>
            </section>
          )}
          <section className="flex flex-col gap-2.5" aria-labelledby="new-character-model">
            <h3 id="new-character-model" className="text-xs font-semibold text-muted-foreground">{t('characters.create.modelGroup')}</h3>
            <div className="grid gap-3 md:grid-cols-3">
              <WayTile tone="cta" icon={<Lightbulb className="size-5.5" aria-hidden="true" />} title={t('characters.new.idea')} hint={t('characters.new.ideaHint')} cost={t('characters.create.costFrom')} onClick={() => void start('idea')} testId="character-new-idea" />
              <WayTile tone="emerald" icon={<FileText className="size-5.5" aria-hidden="true" />} title={t('characters.new.notes')} hint={t('characters.new.notesHint')} cost={t('characters.create.costFrom')} onClick={() => void start('notes')} testId="character-new-notes" />
              <WayTile tone="violet" icon={<ImageIcon className="size-5.5" aria-hidden="true" />} title={t('characters.new.picture')} hint={t('characters.new.pictureHint')} cost={t('characters.create.costPicture')} onClick={() => void start('picture')} testId="character-new-picture" />
            </div>
          </section>
          <section className="flex flex-col gap-2.5" aria-labelledby="new-character-plain">
            <h3 id="new-character-plain" className="text-xs font-semibold text-muted-foreground">{t('characters.create.plainGroup')}</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <WayTile tone="neutral" icon={<PencilSimple className="size-5.5" aria-hidden="true" />} title={t('characters.new.blank')} hint={t('characters.new.blankHint')} cost={t('characters.create.costNone')} onClick={writeIt} testId="character-new-blank" />
              <WayTile tone="neutral" icon={<DownloadSimple className="size-5.5" aria-hidden="true" />} title={t('characters.new.import')} hint={t('characters.new.importHint')} cost={t('characters.create.costNone')} onClick={() => importRef.current?.click()} testId="character-new-import" />
            </div>
          </section>
        </div>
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
