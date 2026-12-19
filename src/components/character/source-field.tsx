import { useEffect, useState } from 'react'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/hooks/use-t'

const isLink = (s: string) => /^https?:\/\/\S+$/i.test(s)

/** Card v3 `source`: where the card came from, one entry per line (a link or an id). An import from a link adds
 *  that link by itself. The links open in a new tab. */
export function SourceField({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const t = useT()
  // the text is the user's while they type (an empty line must not vanish under the cursor); saved on leaving
  const [text, setText] = useState(value.join('\n'))
  useEffect(() => { setText(value.join('\n')) }, [value.join('\n')]) // eslint-disable-line react-hooks/exhaustive-deps
  const commit = () => {
    const next = text.split('\n').map((x) => x.trim()).filter(Boolean)
    if (next.join('\n') !== value.join('\n')) onChange(next)
  }
  const links = value.filter(isLink)
  return (
    <div className="col-span-2 flex flex-col gap-1" data-guide="card-source">
      <Label className="text-xs" htmlFor="ce-source">{t('ce.source')}</Label>
      <Textarea id="ce-source" rows={2} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} className="font-mono text-xs" />
      <p className="text-xs text-muted-foreground">{t('ce.sourceHint')}</p>
      {links.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-xs">
          {links.map((l) => (
            <li key={l} className="truncate"><a href={l} target="_blank" rel="noopener noreferrer" className="text-primary underline">{l}</a></li>
          ))}
        </ul>
      )}
    </div>
  )
}
