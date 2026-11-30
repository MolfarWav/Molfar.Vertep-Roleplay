// "Model in force: X (from Y)" under a model field, and the page of every helper's model (GitHub #509).
// The same wording and the same source names everywhere, so a player who sees the line in the Dashboard
// knows what the Settings page means.

import { ModelMark } from '@/components/model-mark'
import { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { helpersOnSensor, type HelperRow } from '@/lib/helper-models'
import { shortModel } from '@/lib/utils'

/** The model of a row as a name, or what stands in for it. */
export function useModelName(): (row: HelperRow) => string {
  const t = useT()
  return (row) => (row.model ? shortModel(row.model) : row.source === 'chat' ? t('hm.chatModel') : t(row.id === 'direction' ? 'hm.noRun' : 'hm.none'))
}

/** One line: the model that runs and where it comes from. */
export function ModelInForce({ row, className }: { row: HelperRow | undefined; className?: string }) {
  const t = useT()
  const name = useModelName()
  if (!row) return null
  const source = t(`hm.src.${row.source}` as MsgKey)
  return (
    <p className={className ?? 'break-words text-caption text-muted-foreground'} data-testid={`model-in-force-${row.id}`}>
      {row.source === 'none' && row.id === 'direction'
        ? t('hm.inForce.none')
        : row.source === 'chat' && !row.model
          ? t('hm.inForce.chat')
          : t('hm.inForce', { model: name(row), source })}
    </p>
  )
}

/** The sensor field's second line: it serves every chat, and the helpers that borrow it right now. */
export function SensorBorrowers({ rows, className }: { rows: HelperRow[]; className?: string }) {
  const t = useT()
  const ids = helpersOnSensor(rows)
  return (
    <p className={className ?? 'break-words text-caption text-muted-foreground'} data-testid="sensor-borrowers">
      {t('hm.all')} {ids.length ? t('hm.alsoSensor', { list: ids.map((id) => t(`hm.h.${id}` as MsgKey)).join(', ') }) : t('hm.alsoSensor.none')}
    </p>
  )
}

/** One helper of the page: its name and scope, the model in force and its source, where to change it. */
export function HelperModelRow({ row }: { row: HelperRow }) {
  const t = useT()
  const name = useModelName()
  return (
    <li className="flex min-w-0 flex-col gap-1 px-3 py-3" data-testid={`helper-row-${row.id}`}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-medium">{t(`hm.h.${row.id}` as MsgKey)}</span>
        <span className="rounded-sm border border-border px-1.5 text-caption text-muted-foreground">{t(row.scope === 'all' ? 'hm.scope.all' : 'hm.scope.chat')}</span>
      </div>
      <div className="flex min-w-0 items-center gap-2">
        {row.model && <ModelMark model={row.model} className="size-3.5 shrink-0 text-muted-foreground" />}
        <span className="min-w-0 break-all font-mono text-xs" data-testid={`helper-model-${row.id}`}>{name(row)}</span>
      </div>
      <p className="text-xs text-muted-foreground" data-testid={`helper-source-${row.id}`}>
        {[
          // the chat's own model is already the name; "from the chat's model" would say it twice
          row.source === 'none' || (row.source === 'chat' && !row.model) ? '' : t('hm.from', { source: t(`hm.src.${row.source}` as MsgKey) }),
          row.perItem ? t(row.id === 'agents' ? 'hm.perItem.agent' : 'hm.perItem.card') : '',
        ].filter(Boolean).join(' · ')}
      </p>
      <p className="text-caption text-muted-foreground">{t('hm.set', { where: t(`hm.w.${row.id}` as MsgKey) })}</p>
    </li>
  )
}
