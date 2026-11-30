// The one model every agent asks when neither the agent nor its role names one (GitHub #509). It lives in
// agents/config.json and until now had no field in the app, so a user could not tell why agents ran on the sensor's model.

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { SoulModelPicker } from '@/components/dashboard/soul-model-picker'
import { ModelInForce } from '@/components/model-in-force'
import { useT } from '@/hooks/use-t'
import { useHelperModels } from '@/hooks/use-helper-models'
import { loadAgentsModel, saveAgentsModel } from '@/lib/agents'
import { helperRow } from '@/lib/helper-models'

export function AgentsModel() {
  const t = useT()
  const [model, setModel] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [stamp, setStamp] = useState(0)
  const helpers = useHelperModels('', stamp)
  useEffect(() => { loadAgentsModel().then(setModel).catch(() => setModel('')) }, [])

  const save = async (ref: string) => {
    setBusy(true)
    try {
      await saveAgentsModel(ref)
      setModel(ref)
      setStamp((n) => n + 1)
    } catch (e) {
      toast.error(t('ag.saveFailed', { why: String((e as Error)?.message ?? e) }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-2" aria-label={t('ag.model.title')} data-testid="agents-model">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('ag.model.title')}</h3>
      <p className="text-caption text-muted-foreground">{t('ag.model.lead')}</p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 break-all font-mono text-caption" data-testid="agents-model-value">{model || t('ag.model.none')}</span>
        <SoulModelPicker disabled={busy || model === null} label={t('ag.own.pick')} onPick={(ref) => void save(ref)} />
        {model && <Button size="sm" variant="ghost" className="max-md:h-10" disabled={busy} onClick={() => void save('')} data-testid="agents-model-clear">{t('ag.model.clear')}</Button>}
      </div>
      <ModelInForce row={helperRow(helpers.rows, 'agents')} className="break-words text-caption text-muted-foreground" />
    </section>
  )
}
