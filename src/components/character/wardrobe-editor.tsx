// The card editor's Wardrobe section: the card's base wardrobe (`studio.wardrobe`) on a figure (Molfar.Vertep#715). One line
// dresses it at once; a press on a place (a part of the figure or its tile) opens one field for that place. A chat starts from
// this base; the Dashboard's "Save to card" writes it back from a chat.

import { useState, type FormEvent } from 'react'
import { ArrowCounterClockwise, BaseballCap, Boot, Check, CoatHanger, Diamond, Dress, Eyeglasses, Fingerprint, Hand, HandGrabbing, Hoodie, MagicWand, PaintBrush, Pants, Plus, Scissors, Sock, Trash, TShirt, X, type Icon } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useT } from '@/hooks/use-t'
import { cn } from '@/lib/utils'
import type { Character } from '@/lib/types'
import { GARMENTS, autoShape, colorOf, isDrawn, shapeOf } from '@/lib/garments'
import { EXAMPLE_MSG, SHAPE_MSG, SLOT_MSG } from '@/lib/wardrobe-i18n'
import { LABEL_MAX, SLOTS, baseOf, cardWardrobe, dressFromLine, editItem, emptyWardrobe, isMulti, itemsIn, nextWardrobeId, putItem, removeItem, statesOf, type SlotKey, type Wardrobe } from '@/lib/wardrobe'
import { Figure, ShapeThumb, Swatch, type FigureItem } from './figure'

const ICONS: Record<SlotKey, Icon> = {
  hair: Scissors, makeup: PaintBrush, marks: Fingerprint, head: BaseballCap, face: Eyeglasses, outer: Hoodie, top: TShirt, bottom: Pants, full: Dress,
  underTop: CoatHanger, underBottom: CoatHanger, legwear: Sock, feet: Boot, hands: Hand, accessories: Diamond, held: HandGrabbing,
}
const LEFT: SlotKey[] = ['head', 'face', 'outer', 'top', 'hands']
const RIGHT: SlotKey[] = ['accessories', 'full', 'bottom', 'legwear', 'feet']
const LOOKS: SlotKey[] = ['hair', 'makeup', 'marks']
const UNDER: SlotKey[] = ['underTop', 'underBottom']

/** Put a new thing on in a card base; what it replaces is gone (a card keeps no "nearby"). */
const putOn = (w: Wardrobe, slot: SlotKey, label: string): Wardrobe => {
  const state = statesOf(label)
  return baseOf(putItem(w, slot, { id: nextWardrobeId(w), label, ...(state.length ? { state } : {}) }))
}
/** Correct a name. A drawing picked by hand stays, unless the new name asks for another one than the old did. */
const rename = (w: Wardrobe, slot: SlotKey, id: string, label: string): Wardrobe => {
  const old = itemsIn(w, slot).find((i) => i.id === id)
  const same = !!old && autoShape(slot, old.label)?.id === autoShape(slot, label)?.id
  return editItem(w, id, { label, ...(same ? {} : { shape: '' }) })
}
/** What putting a thing in `slot` would take off, in words. */
const pushedOut = (w: Wardrobe, slot: SlotKey): string[] => {
  const left = new Set(SLOTS.flatMap((s) => itemsIn(putOn(w, slot, '?'), s).map((i) => i.id)))
  return SLOTS.filter((s) => s !== slot).flatMap((s) => itemsIn(w, s)).filter((i) => !left.has(i.id)).map((i) => i.label)
}

const figureItems = (w: Wardrobe): FigureItem[] => SLOTS.flatMap((slot) => itemsIn(w, slot).map((i) => ({ ...i, slot })))

/** A place beside the figure: what is in it, or its name with a plus. */
function SlotTile({ slot, w, open, onOpen }: { slot: SlotKey; w: Wardrobe; open: boolean; onOpen: () => void }) {
  const t = useT()
  const items = itemsIn(w, slot)
  const Glyph = ICONS[slot]
  const underDress = (slot === 'top' || slot === 'bottom') && itemsIn(w, 'full').length > 0
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-expanded={open}
      data-testid={`wardrobe-slot-${slot}`}
      className={cn(
        'flex min-h-12 w-full min-w-0 items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring',
        items.length ? 'border-border bg-muted/60 hover:bg-muted' : 'border-dashed border-border text-muted-foreground hover:border-cta/60 hover:text-foreground',
        open && 'border-solid border-cta',
      )}
    >
      <Glyph className="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className={cn('block', items.length ? 'text-caption text-muted-foreground' : 'text-sm')}>{t(SLOT_MSG[slot])}</span>
        {items.map((i) => (
          <span key={i.id} className="flex items-start gap-1.5 text-sm leading-snug font-semibold break-words text-foreground">
            <Swatch label={i.label} className="mt-1" />
            <span className="min-w-0 break-words">{i.label}</span>
          </span>
        ))}
        {!items.length && underDress && <span className="block text-caption">{t('ce.wardrobe.full')}</span>}
      </span>
      {!items.length && <Plus className="size-3.5 shrink-0" aria-hidden="true" />}
    </button>
  )
}

/** The one open place: its field, its things, and the shapes to pick from. The figure follows the text while it is typed. */
function SlotEditor({ slot, w, text, setText, onChange, onClose }: { slot: SlotKey; w: Wardrobe; text: string; setText: (s: string) => void; onChange: (w: Wardrobe) => void; onClose: () => void }) {
  const t = useT()
  const multi = isMulti(slot)
  const items = itemsIn(w, slot)
  const own = multi ? undefined : items[0]
  const Glyph = ICONS[slot]
  const label = text.trim()
  /** The wardrobe with the typed name in it: a new thing, or the corrected name of the one that is there. */
  const applied = (): Wardrobe => (!label || label === own?.label ? w : own ? rename(w, slot, own.id, label) : putOn(w, slot, label))
  const commit = () => {
    const next = applied()
    if (next !== w) onChange(next)
    if (multi) setText('')
    return next
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    commit()
    if (!multi) onClose()
  }
  const shown = !multi && isDrawn(slot) && label ? { label, shape: itemsIn(applied(), slot)[0]?.shape } : null
  const current = shown && isDrawn(slot) ? shapeOf(slot, shown) : null
  const pick = (id: string) => {
    const next = commit()
    const it = itemsIn(next, slot)[0]
    if (it) onChange(editItem(next, it.id, { shape: autoShape(slot, it.label)?.id === id ? '' : id }))
  }
  const off = own || multi ? [] : pushedOut(w, slot)
  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-cta bg-card p-3" data-testid="wardrobe-slot-editor">
      <div className="flex items-center gap-2">
        <Glyph className="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="mr-auto min-w-0 truncate text-sm font-semibold">{t(SLOT_MSG[slot])}</span>
        {own && (
          <Button type="button" variant="ghost" size="sm" className="max-md:h-10" onClick={() => { onChange(baseOf(removeItem(w, own.id))); onClose() }} aria-label={t('ce.wardrobe.remove', { item: own.label })}>
            <Trash aria-hidden="true" />
            {t('ce.wardrobe.takeOff')}
          </Button>
        )}
        <Button type="button" variant="ghost" size="icon-sm" className="max-md:size-10" onClick={() => { commit(); onClose() }} aria-label={t('ce.wardrobe.close')} title={t('ce.wardrobe.close')}>
          <X aria-hidden="true" />
        </Button>
      </div>
      {multi && items.length > 0 && (
        <ul className="flex min-w-0 flex-wrap gap-1.5">
          {items.map((i) => (
            <li key={i.id} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-border bg-muted/60 py-0.5 pr-0.5 pl-2 text-sm">
              <Swatch label={i.label} />
              <span className="min-w-0 break-words">{i.label}</span>
              <Button type="button" variant="ghost" size="icon-xs" className="max-md:size-9" onClick={() => onChange(baseOf(removeItem(w, i.id)))} aria-label={t('ce.wardrobe.remove', { item: i.label })} title={t('ce.wardrobe.remove', { item: i.label })}>
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form className="flex min-w-0 gap-2" onSubmit={submit}>
        <Input
          autoFocus
          value={text}
          maxLength={LABEL_MAX}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() } }}
          placeholder={t(EXAMPLE_MSG[slot])}
          aria-label={t('ce.wardrobe.addTo', { slot: t(SLOT_MSG[slot]) })}
          className="h-9 min-w-0 flex-1 max-md:h-11"
        />
        <Button type="submit" className="max-md:h-11" disabled={multi && !label}>
          {multi ? <Plus aria-hidden="true" /> : <Check aria-hidden="true" />}
          {t(multi || !own ? 'ce.wardrobe.addItem' : 'ce.wardrobe.done')}
        </Button>
      </form>
      {off.length > 0 && <p className="text-caption text-muted-foreground">{t('ce.wardrobe.takesOff', { items: off.join(', ') })}</p>}
      {shown && isDrawn(slot) && (
        <>
          <div role="group" aria-label={t('ce.wardrobe.shape')} className="flex min-w-0 gap-1.5 overflow-x-auto p-0.5" data-testid="wardrobe-shapes">
            {GARMENTS[slot].shapes.map((s) => {
              const name = SHAPE_MSG[`${slot}.${s.id}`]
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={s.id === current?.id}
                  onClick={() => pick(s.id)}
                  className={cn(
                    'flex w-21 shrink-0 flex-col items-center gap-1 rounded-lg border px-1 py-1.5 text-center text-caption leading-tight outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
                    s.id === current?.id ? 'border-cta bg-cta/10 text-foreground' : 'border-border text-muted-foreground',
                  )}
                >
                  <ShapeThumb slot={slot} shape={s} label={label} />
                  {name ? t(name) : s.id}
                </button>
              )
            })}
          </div>
          <p className="text-caption text-muted-foreground">{t(colorOf(label) ? 'ce.wardrobe.shapeHint' : 'ce.wardrobe.noColor')}</p>
        </>
      )}
    </div>
  )
}

/** Hair, makeup, marks and underwear: rarely filled, so a row of small buttons under the figure. */
function SmallSlots({ title, slots, w, open, onOpen }: { title: string; slots: SlotKey[]; w: Wardrobe; open: SlotKey | null; onOpen: (s: SlotKey) => void }) {
  const t = useT()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{title}</span>
      <div className="flex min-w-0 flex-wrap gap-1.5">
        {slots.map((s) => {
          const items = itemsIn(w, s)
          return (
            <Button key={s} type="button" variant="outline" size="sm" className={cn('h-auto min-h-8 max-w-full whitespace-normal max-md:min-h-11', items.length ? '' : 'border-dashed font-normal text-muted-foreground', open === s && 'border-cta')} aria-expanded={open === s} onClick={() => onOpen(s)} data-testid={`wardrobe-slot-${s}`}>
              {items.length ? null : <Plus aria-hidden="true" />}
              {t(SLOT_MSG[s])}
              {items.length > 0 && <span className="min-w-0 text-left font-semibold break-words">{items.map((i) => i.label).join(', ')}</span>}
            </Button>
          )
        })}
      </div>
    </div>
  )
}

export function WardrobeEditor({ c, up }: { c: Character; up: (patch: Partial<Character>) => void }) {
  const t = useT()
  const [slot, setSlot] = useState<SlotKey | null>(null)
  const [text, setText] = useState('')
  const [line, setLine] = useState('')
  const [note, setNote] = useState<{ text: string; before: Wardrobe | undefined } | null>(null)
  // no base yet: the card's Attire line is what chats start from, so it is shown (and saved on the first edit)
  const w = cardWardrobe(c) ?? emptyWardrobe()
  const filled = SLOTS.some((s) => itemsIn(w, s).length > 0)
  const change = (next: Wardrobe) => { setNote(null); up({ wardrobe: next }) }
  const open = (s: SlotKey) => {
    const next = s === slot ? null : s
    setSlot(next)
    setText(next && !isMulti(next) ? itemsIn(w, next)[0]?.label ?? '' : '')
  }
  const dress = (e: FormEvent) => {
    e.preventDefault()
    if (!line.trim()) return
    const r = dressFromLine(w, line)
    if (!r.put) return
    up({ wardrobe: r.wardrobe })
    const say = [t('ce.wardrobe.sorted', { n: r.put }), r.odd.length ? t('ce.wardrobe.odd', { items: r.odd.join(', ') }) : '', r.off.length ? t('ce.wardrobe.off', { items: r.off.join(', ') }) : '']
    setNote({ text: say.filter(Boolean).join(' '), before: c.wardrobe })
    setLine('')
  }
  const clear = () => {
    up({ wardrobe: emptyWardrobe() })
    setNote({ text: t('ce.wardrobe.cleared'), before: c.wardrobe })
    setSlot(null)
  }
  // the figure shows the typed name before it is saved
  const typed = slot && !isMulti(slot) ? text.trim() : ''
  const own = slot ? itemsIn(w, slot)[0] : undefined
  const preview = slot && typed && typed !== own?.label ? (own ? rename(w, slot, own.id, typed) : putOn(w, slot, typed)) : w
  const empty = [...LEFT, ...RIGHT].filter((s) => !itemsIn(preview, s).length)
  return (
    <div className="@container flex min-w-0 flex-col gap-3" data-testid="wardrobe-editor">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <h3 className="mr-auto text-sm font-semibold">{t('ce.wardrobe.start')}</h3>
        {filled && (
          <Button type="button" variant="ghost" size="sm" className="max-md:h-10" onClick={clear} data-testid="wardrobe-clear">
            <Trash aria-hidden="true" />
            {t('ce.wardrobe.clear')}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t(!c.wardrobe && filled ? 'ce.wardrobe.fromAttire' : 'ce.wardrobe.hint')}</p>
      {slot ? (
        <SlotEditor key={slot} slot={slot} w={w} text={text} setText={setText} onChange={change} onClose={() => { setSlot(null); setText('') }} />
      ) : (
        <form className="flex min-w-0 flex-col gap-1.5" onSubmit={dress}>
          <div className="flex min-w-0 gap-2">
            <Input value={line} maxLength={600} onChange={(e) => setLine(e.target.value)} placeholder={t('ce.wardrobe.lineExample')} aria-label={t('ce.wardrobe.line')} className="h-9 min-w-0 flex-1 max-md:h-11" data-testid="wardrobe-line" />
            <Button type="submit" className="max-md:h-11" disabled={!line.trim()}>
              <MagicWand aria-hidden="true" />
              {t('ce.wardrobe.sort')}
            </Button>
          </div>
          {note ? (
            <p role="status" className="text-caption text-foreground">
              {note.text}{' '}
              <Button type="button" variant="link" size="sm" className="h-auto p-0 max-md:min-h-10" onClick={() => { up({ wardrobe: note.before }); setNote(null) }}>
                <ArrowCounterClockwise aria-hidden="true" />
                {t('ce.wardrobe.undo')}
              </Button>
            </p>
          ) : <p className="text-caption text-muted-foreground">{t('ce.wardrobe.lineHint')}</p>}
        </form>
      )}
      <div className="grid min-w-0 grid-cols-2 items-start gap-x-2 gap-y-3 @xl:grid-cols-[minmax(0,1fr)_11.5rem_minmax(0,1fr)] @xl:items-center @xl:gap-x-4">
        <div className="col-span-2 mx-auto w-28 @xl:order-2 @xl:col-span-1 @xl:w-full">
          <Figure items={figureItems(preview)} label={t('ce.wardrobe.figure')} active={{ slot }} places={empty} onPick={open} />
        </div>
        <div className="flex min-w-0 flex-col gap-2 @xl:order-1">{LEFT.map((s) => <SlotTile key={s} slot={s} w={w} open={slot === s} onOpen={() => open(s)} />)}</div>
        <div className="flex min-w-0 flex-col gap-2 @xl:order-3">{RIGHT.map((s) => <SlotTile key={s} slot={s} w={w} open={slot === s} onOpen={() => open(s)} />)}</div>
      </div>
      <SmallSlots title={t('ce.wardrobe.body')} slots={LOOKS} w={w} open={slot} onOpen={open} />
      <SmallSlots title={t('ce.wardrobe.under')} slots={UNDER} w={w} open={slot} onOpen={open} />
      {/* only a chat's "Save to card" puts something here */}
      {itemsIn(w, 'held').length > 0 && <SmallSlots title={t('ce.wardrobe.also')} slots={['held']} w={w} open={slot} onOpen={open} />}
    </div>
  )
}
