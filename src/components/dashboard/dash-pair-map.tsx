import { useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'
import { AvatarImg } from './dash-common'
import { mapPeople, pairWarmth, type DashPair, type PairWarmth } from './dash-pair-data'

const MAP_WIDTH = 600
const MAP_HEIGHT = 390
const RADIUS_X = 225
const RADIUS_Y = 158

const LINE: Record<PairWarmth, string> = {
  warm: 'text-amber-700 dark:text-amber-300',
  cold: 'text-sky-700 dark:text-sky-300',
  mixed: 'text-pink-700 dark:text-pink-300',
  neutral: 'text-muted-foreground',
  unknown: 'text-muted-foreground',
}
const WARMTH_LEGEND = ['warm', 'cold', 'mixed', 'neutral'] as const
const LEVEL_LEGEND = ['early', 'familiar', 'close'] as const

export function PairMap({ people, present, pairs, selected, onSelect, avatars }: {
  people: readonly string[]
  present: readonly string[]
  pairs: readonly DashPair[]
  selected: string
  onSelect: (name: string) => void
  avatars: Record<string, string | undefined>
}) {
  const t = useT()
  const here = new Set(present)
  const names = mapPeople(people, present)
  // a crowded ring: narrower names, and from eleven people no avatars, so neighbours do not cover each other
  const dense = names.length > 8
  const bare = names.length > 10
  const points = new Map(names.map((name, index) => {
    const angle = index * 2 * Math.PI / names.length - Math.PI / 2
    return [name, {
      x: MAP_WIDTH / 2 + RADIUS_X * Math.cos(angle),
      y: MAP_HEIGHT / 2 + RADIUS_Y * Math.sin(angle),
    }]
  }))

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-xs text-muted-foreground">{t('dash.pair.activeMap')}</p>
      {people.length > names.length && (
        <p className="text-xs text-muted-foreground">{t('dash.pair.mapLimit', { shown: names.length, total: people.length })}</p>
      )}
      <div className="relative aspect-[20/13] min-w-0 border border-border bg-background" data-testid="dash-pair-graph">
        <svg className="absolute inset-0 size-full" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden="true">
          <ellipse cx={MAP_WIDTH / 2} cy={MAP_HEIGHT / 2} rx={RADIUS_X} ry={RADIUS_Y} fill="none" stroke="var(--border)" strokeDasharray="3 5" />
          {pairs.map((pair) => {
            const a = points.get(pair.a)
            const b = points.get(pair.b)
            if (!a || !b) return null
            const level = Math.max(pair.forward?.rung ?? 0, pair.reverse?.rung ?? 0)
            const hasTie = pair.forward?.ties?.length || pair.reverse?.ties?.length
            return (
              <g key={pair.id} className={cn(LINE[pairWarmth(pair.forward, pair.reverse)], selected !== pair.a && selected !== pair.b && 'opacity-40')}>
                <line
                  x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  stroke="currentColor" strokeWidth={level >= 5 ? 3.25 : level >= 3 ? 2 : 1.5}
                  strokeDasharray={level < 3 ? '5 5' : undefined} vectorEffect="non-scaling-stroke"
                />
                {hasTie ? <circle cx={(a.x + b.x) / 2} cy={(a.y + b.y) / 2} r={3.5} fill="var(--background)" stroke="currentColor" /> : null}
              </g>
            )
          })}
        </svg>
        {[...points].map(([name, point]) => {
          const isHere = here.has(name)
          const caption = isHere ? name : `${name} · ${t('dash.absent')}`
          return (
            <button
              key={name} type="button" title={caption} aria-label={caption} aria-pressed={selected === name}
              data-testid="dash-pair-node" onClick={() => onSelect(name)}
              style={{ left: `${100 * point.x / MAP_WIDTH}%`, top: `${100 * point.y / MAP_HEIGHT}%` }}
              className={cn(
                'absolute flex min-h-9 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-1.5 border bg-card px-1.5 text-xs outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
                dense ? 'max-w-[17%]' : 'max-w-[27%]',
                !isHere && 'border-dashed',
                selected === name ? 'z-10 border-cta text-foreground' : 'border-border text-muted-foreground',
              )}
            >
              {!bare && <span className="shrink-0" aria-hidden="true"><AvatarImg name={name} url={avatars[name]} className="size-5" /></span>}
              <span className="min-w-0 truncate">{name}</span>
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {WARMTH_LEGEND.map((mode) => (
          <span key={mode} className={cn('inline-flex items-center gap-1', LINE[mode])}>
            <span aria-hidden="true" className="w-3 border-t-2" />{t(`dash.pair.warmth.${mode}`)}
          </span>
        ))}
        {LEVEL_LEGEND.map((level) => (
          <span key={level} className="inline-flex items-center gap-1">
            <span aria-hidden="true" className={cn('w-3 border-t', level === 'early' && 'border-dashed', level === 'close' && 'border-t-[3px]')} />
            {t(`dash.pair.mapKey.${level}`)}
          </span>
        ))}
        <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-1.5 rounded-full border" />{t('dash.pair.mapKey.tie')}</span>
      </div>
    </div>
  )
}
