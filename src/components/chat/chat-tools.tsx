// The chat's story tools (#109): Author's note, what fired (#253), Story record, World DM and what the chat carries,
// as tinted buttons with their live state in the middle of the chat header; the phone shows the same as tiles at the
// top of the chat menu. The tools open the sheets chat-view owns; this file only draws them.

import { Brain, CaretRight, CrownSimple, Hourglass, Lightning, Note, Stack } from '@phosphor-icons/react'
import type { Icon as PhosphorIcon } from '@phosphor-icons/react'
import { useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'
import type { WorldDot } from '@/components/world/world-status'

export type ToolKey = 'note' | 'lore' | 'record' | 'world' | 'meanwhile'

/** The keys the header (or the phone tiles) carry, so the "More" menu leaves them out. */
export const TOOL_KEYS: readonly ToolKey[] = ['note', 'lore', 'record', 'world', 'meanwhile']

/** Border and fill by tool, from the same palette as the chips these replace (never colour alone: icon, word and state text too). */
export const TINT: Record<ToolKey | 'carries', { box: string; icon: string }> = {
  note: { box: 'border-amber-500/40 bg-amber-500/10', icon: 'text-amber-600 dark:text-amber-300' },
  lore: { box: 'border-sky-500/40 bg-sky-500/10', icon: 'text-sky-600 dark:text-sky-300' },
  record: { box: 'border-violet-500/40 bg-violet-500/10', icon: 'text-violet-600 dark:text-violet-300' },
  world: { box: 'border-emerald-500/40 bg-emerald-500/10', icon: 'text-emerald-600 dark:text-emerald-300' },
  meanwhile: { box: 'border-pink-500/40 bg-pink-500/10', icon: 'text-pink-600 dark:text-pink-300' },
  carries: { box: 'border-dashed border-border bg-muted/40', icon: 'text-muted-foreground' },
}
export const ICON: Record<ToolKey | 'carries', PhosphorIcon> = { note: Note, lore: Lightning, record: Brain, world: CrownSimple, meanwhile: Hourglass, carries: Stack }

export interface ToolState {
  noteWritten: boolean
  loreFired: number | null
  chapters: number | null
  /** null = the World DM is off for this chat */
  world: WorldDot
  /** Meanwhile: whether news is on its way into the scene; undefined in an app without the plugin */
  meanwhile?: { on: boolean; news: boolean }
  /** Tokens this chat carries; null = nothing to show (a plain chat) */
  total: number | null
}

export interface ToolHandlers {
  note: () => void
  lore: () => void
  record: () => void
  world: () => void
  meanwhile: () => void
  carries: () => void
}

interface ToolItem {
  key: ToolKey | 'carries'
  short: string
  /** The full name and the state in words, for screen readers and the title */
  aria: string
  badge: string | null
  dot: 'note' | 'ok' | 'failed' | 'running' | 'news' | null
  onSelect: () => void
}

export function useToolItems(state: ToolState, on: ToolHandlers, compact: boolean): ToolItem[] {
  const t = useT()
  const items: ToolItem[] = [
    {
      key: 'note', short: t('tools.note'), badge: null, dot: state.noteWritten ? 'note' : null, onSelect: on.note,
      aria: state.noteWritten ? t('tools.noteOn', { name: t('carries.note.title') }) : t('carries.note.title'),
    },
    {
      key: 'record', short: t('tools.record'), badge: state.chapters ? String(state.chapters) : null, dot: null, onSelect: on.record,
      aria: state.chapters ? t('tools.chapters', { name: t('lit.recordTitle'), n: state.chapters }) : t('lit.recordTitle'),
    },
    {
      key: 'world', short: t('tools.world'), badge: null, dot: state.world, onSelect: on.world,
      aria: state.world === 'running' ? t('world.status.running') : state.world === 'failed' ? t('world.status.failed') : state.world === 'ok' ? t('world.status.on') : t('tools.world'),
    },
  ]
  if (state.meanwhile) {
    items.push({
      key: 'meanwhile', short: t('world.mw.title'), badge: null, dot: state.meanwhile.news ? 'news' : null, onSelect: on.meanwhile,
      aria: `${t('world.mw.title')}, ${state.meanwhile.news ? t('mw.news.some') : t(state.meanwhile.on ? 'world.sum.on' : 'world.sum.off')}`,
    })
  }
  items.push({
    key: 'lore', short: t('tools.lore'), badge: state.loreFired ? String(state.loreFired) : null, dot: null, onSelect: on.lore,
    aria: state.loreFired ? t('tools.loreFired', { name: t('fired.title'), n: state.loreFired }) : t('fired.title'),
  })
  if (state.total != null) {
    items.push({
      key: 'carries', short: compact ? `~${state.total}` : t('tools.carries', { n: state.total }), badge: null, dot: null, onSelect: on.carries,
      aria: `${t('carries.title')}, ${t('carries.total', { n: state.total })}`,
    })
  }
  return items
}

export function Dot({ kind }: { kind: NonNullable<ToolItem['dot']> }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'size-2 shrink-0 rounded-full',
        kind === 'note' && 'bg-amber-500',
        kind === 'ok' && 'bg-emerald-500',
        kind === 'news' && 'bg-pink-500',
        kind === 'failed' && 'bg-destructive',
        kind === 'running' && 'animate-pulse bg-amber-500 motion-reduce:animate-none',
      )}
    />
  )
}

function Badge({ children }: { children: string }) {
  return <span className="shrink-0 rounded-full bg-background/70 px-1.5 text-caption font-medium leading-4 tabular-nums">{children}</span>
}

/** The same tools as tiles for the phone menu (40 px and up), and the carries row under them. */
export function ChatToolTiles({ state, on, closeMenu, hideWorld = false }: { state: ToolState; on: ToolHandlers; closeMenu: () => void; hideWorld?: boolean }) {
  const t = useT()
  const items = useToolItems(state, on, false)
  const tiles = items.filter((i) => i.key !== 'carries' && !(hideWorld && i.key === 'world'))
  const carries = items.find((i) => i.key === 'carries')
  return (
    <div className="flex flex-col gap-1.5 px-1 pb-1" data-guide="chat.story-tools" data-testid="chat-tool-tiles">
      <div className="grid grid-cols-2 gap-1.5">
        {tiles.map((it) => {
          const Icon = ICON[it.key]
          return (
            <button
              key={it.key}
              type="button"
              data-tool={it.key}
              aria-label={it.aria}
              onClick={() => { closeMenu(); it.onSelect() }}
              className={cn('flex min-h-12 items-center gap-2 rounded-lg border px-3 text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/60', TINT[it.key].box)}
            >
              <Icon className={cn('size-4.5 shrink-0', TINT[it.key].icon)} aria-hidden="true" />
              <span className="line-clamp-2 min-w-0 flex-1 leading-tight break-words">{it.short}</span>
              {it.badge && <Badge>{it.badge}</Badge>}
              {it.dot && <Dot kind={it.dot} />}
            </button>
          )
        })}
      </div>
      {carries && state.total != null && (
        <button
          type="button"
          data-tool="carries"
          aria-label={carries.aria}
          onClick={() => { closeMenu(); carries.onSelect() }}
          className={cn('flex min-h-11 items-center gap-2 rounded-lg border px-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60', TINT.carries.box)}
        >
          <Stack className={cn('size-4.5 shrink-0', TINT.carries.icon)} aria-hidden="true" />
          <span className="line-clamp-2 min-w-0 flex-1 leading-tight">{t('carries.title')}</span>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{t('carries.tok', { n: state.total })}</span>
          <CaretRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
