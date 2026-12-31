// Wardrobe slots on the Dashboard (Block 2C): the figure in what is worn and held with the same things as rows, the slot and state
// controls of the card's edit mode, and "Save to card". The live copy is the Dashboard sensor's items; the card changes only
// when the user saves (store.saveWardrobeToCard).

import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { FloppyDisk, LockSimple, LockSimpleOpen } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useT } from '@/hooks/use-t'
import { useApp } from '@/lib/store'
import { SLOT_MSG, STATE_MSG, DASH_HIDDEN_SLOTS } from '@/lib/wardrobe-i18n'
import { ITEM_STATES, SLOTS, itemsIn, wardrobeFromItems, wardrobeKey, type ItemState, type SlotKey, type Wardrobe } from '@/lib/wardrobe'
import { splitList } from '@/lib/dash-outfit'
import type { DashChar, DashItem } from '@/lib/dashboard'
import type { Character } from '@/lib/types'
import { Figure, Swatch } from '@/components/character/figure'
import type { NotesAct } from './dash-context'

/** The slots the sensor's items fill, in the model's order, without the body slots the Dashboard does not show. */
export function wornSlots(items: DashItem[]): { slot: SlotKey; items: { id: string; label: string; state?: ItemState[] }[] }[] {
  const w = wardrobeFromItems(items.filter((i) => i.kind === 'wear'))
  if (!w) return []
  return SLOTS.filter((s) => s !== 'held' && !DASH_HIDDEN_SLOTS.includes(s)).map((slot) => ({ slot, items: itemsIn(w, slot) })).filter((g) => g.items.length > 0)
}

/** Names put on or picked up since the reply before; empty when that reply recorded nothing (then everything would be "new"). */
export function freshNames(char: DashChar): Set<string> {
  const low = (text: string | null | undefined) => splitList(text).map((x) => x.toLowerCase())
  const before = new Set([...low(char.prev?.outfit), ...low(char.prev?.holding)])
  return new Set(before.size ? [...low(char.outfit), ...low(char.holding)].filter((x) => !before.has(x)) : [])
}

export interface OutfitRow { id: string; slot: SlotKey; label: string; state?: ItemState[]; lock?: boolean; fresh?: boolean; shape?: string }

/** One thing as a row: the figure's colour, the name, its marks. A press outlines it on the figure and says its place. */
function ThingRow({ row, on, onPress }: { row: OutfitRow; on: boolean; onPress: () => void }) {
  const t = useT()
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPress}
      title={t(SLOT_MSG[row.slot])}
      className={cn('flex w-full min-w-0 items-start gap-1.5 rounded-md px-1 py-0.5 text-left text-[13px] leading-snug outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-9 max-md:py-1.5', on && 'bg-muted')}
    >
      <Swatch label={row.label} className="mt-[3px]" />
      <span className="min-w-0 flex-1 break-words text-foreground">
        {row.lock && <LockSimple className="mr-1 inline size-3 text-muted-foreground" aria-label={t('dash.outfit.locked')} />}
        {row.label}
        {row.state?.length ? <span className="text-caption text-amber-700 dark:text-amber-300"> ({row.state.map((s) => t(STATE_MSG[s])).join(', ')})</span> : null}
        {row.fresh && <span className="text-caption font-semibold text-emerald-700 dark:text-emerald-300"> {t('dash.outfit.new')}</span>}
        <span className={on ? 'block text-caption text-muted-foreground' : 'sr-only'}> {t(SLOT_MSG[row.slot])}</span>
      </span>
    </button>
  )
}

/** The figure in what is worn and held, and the same things as rows (Molfar.Vertep#715). `hair` comes from the card: the Dashboard has no row for it. */
export function OutfitFigure({ worn, held, hair, heldLabel }: { worn: OutfitRow[]; held: OutfitRow[]; hair?: OutfitRow; heldLabel?: ReactNode }) {
  const t = useT()
  const [on, setOn] = useState<string | null>(null)
  const press = (id: string) => setOn((x) => (x === id ? null : id))
  const rows = [...worn, ...held]
  return (
    <div className="@container min-w-0" data-testid="dash-outfit-slots">
      <div className="grid min-w-0 grid-cols-[5.25rem_minmax(0,1fr)] items-start gap-x-2.5 @sm:grid-cols-[8.5rem_minmax(0,1fr)] @sm:gap-x-4">
        <Figure
          items={hair ? [hair, ...rows] : rows}
          label={t('dash.outfit.figure')}
          active={{ id: on }}
          onPick={(slot, id) => { if (id && slot !== 'hair') press(id) }}
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          {worn.map((r) => <ThingRow key={r.id} row={r} on={on === r.id} onPress={() => press(r.id)} />)}
          {held.length > 0 && heldLabel}
          {held.map((r) => <ThingRow key={r.id} row={r} on={on === r.id} onPress={() => press(r.id)} />)}
        </div>
      </div>
    </div>
  )
}

/** The rows of the figure: what is worn by slot (from the sensor's items, or from the DM's plain names) and what is in the hands. */
export function outfitRows(items: DashItem[], hands: string[], fresh: Set<string>, card: Wardrobe | null): { worn: OutfitRow[]; held: OutfitRow[]; hair?: OutfitRow } {
  const locked = new Set(items.filter((i) => i.lock).map((i) => i.id))
  // a drawing picked by hand on the card holds for the same garment in play
  const shapeFor = (slot: SlotKey, label: string) => itemsIn(card, slot).find((i) => i.label.toLowerCase() === label.toLowerCase())?.shape
  const row = (slot: SlotKey, i: { id: string; label: string; state?: ItemState[] }): OutfitRow => {
    const shape = shapeFor(slot, i.label)
    return { ...i, slot, ...(locked.has(i.id) ? { lock: true } : {}), ...(fresh.has(i.label.toLowerCase()) ? { fresh: true } : {}), ...(shape ? { shape } : {}) }
  }
  const worn = wornSlots(items).flatMap((g) => g.items.map((i) => row(g.slot, i)))
  const held = hands.map((label, n) => row('held', { id: `held-${n}`, label }))
  const own = itemsIn(wardrobeFromItems(items), 'hair')[0] ?? itemsIn(card, 'hair')[0]
  return { worn, held, ...(own ? { hair: { ...own, slot: 'hair' as const } } : {}) }
}

/** Edit mode, under a worn item's row: the slot it is in, its states and its lock. Moving it keeps the slot rules on the server. */
export function SlotControls({ name, item, act }: { name: string; item: DashItem; act: NotesAct }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const run = async (body: { op: string } & Record<string, unknown>) => {
    setBusy(true)
    try { await act(body) } finally { setBusy(false) }
  }
  const own = wardrobeFromItems([item])
  const slot = (own && SLOTS.find((s) => s !== 'held' && itemsIn(own, s).length)) || 'accessories'
  const states = ITEM_STATES.filter((s) => item.state?.includes(s))
  const toggle = (s: ItemState) => void run({ op: 'item-state', name, id: item.id, state: states.includes(s) ? states.filter((x) => x !== s) : [...states, s] })
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1 pl-2" data-testid="dash-item-slot">
      <Select value={slot} disabled={busy} onValueChange={(v) => void run({ op: 'item-slot', name, id: item.id, slot: v })}>
        <SelectTrigger size="sm" className="min-w-0 max-w-full text-caption data-[size=sm]:rounded-none max-md:data-[size=sm]:h-10" aria-label={t('dash.outfit.slotLabel', { item: item.text })}><SelectValue /></SelectTrigger>
        <SelectContent wide>
          {SLOTS.filter((s) => s !== 'held').map((s) => <SelectItem key={s} value={s}>{t(SLOT_MSG[s])}</SelectItem>)}
        </SelectContent>
      </Select>
      {ITEM_STATES.map((s) => (
        <button
          key={s}
          type="button"
          disabled={busy}
          aria-pressed={states.includes(s)}
          onClick={() => toggle(s)}
          aria-label={t('dash.outfit.stateToggle', { state: t(STATE_MSG[s]), item: item.text })}
          className={cn(
            'h-7 border px-1.5 text-caption max-md:h-9',
            states.includes(s) ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'border-border bg-transparent text-muted-foreground hover:bg-muted',
          )}
        >
          {t(STATE_MSG[s])}
        </button>
      ))}
      <button
        type="button"
        disabled={busy}
        aria-pressed={!!item.lock}
        onClick={() => void run({ op: 'item-lock', name, id: item.id, lock: !item.lock })}
        aria-label={t('dash.outfit.lockToggle', { item: item.text })}
        title={t('dash.outfit.lockHint')}
        data-testid="dash-item-lock"
        className={cn(
          'inline-flex h-7 items-center gap-1 border px-1.5 text-caption max-md:h-9',
          item.lock ? 'border-cta/60 bg-cta/15 text-foreground' : 'border-border bg-transparent text-muted-foreground hover:bg-muted',
        )}
      >
        {item.lock ? <LockSimple className="size-3.5" aria-hidden="true" /> : <LockSimpleOpen className="size-3.5" aria-hidden="true" />}
        {t(item.lock ? 'dash.outfit.locked' : 'dash.outfit.lock')}
      </button>
    </div>
  )
}

/** The card a Dashboard name belongs to in this chat: the chat's own card or a group member, by name. Null: none. */
export function useWardrobeTarget(chatId: string, name: string): { key: string; cardName: string; card: Character } | null {
  const chat = useApp((s) => s.chats.find((c) => c.id === chatId))
  const characters = useApp((s) => s.characters)
  const own = characters.find((c) => c.id === chat?.characterId)
  if (!chat || !own) return null
  const lower = name.trim().toLowerCase()
  const pool = own.isGroup ? (own.members ?? []).map((id) => characters.find((c) => c.id === id)) : [own]
  const card = pool.find((c) => c && c.name.trim().toLowerCase() === lower)
  return card ? { key: wardrobeKey(chat.characterId, card.id, !!own.isGroup), cardName: card.name, card } : null
}

/** "Save to card": the card's wardrobe becomes what the Dashboard shows now (the base keeps no nearby list). */
export function SaveToCardButton({ chatId, name, items }: { chatId: string; name: string; items: DashItem[] }) {
  const t = useT()
  const target = useWardrobeTarget(chatId, name)
  const save = useApp((s) => s.saveWardrobeToCard)
  const shown = wardrobeFromItems(items)
  if (!target || !shown) return null
  const onSave = () => {
    if (save(chatId, target.key, shown)) toast.success(t('dash.outfit.savedToCard', { card: target.cardName }))
    else toast.error(t('dash.outfit.saveToCardFailed'))
  }
  return (
    <Button
      variant="outline"
      size="sm"
      className="mt-1 self-start rounded-none max-md:h-10"
      onClick={onSave}
      title={t('dash.outfit.saveToCardHint', { card: target.cardName })}
      data-testid="dash-outfit-save-card"
    >
      <FloppyDisk aria-hidden="true" />
      {t('dash.outfit.saveToCard')}
    </Button>
  )
}
