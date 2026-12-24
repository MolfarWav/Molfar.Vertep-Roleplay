// The card editor's Wardrobe section (Block 2C): the card's base wardrobe (`studio.wardrobe`) by slot. Body slots (hair, makeup,
// marks) first, then what is worn. A chat starts from this base; the Dashboard's "Save to card" writes it back from a chat.

import { useState } from 'react'
import { X } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useT } from '@/hooks/use-t'
import type { Character } from '@/lib/types'
import { SLOT_MSG } from '@/lib/wardrobe-i18n'
import { BODY_SLOTS, LABEL_MAX, WORN_SLOTS, baseOf, cardWardrobe, emptyWardrobe, isMulti, itemsIn, nextWardrobeId, putItem, removeItem, type SlotKey, type Wardrobe } from '@/lib/wardrobe'

/** One slot: its items as chips (x takes one out) and a field that puts a new one on (Enter). */
function SlotRow({ slot, w, onChange }: { slot: SlotKey; w: Wardrobe; onChange: (w: Wardrobe) => void }) {
  const t = useT()
  const [text, setText] = useState('')
  const items = itemsIn(w, slot)
  const label = t(SLOT_MSG[slot])
  const add = () => {
    const next = text.trim()
    if (!next) return
    onChange(baseOf(putItem(w, slot, { id: nextWardrobeId(w), label: next })))
    setText('')
  }
  return (
    <div className="grid min-w-0 grid-cols-[8.5rem_minmax(0,1fr)] items-start gap-2 max-sm:grid-cols-1 max-sm:gap-1" data-testid={`wardrobe-slot-${slot}`}>
      <span className="pt-1.5 text-xs text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-1">
        {items.map((i) => (
          <span key={i.id} className="inline-flex max-w-full items-center gap-1 border border-border bg-muted py-px pr-0.5 pl-1.5 text-body leading-snug break-words">
            {i.label}
            <button
              type="button"
              onClick={() => onChange(baseOf(removeItem(w, i.id)))}
              aria-label={t('ce.wardrobe.remove', { item: i.label })}
              title={t('ce.wardrobe.remove', { item: i.label })}
              className="inline-flex size-6 items-center justify-center text-muted-foreground hover:text-destructive"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </span>
        ))}
        {(isMulti(slot) || items.length === 0) && (
          <Input
            value={text}
            maxLength={LABEL_MAX}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }}
            onBlur={add}
            placeholder={t('ce.wardrobe.add')}
            aria-label={t('ce.wardrobe.addTo', { slot: label })}
            className="h-8 min-w-32 flex-1 text-body max-md:h-10"
          />
        )}
      </div>
    </div>
  )
}

export function WardrobeEditor({ c, up }: { c: Character; up: (patch: Partial<Character>) => void }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  // no base yet: the card's Attire line is what chats start from, so it is shown (and saved on the first edit)
  const fromAttire = !c.wardrobe
  const w = cardWardrobe(c) ?? emptyWardrobe()
  const onChange = (next: Wardrobe) => up({ wardrobe: next })
  // a card without any clothes gets one button, not 17 empty fields; it opens the same editor
  const filled = [...BODY_SLOTS, ...WORN_SLOTS].some((s) => itemsIn(w, s).length > 0)
  if (!filled && !open) {
    return (
      <Button variant="outline" size="sm" className="w-fit" onClick={() => setOpen(true)} data-testid="wardrobe-open">
        {t('ce.wardrobe.start')}
      </Button>
    )
  }
  return (
    <div className="flex flex-col gap-3" data-testid="wardrobe-editor">
      <h3 className="text-sm font-semibold">{t('ce.wardrobe.start')}</h3>
      <p className="text-xs text-muted-foreground">{t(fromAttire && cardWardrobe(c) ? 'ce.wardrobe.fromAttire' : 'ce.wardrobe.hint')}</p>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium">{t('ce.wardrobe.body')}</span>
        {BODY_SLOTS.map((s) => <SlotRow key={s} slot={s} w={w} onChange={onChange} />)}
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium">{t('ce.wardrobe.worn')}</span>
        {WORN_SLOTS.filter((s) => s !== 'held').map((s) => <SlotRow key={s} slot={s} w={w} onChange={onChange} />)}
      </div>
    </div>
  )
}
