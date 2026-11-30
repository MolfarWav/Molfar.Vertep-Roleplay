import { HelperModelRow } from '@/components/model-in-force'
import { useHelperModels } from '@/hooks/use-helper-models'
import { useT } from '@/hooks/use-t'

/** Every background helper with the model in force and where it comes from (GitHub #509). Read-only: it changes
 *  nothing, it only says which field decides what runs, so one field that quietly serves several helpers shows. */
export function HelperModelsSection() {
  const t = useT()
  const { rows, loading, failed } = useHelperModels()
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3" data-testid="helper-models">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium">{t('hm.title')}</p>
        <p className="text-xs text-muted-foreground">{t('hm.hint')}</p>
      </div>
      {loading && <p className="text-xs text-muted-foreground" role="status">{t('hm.loading')}</p>}
      {failed && <p className="text-xs text-destructive" role="alert">{t('hm.failed')}</p>}
      {rows.length > 0 && (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
          {rows.map((r) => <HelperModelRow key={r.id} row={r} />)}
        </ul>
      )}
    </div>
  )
}
