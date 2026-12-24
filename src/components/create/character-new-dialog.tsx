import { useRef, useState } from 'react'
import { Lightbulb, PencilSimple, ArrowSquareIn } from '@phosphor-icons/react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CharacterCreator } from '@/components/create/character-creator'
import { SHEET, SourceTile } from '@/components/create/source-tile'
import { useT } from '@/hooks/use-t'
import { importCardFiles } from '@/lib/card-import'
import { useApp } from '@/lib/store'

/** "New character" (#629): the ways to start a character. Opening and closing it writes nothing;
 *  a card is only made when a way is picked, or when the Creator's wizard ("From an idea") saves. */
export function CharacterNewDialog() {
  const t = useT()
  const open = useApp((s) => s.newCharacterOpen)
  const importRef = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<'choose' | 'idea'>('choose')
  const close = () => { useApp.setState({ newCharacterOpen: false }); setMode('choose') }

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

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close() }}>
      <DialogContent className={`${SHEET} flex flex-col ${mode === 'idea' ? 'sm:max-w-3xl' : 'sm:max-w-md'}`} data-testid="character-new-dialog">
        {mode === 'idea' ? <CharacterCreator onBack={() => setMode('choose')} onClose={close} onBlank={writeIt} /> : <>
        <DialogHeader>
          <DialogTitle>{t('characters.new.title')}</DialogTitle>
          <DialogDescription>{t('characters.new.hint')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <SourceTile icon={<Lightbulb className="size-5" aria-hidden="true" />} title={t('characters.new.idea')} hint={t('characters.new.ideaHint')} onClick={() => setMode('idea')} testId="character-new-idea" />
          <SourceTile icon={<PencilSimple className="size-5" aria-hidden="true" />} title={t('characters.new.blank')} hint={t('characters.new.blankHint')} onClick={writeIt} testId="character-new-blank" />
          <SourceTile icon={<ArrowSquareIn className="size-5" aria-hidden="true" />} title={t('characters.new.import')} hint={t('characters.new.importHint')} onClick={() => importRef.current?.click()} testId="character-new-import" />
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
      </DialogContent>
    </Dialog>
  )
}
