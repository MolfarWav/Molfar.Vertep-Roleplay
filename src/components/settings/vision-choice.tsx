import { useEffect, useState } from 'react'
import { Eye } from '@phosphor-icons/react'
import { useApp } from '@/lib/store'
import { resolveLanguage } from '@/lib/i18n'
import { fetchVisionModel } from '@/lib/engine'

export function VisionChoice() {
  const lang = useApp(s => resolveLanguage(s.settings.language))
  const value = useApp(s => s.settings.visionModel ?? '')
  const update = useApp(s => s.updateSettings)
  const models = useApp(s => s.models).filter(m => m.images === true)
  const [automatic, setAutomatic] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void fetchVisionModel().then(ref => { if (live) setAutomatic(ref) })
    return () => { live = false }
  }, [])
  const uk = lang === 'uk'
  const title = uk ? 'Розпізнавання зображень' : 'Image recognition'
  const unknown = value && !models.some(m => m.ref === value)
  const auto = uk ? 'Автоматично' : 'Automatic'
  return <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4" data-testid="models-hub-vision">
    <div className="flex min-w-0 items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-sky-600 dark:text-sky-400"><Eye className="size-5" weight="duotone" aria-hidden /></span>
      <div className="min-w-0">
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{uk ? 'Читає портрети й дає назви фонам. Власний вибір на картці має пріоритет.' : 'Reads portraits and names backgrounds. Individual card choices take priority.'}</p>
        {!models.length && !automatic && <p className="mt-1 text-xs text-muted-foreground">{uk ? 'Підключіть модель, що читає зображення.' : 'Connect a model that can read images.'}</p>}
      </div>
    </div>
    <select aria-label={title} className="h-10 w-full min-w-0 truncate rounded-lg border border-input bg-background px-2 text-sm" value={value} onChange={e => update({ visionModel: e.target.value })}>
      <option value="">{auto}{automatic ? ' · ' + automatic : ''}</option>
      {unknown && <option value={value} disabled>{uk ? 'Недоступна' : 'Unavailable'} · {auto}</option>}
      {models.map(m => <option key={m.ref} value={m.ref}>{m.provider} · {m.id}</option>)}
    </select>
  </section>
}
