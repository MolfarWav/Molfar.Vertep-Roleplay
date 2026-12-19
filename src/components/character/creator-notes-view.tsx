import { useState } from 'react'
import { CaretDown, CaretRight } from '@phosphor-icons/react'
import { Markdown } from '@/components/markdown'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/use-t'

const HIDDEN_KEY = 'rp.creatorNotesHidden'

/** Cards whose creator notes the user folded away (they may hold spoilers): kept per card on this device. */
function hiddenSet(): Set<string> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]')
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
  } catch { return new Set() }
}
function saveHidden(id: string, hidden: boolean) {
  const s = hiddenSet()
  if (hidden) s.add(id)
  else s.delete(id)
  try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...s].slice(-500))) } catch { /* private mode: not kept */ }
}

/** The creator's notes as the card's author wrote them: Markdown, safe HTML and the author's CSS. The CSS is
 *  rewritten under this panel's own selector and filtered like a message's (lib/scope-css + lib/safe-style: no
 *  scripts, no fixed boxes, no viewport sizes), so it cannot restyle the app. Card v3 notes in other languages
 *  (`creator_notes_multilingual`) get a language row. Shown first when a card opens; foldable per card. */
export function CreatorNotesView({ id, notes, multilingual, creator }: {
  id: string
  notes: string
  multilingual?: Record<string, string>
  creator?: string
}) {
  const t = useT()
  const langs = Object.entries(multilingual ?? {}).filter(([, v]) => v.trim())
  const [lang, setLang] = useState<string>('')
  const [hidden, setHidden] = useState(() => hiddenSet().has(id))
  const shown = (lang && multilingual?.[lang]) || notes || langs[0]?.[1] || ''
  if (!shown.trim()) return null
  const toggle = () => { saveHidden(id, !hidden); setHidden(!hidden) }
  return (
    <section className="rounded-lg border border-border bg-muted/30 p-3" data-guide="card-creator-notes">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" className="-ml-2 gap-1 font-heading max-md:h-10" onClick={toggle} aria-expanded={!hidden}>
          {hidden ? <CaretRight className="size-4" aria-hidden="true" /> : <CaretDown className="size-4" aria-hidden="true" />}
          {t('ce.creatorNotes')}
        </Button>
        {creator?.trim() && <span className="text-xs text-muted-foreground">{t('ce.byCreator', { name: creator.trim() })}</span>}
        {!hidden && langs.length > 0 && (
          <div className="ml-auto flex flex-wrap gap-1" role="group" aria-label={t('ce.notesLanguage')}>
            {notes.trim() && (
              <Button variant={lang === '' ? 'secondary' : 'ghost'} size="sm" className="h-7 px-2 text-xs max-md:h-10" onClick={() => setLang('')}>{t('ce.notesMain')}</Button>
            )}
            {langs.map(([code]) => (
              <Button key={code} variant={lang === code || (!lang && !notes.trim() && code === langs[0][0]) ? 'secondary' : 'ghost'} size="sm" className="h-7 px-2 text-xs uppercase max-md:h-10" onClick={() => setLang(code)}>{code}</Button>
            ))}
          </div>
        )}
      </div>
      {!hidden && (
        <div data-creator-notes={id} className="mt-2 max-h-[60vh] overflow-auto [contain:content]">
          <Markdown content={shown} scope={`[data-creator-notes="${CSS.escape(id)}"]`} />
        </div>
      )}
    </section>
  )
}
