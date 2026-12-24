import { useEffect, useState } from 'react'
import { Eye } from '@phosphor-icons/react'
import { useApp } from '@/lib/store'
import { useT } from '@/hooks/use-t'
import { fetchVisionModel } from '@/lib/engine'
import { SearchSelect } from '@/components/ui/search-select'

export function VisionChoice() {
  const value = useApp(s => s.settings.visionModel ?? '')
  const update = useApp(s => s.updateSettings)
  const models = useApp(s => s.models).filter(m => m.images === true)
  // undefined = not read yet
  const [automatic, setAutomatic] = useState<string | null | undefined>(undefined)
  const t = useT()
  useEffect(() => {
    let live = true
    void fetchVisionModel().then(ref => { if (live) setAutomatic(ref) })
    return () => { live = false }
  }, [])
  const title = t('mh.vision')
  const unknown = value && !models.some(m => m.ref === value)
  const auto = t('mh.auto')
  return <section className="flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4" data-testid="models-hub-vision">
    <div className="flex min-w-0 items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-sky-600 dark:text-sky-400"><Eye className="size-5" weight="duotone" aria-hidden /></span>
      <div className="min-w-0">
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t('mh.visionDesc')}</p>
        {!value && automatic !== undefined && <p className={`mt-1 break-all text-xs ${automatic ? 'text-muted-foreground' : 'text-destructive'}`}>{t('mh.now', { model: automatic || t('mh.nothingVision') })}</p>}
      </div>
    </div>
    <SearchSelect ariaLabel={title} value={value} onChange={v => update({ visionModel: v })}
      display={unknown ? t('mh.unavailable') + ' · ' + value : undefined}
      options={[{ value: '', label: auto + (automatic ? ' · ' + automatic : '') }, ...models.map(m => ({ value: m.ref, label: m.id, group: m.provider }))]} />
  </section>
}
