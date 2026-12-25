import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { answersOf, type PersonaAnswers } from '@/lib/profile'
import type { Persona } from '@/lib/types'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'

type Key = keyof PersonaAnswers

/** Five questions (and one private note) that write the persona's description.
 *  Every answer is optional; nothing is sent to a model. */
const QUESTIONS: { titleKey: MsgKey; hintKey?: MsgKey; fields: { key: Key; labelKey: MsgKey; area?: boolean; placeholderKey?: MsgKey }[] }[] = [
  { titleKey: 'u.personaQuestionnaire.q1Title' as const, fields: [
    { key: 'first', labelKey: 'u.personaQuestionnaire.firstName' as const }, { key: 'family', labelKey: 'u.personaQuestionnaire.familyName' as const },
    { key: 'nicknames', labelKey: 'u.personaQuestionnaire.nicknames' as const, placeholderKey: 'u.personaQuestionnaire.commaSeparated' as const },
  ] },
  { titleKey: 'u.personaQuestionnaire.q2Title' as const, fields: [
    { key: 'age', labelKey: 'u.personaQuestionnaire.age' as const }, { key: 'gender', labelKey: 'u.personaQuestionnaire.gender' as const }, { key: 'pronouns', labelKey: 'u.personaQuestionnaire.pronouns' as const, placeholderKey: 'u.personaQuestionnaire.pronounsPlaceholder' as const },
  ] },
  { titleKey: 'u.personaQuestionnaire.q3Title' as const, hintKey: 'u.personaQuestionnaire.q3Hint' as const, fields: [
    { key: 'hair', labelKey: 'u.personaQuestionnaire.hair' as const }, { key: 'eyes', labelKey: 'u.personaQuestionnaire.eyes' as const }, { key: 'body', labelKey: 'u.personaQuestionnaire.buildAndHeight' as const }, { key: 'attire', labelKey: 'u.personaQuestionnaire.usualClothes' as const },
  ] },
  { titleKey: 'u.personaQuestionnaire.q4Title' as const, fields: [
    { key: 'traits', labelKey: 'u.personaQuestionnaire.threeWords' as const, placeholderKey: 'u.personaQuestionnaire.threeWordsPlaceholder' as const }, { key: 'flaws', labelKey: 'u.personaQuestionnaire.aFlaw' as const, placeholderKey: 'u.personaQuestionnaire.aFlawPlaceholder' as const },
  ] },
  { titleKey: 'u.personaQuestionnaire.q5Title' as const, fields: [
    { key: 'occupation', labelKey: 'u.personaQuestionnaire.occupation' as const },
    { key: 'summary', labelKey: 'u.personaQuestionnaire.yourStory' as const, area: true },
  ] },
  { titleKey: 'u.personaQuestionnaire.privateTitle' as const, hintKey: 'u.personaQuestionnaire.privateHint' as const, fields: [
    { key: 'wants', labelKey: 'u.personaQuestionnaire.privateNote' as const, area: true },
  ] },
]

export function PersonaQuestionnaire({ persona, open, onOpenChange, onSave }: {
  persona: Persona
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: (answers: PersonaAnswers) => void
}) {
  const t = useT()
  const [a, setA] = useState<PersonaAnswers>(() => answersOf(persona))
  // a fresh copy of the persona's answers each time the dialog opens
  useEffect(() => { if (open) setA(answersOf(persona)) }, [open, persona.id])
  // focus the first answer: the default (the first button) is Cancel at the bottom, which scrolled the dialog there
  const firstRef = useRef<HTMLInputElement>(null)
  const set = (key: Key, v: string) => setA((prev) => ({ ...prev, [key]: v }))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" initialFocus={firstRef}>
        <DialogHeader><DialogTitle>{t('u.personaQuestionnaire.title')}</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground">{t('u.personaQuestionnaire.hint')}</p>
        <div className="flex flex-col gap-4">
          {QUESTIONS.map((q) => (
            <fieldset key={q.titleKey} className="flex flex-col gap-2 rounded-lg border border-border p-3">
              <legend className="px-1 text-sm font-medium">{t(q.titleKey)}</legend>
              {q.hintKey && <p className="text-xs text-muted-foreground">{t(q.hintKey)}</p>}
              <div className="grid gap-2 sm:grid-cols-2">
                {q.fields.map((f) => (
                  <div key={f.key} className={f.area ? 'flex flex-col gap-1 sm:col-span-2' : 'flex flex-col gap-1'}>
                    <Label className="text-xs">{t(f.labelKey)}</Label>
                    {f.area
                      ? <Textarea rows={3} value={a[f.key]} placeholder={f.placeholderKey ? t(f.placeholderKey) : undefined} onChange={(e) => set(f.key, e.target.value)} aria-label={t(f.labelKey)} className="text-sm" />
                      : <Input ref={f.key === 'first' ? firstRef : undefined} value={a[f.key]} placeholder={f.placeholderKey ? t(f.placeholderKey) : undefined} onChange={(e) => set(f.key, e.target.value)} aria-label={t(f.labelKey)} />}
                  </div>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>{t('u.personaQuestionnaire.cancel')}</Button>
          <Button size="sm" onClick={() => onSave(a)}>{t('u.personaQuestionnaire.writeMyPersona')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
