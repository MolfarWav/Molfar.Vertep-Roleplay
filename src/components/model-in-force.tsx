// "Model in force: X (from Y)" under a model field (GitHub #509).
// The same wording and the same source names everywhere, so a player who sees the line in the Dashboard
// knows what the Models page means.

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
