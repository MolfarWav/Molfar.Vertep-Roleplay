import { ArrowsLeftRight, Rows } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import { type GrowthEntry, growthActs, growthReach } from './memory-api'

type T = ReturnType<typeof useT>

/** The accepted blocks a proposal may take the place of, newest first. Mirrors the plugin's `growthReplaces`. */
export function replaceable(e: GrowthEntry, entries: readonly GrowthEntry[]): GrowthEntry[] {
  if (e.state !== 'proposed') return []
  return entries
    .filter((x) => {
      if (x.state !== 'accepted' || !x.on || (x.of ?? '') !== (e.of ?? '')) return false
      if (e.kind === 'except' && !(x.kind === 'except' && (x.toward ?? '').toLowerCase() === (e.toward ?? '').toLowerCase())) return false
      return e.scope !== 'story' ? x.scope !== 'story' : growthActs(growthReach(x, e.from?.chatId ?? ''))
    })
    .sort((a, b) => b.at - a.at)
}

/**
 * Which block a proposal takes the place of, in the user's hands. Nothing replaced: a line that it stands beside the others, and a
 * menu of the blocks it could replace. Something replaced (`target`, shown above by the caller): "Keep both", and the menu when there
 * is another block to pick. Nothing at all while the character has no block it could replace.
 */
export function ReplacePick({ e, target, entries, t, busy, onPick }: { e: GrowthEntry; target: GrowthEntry | null; entries: readonly GrowthEntry[]; t: T; busy: boolean; onPick: (target: string) => void }) {
  const list = replaceable(e, entries).filter((x) => x.id !== target?.id)
  if (!target && !list.length) return null
  return (
    <div className="flex flex-col gap-1" data-testid="mem-grow-replace">
      <p className="text-caption text-muted-foreground">{t(!target ? 'mem.grow.replace.beside' : e.over ? 'mem.grow.replace.over' : 'mem.grow.replace.will')}</p>
      <div className="flex flex-wrap gap-2">
        {target && (
          <Button size="sm" variant="outline" className="max-md:h-10" disabled={busy} onClick={() => onPick('')} data-testid="mem-grow-replace-both">
            <Rows aria-hidden="true" />{t('mem.grow.replace.both')}
          </Button>
        )}
        {list.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button size="sm" variant="ghost" className="max-md:h-10" disabled={busy} data-testid="mem-grow-replace-open" />}>
              <ArrowsLeftRight aria-hidden="true" />{t(target ? 'mem.grow.replace.other' : 'mem.grow.replace.open')}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-80 max-w-[calc(100vw-2rem)]">
              {list.map((x) => (
                <DropdownMenuItem key={x.id} className="flex-col items-start gap-0.5 max-md:min-h-10" onClick={() => onPick(x.id)} data-testid="mem-grow-replace-item">
                  <span className="text-caption text-muted-foreground">{t(`mem.grow.sec.${x.section}` as MsgKey)}{x.title ? ` · ${x.title}` : ''}</span>
                  <span className="line-clamp-2 break-words">{x.text}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  )
}
