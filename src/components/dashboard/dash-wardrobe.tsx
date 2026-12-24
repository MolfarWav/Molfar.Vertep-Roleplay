// Wardrobe slots on the Dashboard (Block 2C): the worn things grouped by slot with their state marks, the slot and state
// controls of the card's edit mode, and "Save to card". The live copy is the Dashboard sensor's items; the card changes only
// when the user saves (store.saveWardrobeToCard).

import { useState } from 'react'
import { toast } from 'sonner'
import { FloppyDisk, LockSimple, LockSimpleOpen } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useT } from '@/hooks/use-t'
import { useApp } from '@/lib/store'
import { SLOT_MSG, STATE_MSG, DASH_HIDDEN_SLOTS } from '@/lib/wardrobe-i18n'
import { ITEM_STATES, SLOTS, itemsIn, wardrobeFromItems, wardrobeKey, type ItemState, type SlotKey } from '@/lib/wardrobe'
import type { DashItem } from '@/lib/dashboard'
import type { NotesAct } from './dash-context'

/** The slots the sensor's items fill, in the model's order, without the body slots the Dashboard does not show. */
export function wornSlots(items: DashItem[]): { slot: SlotKey; items: { id: string; label: string; state?: ItemState[] }[] }[] {
  const w = wardrobeFromItems(items.filter((i) => i.kind === 'wear'))
  if (!w) return []
  return SLOTS.filter((s) => s !== 'held' && !DASH_HIDDEN_SLOTS.includes(s)).map((slot) => ({ slot, items: itemsIn(w, slot) })).filter((g) => g.items.length > 0)
}

/** "Wearing", by slot: a small slot name, then the chips; a state is a muted mark after the name. */
export function SlotRows({ items }: { items: DashItem[] }) {
  const t = useT()
  const groups = wornSlots(items)
  const locked = new Set(items.filter((i) => i.lock).map((i) => i.id))
  return (
    <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2 gap-y-1" data-testid="dash-outfit-slots">
      {groups.map((g) => (
        <div key={g.slot} className="contents">
          <dt className="text-caption whitespace-nowrap text-muted-foreground">{t(SLOT_MSG[g.slot])}</dt>
          <dd className="flex min-w-0 flex-wrap gap-1">
            {g.items.map((i) => (
              <span key={i.id} className="inline-flex max-w-full items-center gap-1 border border-border bg-muted px-1.5 py-px text-caption leading-snug break-words text-foreground">
                {locked.has(i.id) && <LockSimple className="size-3 shrink-0 text-muted-foreground" aria-label={t('dash.outfit.locked')} />}
                {i.label}
                {i.state?.length ? <span className="text-caption text-amber-700 dark:text-amber-300">({i.state.map((s) => t(STATE_MSG[s])).join(', ')})</span> : null}
              </span>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  )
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
      <select
        value={slot}
        disabled={busy}
        onChange={(e) => void run({ op: 'item-slot', name, id: item.id, slot: e.target.value })}
        aria-label={t('dash.outfit.slotLabel', { item: item.text })}
        className="h-7 min-w-0 rounded-none border border-border bg-card px-1 text-caption max-md:h-9"
      >
        {SLOTS.filter((s) => s !== 'held').map((s) => <option key={s} value={s}>{t(SLOT_MSG[s])}</option>)}
      </select>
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
function useWardrobeTarget(chatId: string, name: string): { key: string; cardName: string } | null {
  const chat = useApp((s) => s.chats.find((c) => c.id === chatId))
  const characters = useApp((s) => s.characters)
  const own = characters.find((c) => c.id === chat?.characterId)
  if (!chat || !own) return null
  const lower = name.trim().toLowerCase()
  const pool = own.isGroup ? (own.members ?? []).map((id) => characters.find((c) => c.id === id)) : [own]
  const card = pool.find((c) => c && c.name.trim().toLowerCase() === lower)
  return card ? { key: wardrobeKey(chat.characterId, card.id, !!own.isGroup), cardName: card.name } : null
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
