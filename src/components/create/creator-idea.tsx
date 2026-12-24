// The first step of the New character wizard (#629): what the character is made from (a few words, the user's own text or a
// picture), what must stay exactly as it is, and which models are asked.

import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { CircleNotch, Eye, FileText, Image as ImageIcon, LockSimple } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { TONES } from '@/components/ui/tone'
import { Face, Opt, PinChip, SMALL, type Key } from '@/components/create/creator-parts'
import { ModelPicker } from '@/components/settings/model-picker'
import { useT } from '@/hooks/use-t'
import { NOTES_MAX, type CreatorDraft } from '@/lib/creator/draft'
import { addPin } from '@/lib/creator/pins'
import { useCreator } from '@/lib/creator/wizard'
import { fetchVisionModel } from '@/lib/engine'
import { useApp } from '@/lib/store'
import { cn } from '@/lib/utils'

const IDEA_MAX = 1500
const WISH_MAX = 300
const PINS_MAX = 12
const EXAMPLES = ['characters.create.example1', 'characters.create.example2', 'characters.create.example3'] as const

/** What a drop onto an area gives: files, or a text that was dragged. */
function useDrop(onFile: (f: File) => void, onText?: (s: string) => void) {
  const [over, setOver] = useState(false)
  return {
    over,
    drop: {
      onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(true) },
      onDragLeave: () => setOver(false),
      onDrop: (e: DragEvent) => {
        setOver(false)
        const f = e.dataTransfer.files[0]
        if (f) { e.preventDefault(); onFile(f) } else if (onText) { const s = e.dataTransfer.getData('text/plain'); if (s) { e.preventDefault(); onText(s) } }
      },
    },
  }
}

function FileButton({ accept, onFile, children, className, testId, variant = 'outline' }: { accept: string; onFile: (f: File) => void; children: ReactNode; className?: string; testId: string; variant?: 'outline' | 'tonal' }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button variant={variant} className={cn(SMALL, className)} onClick={() => ref.current?.click()}>{children}</Button>
      <input ref={ref} type="file" accept={accept} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = '' }} data-testid={testId} />
    </>
  )
}

/** A picture to pick or to drop, shown large. Also the Portrait part of the card. */
export function PictureBox({ draft, className, children }: { draft: CreatorDraft; className?: string; children?: ReactNode }) {
  const t = useT()
  const setPicture = useCreator((s) => s.setPicture)
  const { over, drop } = useDrop((f) => { if (f.type.startsWith('image/')) void setPicture(f) })
  return (
    <div {...drop} className={cn('flex flex-col gap-3', className)}>
      <Face at={draft.picked} src={draft.portrait} className={cn('h-75 w-full rounded-xl max-md:h-64', over && 'ring-2 ring-cta')} />
      <div className="flex flex-wrap gap-2">
        <FileButton accept="image/png,image/jpeg,image/webp" onFile={(f) => void setPicture(f)} variant={draft.portrait ? 'outline' : 'tonal'} testId="creator-picture-file"><ImageIcon className="size-4" aria-hidden="true" />{t(draft.portrait ? 'characters.create.pictureOther' : 'characters.create.picturePick')}</FileButton>
        {children}
      </div>
    </div>
  )
}

/** What the picture shows: one call to the Vision model, then the user's words over it. */
function PictureSource({ draft, onModels }: { draft: CreatorDraft; onModels: () => void }) {
  const t = useT()
  const { busy, edit, look } = useCreator()
  const chosen = useApp((s) => s.settings.visionModel)
  const [reads, setReads] = useState(true)
  useEffect(() => { let on = true; void fetchVisionModel().then((ref) => { if (on) setReads(!!ref) }); return () => { on = false } }, [])
  const blind = !chosen && !reads
  const looking = busy === 'look'
  return (
    <div className="grid gap-5 md:grid-cols-[15rem_minmax(0,1fr)]">
      <PictureBox draft={draft} />
      <div className="flex min-w-0 flex-col gap-3">
        <label className="flex flex-1 flex-col gap-1.5">
          <span className="text-sm font-semibold">{t('characters.create.seenTitle')}</span>
          <span className="text-xs text-muted-foreground">{t('characters.create.seenHint')}</span>
          <Textarea value={draft.seen} maxLength={NOTES_MAX} disabled={looking} onChange={(e) => { const seen = e.target.value; edit((d) => ({ ...d, seen })) }} placeholder={t('characters.create.seenPlaceholder')} className="min-h-40 flex-1 text-base md:text-sm" data-testid="creator-seen" />
        </label>
        {blind
          ? <div className="flex flex-col items-start gap-2" data-testid="creator-no-vision"><p className="text-xs text-muted-foreground">{t('characters.create.noVision')}</p><Button variant="outline" className={SMALL} onClick={onModels}>{t('characters.create.openModels')}</Button></div>
          : (
            <Button variant={draft.portrait && !draft.seen.trim() ? 'tonal' : 'outline'} className={cn(SMALL, 'w-fit')} disabled={!draft.portrait || busy !== null} onClick={() => void look()} data-testid="creator-look">
              {looking ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}{t(draft.seen.trim() ? 'characters.create.lookAgain' : 'characters.create.look')}
            </Button>
          )}
      </div>
    </div>
  )
}

function NotesSource({ draft }: { draft: CreatorDraft }) {
  const t = useT()
  const edit = useCreator((s) => s.edit)
  const add = (s: string) => edit((d) => ({ ...d, notes: [d.notes.trim(), s.trim()].filter(Boolean).join('\n\n').slice(0, NOTES_MAX) }))
  const read = (f: File) => { void f.text().then(add) }
  const { over, drop } = useDrop(read, add)
  return (
    <div {...drop} className="flex min-h-0 flex-1 flex-col gap-2">
      <Textarea value={draft.notes} maxLength={NOTES_MAX} onChange={(e) => { const notes = e.target.value; edit((d) => ({ ...d, notes })) }} placeholder={t('characters.create.notesPlaceholder')} aria-label={t('characters.create.notesTitle')} className={cn('min-h-64 flex-1 text-base md:text-sm', over && 'ring-2 ring-cta')} data-testid="creator-notes" />
      <div className="flex flex-wrap items-center gap-3">
        <FileButton accept=".txt,.md,text/plain,text/markdown" onFile={read} testId="creator-notes-file"><FileText className="size-4" aria-hidden="true" />{t('characters.create.notesFile')}</FileButton>
        <span className="text-xs text-muted-foreground tabular-nums">{t('characters.create.notesLength', { n: draft.notes.length, max: NOTES_MAX })}</span>
      </div>
    </div>
  )
}

const HEAD = { idea: 'characters.create.ideaLabel', notes: 'characters.create.notesTitle', picture: 'characters.create.pictureTitle' } as const satisfies Record<string, Key>
const HINT = { idea: 'characters.create.ideaHint', notes: 'characters.create.notesHint', picture: 'characters.create.pictureHint' } as const satisfies Record<string, Key>

export function IdeaStep({ draft, pinDraft, onDraft, onModels }: { draft: CreatorDraft; pinDraft: string; onDraft: (v: string) => void; onModels: () => void }) {
  const t = useT()
  const { edit, models, setModels } = useCreator()
  const pin = () => { edit((d) => ({ ...d, pins: addPin(d.pins, pinDraft) })); onDraft('') }
  const idea = (rows: number, placeholder: Key, className?: string) => (
    <Textarea value={draft.idea} maxLength={IDEA_MAX} onChange={(e) => { const v = e.target.value; edit((d) => ({ ...d, idea: v })) }} rows={rows} placeholder={t(placeholder)} aria-label={t('characters.create.ideaLabel')} className={cn('text-base md:text-sm', className)} data-testid="creator-idea" />
  )
  return (
    <div className="flex min-h-full flex-col md:grid md:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-4 p-4 md:p-5">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-2xl leading-tight">{t(HEAD[draft.source])}</h2>
          <p className="text-base text-muted-foreground">{t(HINT[draft.source])}</p>
        </div>
        {draft.source === 'idea' ? idea(8, 'characters.create.ideaPlaceholder', 'min-h-40 md:max-h-72 md:flex-1') : draft.source === 'notes' ? <NotesSource draft={draft} /> : <PictureSource draft={draft} onModels={onModels} />}
        {draft.source === 'picture' && (
          <label className="flex flex-col gap-1.5"><span className="text-sm font-semibold">{t('characters.create.alsoIdea')}</span>{idea(2, 'characters.create.alsoIdeaPlaceholder')}</label>
        )}
        {draft.source === 'idea' && !draft.idea.trim() && (
          <div className="flex flex-col items-start gap-1.5">
            <p className="text-xs font-semibold text-muted-foreground">{t('characters.create.examples')}</p>
            {EXAMPLES.map((k) => <Opt key={k} on={false} onClick={() => edit((d) => ({ ...d, idea: t(k) }))}>{t(k)}</Opt>)}
          </div>
        )}
      </div>
      <aside className="flex flex-col gap-5 border-border bg-card p-4 max-md:border-t md:border-l">
        <section className="flex flex-col gap-2" aria-labelledby="creator-pins-title">
          <div>
            <h3 id="creator-pins-title" className="flex items-center gap-1.5 text-sm font-semibold"><LockSimple className={cn('size-4', TONES.sky.ink)} aria-hidden="true" />{t('characters.create.pinsTitle')}</h3>
            <p className="text-xs text-muted-foreground">{t('characters.create.pinsHint')}</p>
          </div>
          <div className="flex gap-2">
            <Input value={pinDraft} maxLength={120} onChange={(e) => onDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); pin() } }} placeholder={t('characters.create.pinPlaceholder')} aria-label={t('characters.create.pinsTitle')} className="h-9 text-base max-md:h-11 md:text-sm" data-testid="creator-pin-input" />
            <Button variant="outline" className={SMALL} disabled={!pinDraft.trim() || draft.pins.length >= PINS_MAX} onClick={pin}>{t('characters.create.pinAdd')}</Button>
          </div>
          {draft.pins.length > 0 && <div className="flex flex-wrap gap-1.5" data-testid="creator-pins">{draft.pins.map((p) => <PinChip key={p} fact={p} onRemove={() => edit((d) => ({ ...d, pins: d.pins.filter((x) => x !== p) }))} />)}</div>}
        </section>
        <label className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t('characters.create.wishTitle')}</span>
          <Textarea value={draft.wish} maxLength={WISH_MAX} onChange={(e) => { const wish = e.target.value; edit((d) => ({ ...d, wish })) }} rows={2} placeholder={t('characters.create.wishPlaceholder')} className="text-base md:text-sm" />
        </label>
        <section className="flex flex-col gap-2" aria-labelledby="creator-models-title">
          <div>
            <h3 id="creator-models-title" className="text-sm font-semibold">{t('characters.create.modelsTitle')}</h3>
            <p className="text-xs text-muted-foreground">{t('characters.create.modelsHint')}</p>
          </div>
          <span className="text-xs">{t('characters.create.modelIdeas')}</span>
          <ModelPicker value={models.ideas} onChange={(v) => setModels({ ...models, ideas: v })} allowChatDefault chatDefaultLabel={t('characters.create.modelDefault')} ariaLabel={t('characters.create.modelIdeas')} />
          <span className="text-xs">{t('characters.create.modelWriting')}</span>
          <ModelPicker value={models.writing} onChange={(v) => setModels({ ...models, writing: v })} allowChatDefault chatDefaultLabel={t('characters.create.modelDefault')} ariaLabel={t('characters.create.modelWriting')} />
        </section>
      </aside>
    </div>
  )
}
