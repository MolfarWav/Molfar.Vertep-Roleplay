import { useState } from 'react'
import { ArrowDown, ArrowUp, BookOpenText, CaretDown, Gauge, Info, MaskHappy, SlidersHorizontal, SquaresFour, Star, WarningCircle, type Icon } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { SortableRow, type SortableItem } from '@/components/ui/sortable-row'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { MsgKey } from '@/lib/i18n'
import { useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'
import { formatCost } from '@/lib/tokens'
import { migratePins } from '@/lib/header-pins'
import { shortTokens } from '@/lib/long-chat'
import type { TargetInput } from '@/lib/backstage-targets'
import { useBackstageRows } from './backstage-menu'
import { requestAria, type RequestSize } from './request-size'
import { ChatDetailsButton, type ChatDetailsProps } from './chat-details'
import { ChatQuickSwitch } from './chat-quick-bar'
import { Dot, ICON, TINT, useToolItems, type ToolHandlers, type ToolState } from './chat-tools'

const PIN_KEY = 'rp.chat.header.pins'
const PIN_LIMIT = 3

function readPins(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PIN_KEY) ?? '["lore"]')
    if (Array.isArray(raw)) return migratePins(raw, PIN_LIMIT)
  } catch { /* Storage may be blocked. */ }
  return ['lore']
}

export interface HeaderAction {
  key: string
  label: string
  icon: Icon
  onSelect: () => void
  value?: string | null
  title?: string
  tint?: string
  dot?: ToolState['world'] | 'note' | 'news'
}

interface ActionGroup {
  id: string
  title: string
  icon: Icon
  tint: string
  frame: string
  actions: HeaderAction[]
  value?: string
  dot?: ToolState['world'] | 'news'
}

/** The header's own buttons that stand in the same row (find, the chat menu), and whether the row is being arranged. */
export interface HeaderRow { scope: string; editing: boolean; extra: SortableItem[]; arrange: () => void }

function ActionMenus({ groups, row }: { groups: ActionGroup[]; row: HeaderRow }) {
  const t = useT()
  const [pins, setPins] = useState(readPins)
  const [open, setOpen] = useState<string | null>(null)
  const [customizingPins, setCustomizingPins] = useState(false)
  const [draggedPin, setDraggedPin] = useState<string | null>(null)
  const actions = groups.flatMap((g) => g.actions)
  // The linked lorebooks depend on the current character. Never store object IDs as global shortcuts.
  const pinned = pins.map((key) => actions.find((a) => a.key === key)).filter((a): a is HeaderAction => !!a)
  const toggle = (key: string) => {
    const next = pins.includes(key) ? pins.filter((k) => k !== key) : [...pins.filter((k) => actions.some((a) => a.key === k)), key]
    if (next.length > PIN_LIMIT) return
    setPins(next)
    try { localStorage.setItem(PIN_KEY, JSON.stringify(next)) } catch { /* Keep the in-memory pin. */ }
  }
  const reorderPins = (key: string, beforeKey: string) => {
    if (key === beforeKey) return
    const next = pins.filter((pin) => pin !== key)
    const target = next.indexOf(beforeKey)
    if (target < 0) return
    next.splice(target, 0, key)
    setPins(next)
    try { localStorage.setItem(PIN_KEY, JSON.stringify(next)) } catch { /* Keep the in-memory order. */ }
  }
  const movePin = (key: string, offset: -1 | 1) => {
    const index = pins.indexOf(key)
    const target = index + offset
    if (index < 0 || target < 0 || target >= pins.length) return
    const next = [...pins]
    ;[next[index], next[target]] = [next[target]!, next[index]!]
    setPins(next)
    try { localStorage.setItem(PIN_KEY, JSON.stringify(next)) } catch { /* Keep the in-memory order. */ }
  }

  const groupNode = (group: ActionGroup) => (
        <Popover key={group.id} open={open === group.id} onOpenChange={(v) => setOpen((prev) => v ? group.id : prev === group.id ? null : prev)}>
          <PopoverTrigger render={
            <Button
              data-guide={group.id}
              data-testid={group.id === 'chat.backstage' ? 'backstage-button' : undefined}
              variant="outline"
              size="sm"
              title={group.title}
              aria-label={[group.title, group.value].filter(Boolean).join(' · ')}
              className={cn('h-8 min-w-0 gap-1 bg-transparent px-2 max-md:h-10 max-md:flex-1 max-md:px-1', group.frame)}
            >
              <group.icon aria-hidden="true" className={cn('size-4 shrink-0 max-md:hidden', group.tint)} />
              <span className="max-w-28 truncate text-xs md:hidden @min-[900px]/chatbar:inline">{group.title}</span>
              {group.value && <span className="hidden max-w-24 truncate text-xs tabular-nums @min-[1220px]/chatbar:inline">{group.value}</span>}
              {group.dot && <Dot kind={group.dot} />}
              <CaretDown aria-hidden="true" className="size-3 shrink-0 text-muted-foreground max-md:hidden" />
            </Button>
          } />
          <PopoverContent align="end" className="max-h-[min(76dvh,var(--available-height,76dvh))] w-[min(24rem,calc(100vw-1rem))] gap-1 overflow-y-auto p-2" aria-label={group.title}>
            <div className="flex items-center justify-between gap-2 px-2 py-1 text-caption text-muted-foreground">
              <span>{group.title}</span>
              <div className="flex items-center gap-2">
                <span>{t('chat.header.pinTool')} · {pinned.length}/{PIN_LIMIT}</span>
                {pinned.length >= 2 && group.id === 'chat.story-tools' && (
                  <button type="button" className="rounded px-1.5 py-1 text-foreground hover:bg-accent" onClick={() => setCustomizingPins((value) => !value)}>
                    {t(customizingPins ? 'chat.header.donePins' : 'chat.header.customizePins')}
                  </button>
                )}
              </div>
            </div>
            {customizingPins && group.id === 'chat.story-tools' && pinned.length >= 2 && (
              <div className="border-t border-border/70 py-1" aria-label={t('chat.header.customizePins')}>
                {pinned.map((a, index) => (
                  <div
                    key={a.key}
                    draggable
                    onDragStart={(event) => { setDraggedPin(a.key); event.dataTransfer.effectAllowed = 'move' }}
                    onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'move' }}
                    onDrop={(event) => { event.preventDefault(); if (draggedPin) reorderPins(draggedPin, a.key); setDraggedPin(null) }}
                    onDragEnd={() => setDraggedPin(null)}
                    className={cn('flex min-h-11 items-center gap-2 rounded-md px-2', draggedPin === a.key && 'opacity-50')}
                  >
                    <a.icon aria-hidden="true" className={cn('size-4 shrink-0', a.tint ?? group.tint)} />
                    <span className="min-w-0 flex-1 truncate text-sm">{a.label}</span>
                    <Button size="icon" variant="ghost" className="size-9" aria-label={t('chat.header.movePinUp', { name: a.label })} title={t('chat.header.movePinUp', { name: a.label })} disabled={index === 0} onClick={() => movePin(a.key, -1)}>
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button size="icon" variant="ghost" className="size-9" aria-label={t('chat.header.movePinDown', { name: a.label })} title={t('chat.header.movePinDown', { name: a.label })} disabled={index === pinned.length - 1} onClick={() => movePin(a.key, 1)}>
                      <ArrowDown aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {group.actions.map((a) => {
              const hintKey = a.key.startsWith('edit:book:') ? 'edit:book' : a.key
              const isPinned = pins.includes(a.key)
              const pinLabel = t(isPinned ? 'chat.header.unpinTool' : 'chat.header.pinTool')
              return (
                <div key={a.key} className="flex min-w-0 items-center gap-1 border-t border-border/70">
                  <button
                    type="button"
                    data-tool={a.key}
                    aria-label={a.label}
                    title={a.title ?? a.label}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-accent"
                    onClick={() => { setOpen(null); a.onSelect() }}
                  >
                    <a.icon className={cn('size-4 shrink-0', a.tint ?? group.tint)} aria-hidden="true" />
                    <span className="min-w-0 flex-1 break-words py-1">
                      <span className="block font-medium">{a.label}</span>
                      <span className="mt-0.5 block text-xs font-normal leading-snug text-muted-foreground">{t(('chat.hint.' + hintKey) as MsgKey)}</span>
                    </span>
                    {a.value && <span className="max-w-[32%] truncate text-xs tabular-nums text-muted-foreground" title={a.value}>{a.value}</span>}
                    {a.dot && <Dot kind={a.dot} />}
                  </button>
                  {!a.key.startsWith('edit:book:') && (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={pinLabel + ': ' + a.label}
                      title={pinLabel}
                      aria-pressed={isPinned}
                      className={cn('size-10', isPinned ? 'text-amber-500' : 'text-muted-foreground')}
                      disabled={!isPinned && pinned.length >= PIN_LIMIT}
                      onClick={() => toggle(a.key)}
                    >
                      <Star aria-hidden="true" weight={isPinned ? 'fill' : 'regular'} />
                    </Button>
                  )}
                </div>
              )
            })}
          </PopoverContent>
        </Popover>
  )
  const pinNode = (a: HeaderAction) => (
    <Button
      data-tool={a.key}
      variant="outline"
      size="sm"
      className="h-8 min-w-0 gap-1 px-2 max-md:hidden"
      aria-label={a.title ?? a.label}
      title={a.title ?? [a.label, a.value].filter(Boolean).join(' · ')}
      onClick={a.onSelect}
    >
      <a.icon className={cn('size-4', a.tint)} aria-hidden="true" />
      <span className="hidden max-w-24 truncate lg:inline">{a.label}</span>
      {a.dot && <Dot kind={a.dot} />}
    </Button>
  )
  const items: SortableItem[] = [
    ...groups.map((group) => ({ id: group.id, label: group.title, node: groupNode(group) })),
    ...pinned.map((a) => ({ id: 'pin:' + a.key, label: a.label, node: pinNode(a) })),
    ...row.extra,
  ]
  return (
    <div className="flex min-w-0 items-center gap-1 md:flex-auto md:justify-end md:gap-1.5 max-md:w-full" data-testid="chat-tools">
      <SortableRow free id="chat.header" scope={row.scope} editing={row.editing} items={items} />
    </div>
  )
}

export function ChatHeaderMenus({ chatId, state, on, request, details, character, preset, row }: {
  row: HeaderRow
  chatId: string
  state: ToolState
  on: ToolHandlers
  request: RequestSize
  details: ChatDetailsProps
  character: TargetInput['character']
  preset: TargetInput['preset']
}) {
  const t = useT()
  const [showDetails, setShowDetails] = useState(false)
  const editors = useBackstageRows(character, preset)
  const story = useToolItems(state, on, true).map((item): HeaderAction => ({
    key: item.key, icon: ICON[item.key], tint: TINT[item.key].icon, dot: item.dot,
    label: item.key === 'carries' ? t('carries.title') : item.short,
    title: item.aria, onSelect: item.onSelect, value: item.key === 'carries' ? item.short : item.badge,
  }))
  const alert = request.level === 'over'
  const count = request.level === 'none' ? '—' : shortTokens(request.tokens)
  const size = request.level !== 'none' && details.context ? count + ' / ' + shortTokens(details.context.total) : count
  const usage: HeaderAction[] = [
    { key: 'size', icon: alert ? WarningCircle : Gauge, title: requestAria(t, request), label: t('req.label'), value: count, onSelect: () => request.setOpen(true) },
    { key: 'details', icon: Info, label: t('details.open'), value: details.cost == null ? null : formatCost(details.cost), onSelect: () => setShowDetails(true) },
  ]
  return (
    <>
      <ChatQuickSwitch chatId={chatId} renderHeader={(generation, modelLabel) => (
        <ActionMenus row={row} groups={[
          { id: 'chat.story-tools', title: t('chat.header.story'), icon: BookOpenText, tint: 'text-cta', frame: 'border-cta/50', dot: state.meanwhile?.news && (!state.world || state.world === 'ok') ? 'news' : state.world, actions: story },
          { id: 'chat.backstage', title: t('chat.header.setup'), icon: MaskHappy, tint: TINT.lore.icon, frame: 'border-sky-500/50', actions: [
            ...editors.map((r) => ({ ...r, key: 'edit:' + r.id, tint: TINT.lore.icon })),
            { key: 'arrange', icon: SquaresFour, label: t('chat.menu.arrange'), tint: TINT.lore.icon, onSelect: row.arrange },
          ] },
          { id: 'chat.switch', title: t('chat.header.generation'), icon: SlidersHorizontal, tint: TINT.record.icon, frame: 'border-violet-500/50', value: modelLabel, actions: generation },
          { id: 'chat.usage', title: t('chat.header.costs'), icon: alert ? WarningCircle : Gauge, tint: alert ? 'text-destructive' : TINT.note.icon, frame: alert ? 'border-destructive text-destructive' : 'border-amber-500/50', value: size, actions: usage },
        ]} />
      )} />
      <ChatDetailsButton {...details} dialogOpen={showDetails} onOpenChange={setShowDetails} />
    </>
  )
}
