import type { ReactNode } from 'react'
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
const WARMTH_LEGEND = ['warm', 'cold', 'mixed', 'neutral', 'unknown'] as const
const LEVEL_LEGEND = ['early', 'familiar', 'close'] as const
/** A feeling nobody has rated yet is drawn dotted, so it is not mistaken for a neutral one. */
const LINE_DASH: Record<PairWarmth, string | undefined> = { warm: undefined, cold: undefined, mixed: undefined, neutral: undefined, unknown: '1 6' }
/** The legend draws the same widths as the map lines (early, familiar, close). */
const LEVEL_WIDTH = { early: 1.5, familiar: 2, close: 3.25 } as const

function LegendGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-caption font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <div className="flex flex-wrap gap-x-3 gap-y-1">{children}</div>
    </div>
  )
}

/** One legend entry: a real sample of the line (drawn in the colour it stands for) and its word in plain text colour. */
function LegendItem({ className, label, children }: { className?: string; label: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-foreground">
      <svg width="32" height="12" viewBox="0 0 32 12" aria-hidden="true" className={cn('shrink-0', className)}>{children}</svg>
      {label}
    </span>
  )
}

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
  const names = mapPeople(people, present, pairs)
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
      {/* a group with a name, so a screen reader hears what the person buttons are for (#576, screen-reader pass) */}
      <div className="relative aspect-[20/13] min-w-0 border border-border bg-background" data-testid="dash-pair-graph" role="group" aria-label={t('dash.pair.activeMap')}>
        <svg className="absolute inset-0 size-full" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden="true">
          <ellipse cx={MAP_WIDTH / 2} cy={MAP_HEIGHT / 2} rx={RADIUS_X} ry={RADIUS_Y} fill="none" stroke="var(--border)" strokeDasharray="3 5" />
          {pairs.map((pair) => {
            const a = points.get(pair.a)
            const b = points.get(pair.b)
            if (!a || !b) return null
            const level = Math.max(pair.forward?.rung ?? 0, pair.reverse?.rung ?? 0)
            const hasTie = pair.forward?.ties?.length || pair.reverse?.ties?.length
            const warmth = pairWarmth(pair.forward, pair.reverse)
            return (
              <g key={pair.id} className={cn(LINE[warmth], selected !== pair.a && selected !== pair.b && 'opacity-40')}>
                <line
                  x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  stroke="currentColor" strokeWidth={level >= 5 ? LEVEL_WIDTH.close : level >= 3 ? LEVEL_WIDTH.familiar : LEVEL_WIDTH.early}
                  strokeDasharray={LINE_DASH[warmth] ?? (level < 3 ? '5 5' : undefined)} strokeLinecap={warmth === 'unknown' ? 'round' : undefined} vectorEffect="non-scaling-stroke"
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
      <div className="flex min-w-0 flex-col gap-2 border border-border bg-card p-2 text-xs" data-testid="dash-pair-legend">
        <LegendGroup title={t('dash.pair.mapKey.feeling')}>
          {WARMTH_LEGEND.map((mode) => (
            <LegendItem key={mode} className={LINE[mode]} label={t(`dash.pair.warmth.${mode}`)}>
              <line x1="2" y1="6" x2="30" y2="6" stroke="currentColor" strokeWidth="3" strokeDasharray={LINE_DASH[mode]} strokeLinecap="round" />
            </LegendItem>
          ))}
        </LegendGroup>
        <LegendGroup title={t('dash.pair.mapKey.closeness')}>
          {LEVEL_LEGEND.map((level) => (
            <LegendItem key={level} className="text-foreground" label={t(`dash.pair.mapKey.${level}`)}>
              <line x1="2" y1="6" x2="30" y2="6" stroke="currentColor" strokeWidth={LEVEL_WIDTH[level]} strokeDasharray={level === 'early' ? '5 4' : undefined} />
            </LegendItem>
          ))}
          <LegendItem className="text-foreground" label={t('dash.pair.mapKey.tie')}>
            <line x1="2" y1="6" x2="30" y2="6" stroke="currentColor" strokeWidth="2" />
            <circle cx="16" cy="6" r="3.5" fill="var(--background)" stroke="currentColor" />
          </LegendItem>
        </LegendGroup>
      </div>
    </div>
  )
}
