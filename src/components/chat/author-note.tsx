// The author's note window: the text, one plain control for how strongly it is held, and the exact values under a fold.
import { useEffect, useRef, useState } from 'react'
import { Check, CaretRight } from '@phosphor-icons/react'
import { FieldVariantPicker } from '@/components/chat/field-variant-picker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Segmented } from '@/components/ui/setting-row'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/hooks/use-t'
import { holdOf, NOTE_HOLDS, withHold, type AuthorNote } from '@/lib/author-note'
import { useApp } from '@/lib/store'
import { estimateTokens } from '@/lib/tokens'
import type { Character, Chat } from '@/lib/types'

const ROLES = ['system', 'user', 'assistant'] as const

export function AuthorNoteDialog({ chat, character, open, onOpenChange }: { chat: Chat; character: Character; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl" data-testid="author-note">
        <DialogHeader className="p-4 pr-12">
          <DialogTitle>{t('an.title')}</DialogTitle>
        </DialogHeader>
        <AuthorNoteBody key={chat.id} chat={chat} character={character} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

export function AuthorNoteBody({ chat, character, onClose }: { chat: Chat; character: Character; onClose: () => void }) {
  const t = useT()
  const updateChat = useApp((s) => s.updateChat)
  const note = chat.authorNote
  // every change saves itself; the mark says how the newest one went
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  const latest = useRef(0)
  const save = (next: AuthorNote) => {
    const n = ++latest.current
    setState('saving')
    void Promise.resolve(updateChat(chat.id, { authorNote: next })).then((ok) => {
      if (n === latest.current) setState(ok === false ? 'failed' : 'saved')
    })
  }
  const hold = holdOf(note)
  const number = (v: number | readonly number[]) => (Array.isArray(v) ? v[0]! : (v as number))
  const where = note.position === 'before-system'
    ? [t('an.sum.beforeSystem')]
    : note.position === 'after-system'
      ? [t('an.sum.afterSystem')]
      : [
          t('an.sum.depth', { n: note.depth }),
          t(`an.role.${note.role}`),
          note.frequency > 1 ? t('an.sum.everyN', { n: note.frequency }) : t('an.sum.every'),
        ]
  const summary = [...(hold ? [] : [t('an.sum.own')]), ...where].join(' · ')
  const hasVariants = [character.descVariants, character.personalityVariants, character.scenarioVariants].some((v) => v?.length)
  const variants = (
    <div className="flex flex-col gap-2 border-t border-border pt-3">
      <p className="text-sm font-medium">{t('an.variants')}</p>
      <FieldVariantPicker chat={chat} character={character} />
    </div>
  )

  return (
    <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-4">
      <Field>
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="an-text">{t('an.note', { n: estimateTokens(note.text) })}</FieldLabel>
          <span role="status" className={state === 'failed' ? 'text-caption text-destructive' : 'text-caption text-muted-foreground'} data-testid="an-saved">
            {state === 'saved' && <Check className="mr-1 inline size-3.5" aria-hidden="true" />}
            {state === 'idle' ? '' : t(state === 'saving' ? 'an.saving' : state === 'saved' ? 'an.saved' : 'an.saveFailed')}
          </span>
        </div>
        <Textarea id="an-text" rows={5} value={note.text} onChange={(e) => save({ ...note, text: e.target.value })} placeholder={t('an.placeholder')} />
      </Field>

      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">{t('an.hold')}</p>
        <Segmented
          label={t('an.hold')}
          value={hold ?? ''}
          options={NOTE_HOLDS.map((id) => ({ id: id as string, label: t(`an.hold.${id}`) }))}
          onChange={(id) => { const step = NOTE_HOLDS.find((h) => h === id); if (step) save(withHold(note, step)) }}
          className="w-full [&>button]:flex-1"
        />
        <p className="text-caption text-muted-foreground">{t(hold ? `an.hold.${hold}.hint` : 'an.hold.own')}</p>
      </div>

      <details className="group rounded-md border border-border" data-testid="an-fine">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-1.5 text-sm">
          <CaretRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden="true" />
          <span className="shrink-0 font-medium">{t('an.fine')}</span>
          <span className="min-w-0 text-caption text-muted-foreground" data-testid="an-summary">{summary}</span>
        </summary>
        <FieldGroup className="border-t border-border p-3">
          <Field>
            <FieldLabel>{t('an.position')}</FieldLabel>
            <Select value={note.position} onValueChange={(v) => v && save({ ...note, position: v as AuthorNote['position'] })}>
              <SelectTrigger aria-label={t('an.position')} className="max-md:min-h-11"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="before-system">{t('an.position.before')}</SelectItem>
                  <SelectItem value="after-system">{t('an.position.after')}</SelectItem>
                  <SelectItem value="in-chat">{t('an.position.chat')}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
          {note.position === 'in-chat' && (
            <>
              <Field>
                <FieldLabel>{t('an.depth', { n: note.depth })}</FieldLabel>
                <Slider value={[note.depth]} min={0} max={20} step={1} onValueChange={(v) => save({ ...note, depth: number(v) })} />
              </Field>
              <Field>
                <FieldLabel>{t('an.role')}</FieldLabel>
                <Select value={note.role} onValueChange={(v) => v && save({ ...note, role: v as AuthorNote['role'] })}>
                  <SelectTrigger aria-label={t('an.roleAria')} className="max-md:min-h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {ROLES.map((r) => <SelectItem key={r} value={r}>{t(`an.role.${r}`)}</SelectItem>)}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel>{t('an.frequency', { n: note.frequency })}</FieldLabel>
                <Slider value={[note.frequency]} min={1} max={10} step={1} onValueChange={(v) => save({ ...note, frequency: number(v) })} />
              </Field>
            </>
          )}
          <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
            <span>
              {t('an.scan')}
              <span className="block text-caption text-muted-foreground">{t('an.scanHint')}</span>
            </span>
            <Switch checked={note.includeInWIScan} onCheckedChange={(v) => save({ ...note, includeInWIScan: v })} aria-label={t('an.scan')} />
          </label>
          {!hasVariants && variants}
          {character.isGroup && <GroupDepthPrompt character={character} />}
        </FieldGroup>
      </details>

      {hasVariants && variants}

      {!character.isGroup && !!character.depthPrompt?.text.trim() && (
        <p className="text-caption text-muted-foreground" data-testid="an-card">
          {t('an.card.line', { name: character.name })}{' '}
          <Button
            variant="link"
            className="h-auto p-0 text-caption max-md:min-h-10"
            data-testid="an-card-link"
            onClick={() => { onClose(); useApp.getState().openCharacterOnTab(character.id, 'advanced') }}
          >
            {t('an.card.link')}
          </Button>
        </p>
      )}
    </div>
  )
}

/** A group's editor has no field for the depth prompt, so it stays here, saying what it changes. The text is saved when the
 *  field loses focus, like the other texts of a group, and when the window closes under it: Escape gives no blur. */
function GroupDepthPrompt({ character }: { character: Character }) {
  const t = useT()
  const updateCharacter = useApp((s) => s.updateCharacter)
  const prompt = character.depthPrompt
  const [text, setText] = useState(prompt.text)
  const put = (patch: Partial<Character['depthPrompt']>) => updateCharacter(character.id, { depthPrompt: { ...prompt, ...patch } })
  const save = () => { if (text !== prompt.text) put({ text }) }
  const saveRef = useRef(save)
  useEffect(() => { saveRef.current = save })
  useEffect(() => () => saveRef.current(), [])
  return (
    <Field className="border-t border-border pt-3">
      <FieldLabel htmlFor="an-char">{t('an.card.label', { name: character.name })}</FieldLabel>
      <p className="text-caption text-amber-700 dark:text-amber-300">{t('an.card.warn')}</p>
      <Textarea id="an-char" rows={3} value={text} onChange={(e) => setText(e.target.value)} onBlur={save} placeholder={t('an.card.placeholder')} />
      <div className="flex items-center gap-2">
        <span className="text-caption text-muted-foreground">{t('an.card.depth')}</span>
        <Input type="number" min={0} max={20} value={prompt.depth} onChange={(e) => put({ depth: Number(e.target.value) || 0 })} className="h-8 w-16 max-md:h-11" aria-label={t('an.card.depth')} />
        <Select value={prompt.role} onValueChange={(v) => v && put({ role: v as Character['depthPrompt']['role'] })}>
          <SelectTrigger className="h-8 w-32 max-md:min-h-11" aria-label={t('an.card.role')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {ROLES.map((r) => <SelectItem key={r} value={r}>{t(`an.role.${r}`)}</SelectItem>)}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
    </Field>
  )
}
