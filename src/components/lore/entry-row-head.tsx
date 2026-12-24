import { ClockCountdown, Funnel, LockSimple, PushPin, Snowflake } from '@phosphor-icons/react'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import type { ToneName } from '@/components/ui/tone'
import { entryIcon } from '@/components/lore/lore-kind'
import { STATUS_KEY } from '@/components/lore/lore-labels'
import { useT } from '@/hooks/use-t'
import { needsKeys } from '@/lib/lore-filters'
import { estimateTokens, formatTokens } from '@/lib/tokens'
import type { EntryStatus, LoreEntry } from '@/lib/types'

/** The tone of each entry status: the same colours the filter chips use. */
export const STATUS_TONE: Record<EntryStatus, ToneName> = { constant: 'amber', normal: 'sky', vectorized: 'violet' }

/** One row of an entry: the icon says what makes it fire, the second line names its keys (or says "Always on"), and small
 *  marks follow for the settings that are not the usual ones. Where the text goes in the prompt is in the entry's editor. `open` marks the entry the side panel shows. */
export function EntryRowHead({ e, changed, open, selecting, checked, onCheck, onToggle, onEnable }: {
  e: LoreEntry
  /** has changes that are not saved */
  changed?: boolean
  open: boolean
  /** the select-several mode shows the checkbox */
  selecting: boolean
  checked: boolean
  onCheck: (v: boolean) => void
  onToggle: () => void
  onEnable: (v: boolean) => void
}) {
  const t = useT()
  const hasFilter = e.characterFilter.length > 0 || e.tagFilter.length > 0 || e.triggerFilters.length > 0
  const tokens = formatTokens(estimateTokens(e.content))
  const waits = typeof e.delayUntilRecursion === 'number' ? e.delayUntilRecursion : e.delayUntilRecursion ? 1 : 0
  const timed: { icon: typeof PushPin; n: number | string; tip: string }[] = [
    ...(e.latch ? [{ icon: PushPin, n: '∞', tip: t('lore.badge.latch') }] : []),
    ...(e.sticky > 0 ? [{ icon: PushPin, n: e.sticky, tip: t('lore.badge.sticky', { n: e.sticky }) }] : []),
    ...(e.cooldown > 0 ? [{ icon: Snowflake, n: e.cooldown, tip: t('lore.badge.cooldown', { n: e.cooldown }) }] : []),
    ...(e.delay > 0 ? [{ icon: ClockCountdown, n: e.delay, tip: t('lore.badge.delay', { n: e.delay }) }] : []),
  ]
  const warn = needsKeys(e)
  const kind = entryIcon(e)
  const Kind = kind.icon
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      {selecting ? (
        <label className="-my-1 -ml-1 flex size-10 shrink-0 items-center justify-center md:size-8">
          <input
            type="checkbox"
            checked={checked}
            onChange={(ev) => onCheck(ev.target.checked)}
            aria-label={t('lore.entry.select', { title: e.title })}
            className="size-4 accent-primary"
          />
        </label>
      ) : null}
      <button
        type="button"
        onClick={onToggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span role="img" aria-label={warn ? t('lore.filter.nokeys') : t(STATUS_KEY[e.status])} title={warn ? t('lore.needsKeys') : t(STATUS_KEY[e.status])} className="shrink-0">
          <Kind className={`size-5 ${kind.cls}`} weight="fill" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <span className="line-clamp-2 min-w-0 text-body font-semibold break-words">{e.title}</span>
            {changed && <span className="size-2 shrink-0 rounded-full bg-amber-500" role="img" aria-label={t('cd.unsaved')} title={t('cd.unsaved')} data-testid="entry-changed" />}
          </span>
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-muted-foreground">
          <span className={warn ? 'text-red-700 dark:text-red-300' : 'min-w-0 truncate'}>
            {warn ? t('lore.needsKeys') : e.status === 'normal' ? `${e.keys.slice(0, 3).join(', ')}${e.keys.length > 3 ? ` +${e.keys.length - 3}` : ''}` : t(STATUS_KEY[e.status])}
          </span>
          {e.probability < 100 && <Badge variant="outline" className="text-caption font-normal text-muted-foreground" title={t('lore.ed.trigger')}>{e.probability}%</Badge>}
          {timed.map(({ icon: Icon, n, tip }) => (
            <span key={tip} className="flex items-center gap-0.5 text-caption text-muted-foreground" title={tip} aria-label={tip}>
              <Icon className="size-3.5" aria-hidden="true" />{n}
            </span>
          ))}
          {waits > 0 && (
            <span className="text-caption text-muted-foreground" title={t('lore.badge.waits', { n: waits })} aria-label={t('lore.badge.waits', { n: waits })}>↻{waits}</span>
          )}
          {e.group && <Badge variant="outline" className="max-w-32 text-caption font-normal text-muted-foreground" title={t('lore.badge.group', { group: e.group })}><span className="truncate">{e.group}</span></Badge>}
          {e.secret && (
            <span className="text-muted-foreground" title={t('lore.badge.secret')} aria-label={t('lore.badge.secret')}>
              <LockSimple className="size-3.5" aria-hidden="true" />
            </span>
          )}
          {hasFilter && (
            <span className="text-muted-foreground" title={t('lore.badge.filters')} aria-label={t('lore.badge.filters')}>
              <Funnel className="size-3.5" aria-hidden="true" />
            </span>
          )}
          </span>
        </span>
        <span className="shrink-0 text-caption text-muted-foreground tabular-nums" title={t('lore.header.tokens', { n: tokens })} aria-label={t('lore.header.tokens', { n: tokens })}>{tokens}</span>
      </button>
      <Switch tone="cta" checked={e.enabled} onCheckedChange={onEnable} aria-label={t('lore.entry.enable', { title: e.title })} />
    </div>
  )
}
