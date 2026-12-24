// The wardrobe figure: a neutral body dressed in the drawings of lib/garments.ts. The card editor and the Dashboard share it.
// It is a picture beside a list of real buttons, so parts take a mouse press only and stay out of the tab order.

import { useId } from 'react'
import { cn } from '@/lib/utils'
import { GARMENTS, colorOf, isDrawn, patternOf, shapeOf, type DrawnSlot, type GarmentShape, type Pattern } from '@/lib/garments'
import type { ItemState, SlotKey } from '@/lib/wardrobe'

export interface FigureItem { id: string; slot: SlotKey; label: string; state?: ItemState[]; shape?: string; /** put on since the last reply */ fresh?: boolean }

/** From the skin out. A belt and a tie go under the coat (see layerOf). */
const LAYERS: DrawnSlot[] = ['legwear', 'feet', 'bottom', 'top', 'full', 'outer', 'hands', 'hair', 'accessories', 'face', 'head', 'held']
const UNDER_COAT = ['belt', 'tie']
const layerOf = (slot: DrawnSlot, shape: GarmentShape): number =>
  slot === 'accessories' && UNDER_COAT.includes(shape.id) ? LAYERS.indexOf('outer') - 0.5 : LAYERS.indexOf(slot)

const BODY = 'M73 58H87V80Q112 84 118 104L134 190Q136 214 128 214Q121 214 120 194L104 126L105 180L97 320H84L80 210L76 320H63L55 180L56 126L40 194Q39 214 32 214Q24 214 26 190L42 104Q48 84 73 80Z'
const MIRROR = 'matrix(-1 0 0 1 160 0)'

/** A thing with no colour in its name is grey: a fill of the theme, not a colour we made up. */
const NO_COLOR = 'color-mix(in oklab, var(--muted-foreground) 52%, var(--card))'
const outline = (color: string | null) => (color ? `color-mix(in oklab, ${color} 60%, var(--foreground))` : 'color-mix(in oklab, var(--muted-foreground) 70%, var(--foreground))')

function Paths({ shape, d }: { shape: GarmentShape; d: string }) {
  return (
    <>
      <path d={d} />
      {shape.pair && <path d={d} transform={MIRROR} />}
    </>
  )
}

type Overlay = Pattern | 'wet' | 'torn'

/** The overlays of one drawing. Ids are per drawing: two figures on a page must not share them. */
function Defs({ id, used }: { id: string; used: Set<Overlay> }) {
  if (!used.size) return null
  return (
    <defs>
      {used.has('plaid') && (
        <pattern id={`${id}-plaid`} width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M0 3H12M3 0V12" stroke="white" strokeOpacity=".5" strokeWidth="1.6" />
          <path d="M0 8H12M8 0V12" stroke="black" strokeOpacity=".38" strokeWidth="2.4" />
        </pattern>
      )}
      {used.has('stripes') && (
        <pattern id={`${id}-stripes`} width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M0 2H8" stroke="white" strokeOpacity=".6" strokeWidth="2.4" />
          <path d="M0 6H8" stroke="black" strokeOpacity=".3" strokeWidth="2" />
        </pattern>
      )}
      {used.has('dots') && (
        <pattern id={`${id}-dots`} width="11" height="11" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.7" fill="white" fillOpacity=".75" />
          <circle cx="8.5" cy="8.5" r="1.7" fill="white" fillOpacity=".75" />
        </pattern>
      )}
      {used.has('wet') && (
        <pattern id={`${id}-wet`} width="20" height="24" patternUnits="userSpaceOnUse">
          <path d="M6 3q4 6 0 8q-4-2 0-8ZM15 14q4 6 0 8q-4-2 0-8Z" className="fill-sky-400 stroke-sky-950" strokeWidth=".6" />
        </pattern>
      )}
      {used.has('torn') && (
        <pattern id={`${id}-torn`} width="30" height="34" patternUnits="userSpaceOnUse">
          <path d="M6 5l6 6l-5 3l7 7M22 20l4 5l-4 2l3 5" fill="none" stroke="var(--background)" strokeWidth="2.6" />
        </pattern>
      )}
    </defs>
  )
}

const overlaysOf = (label: string, state: ItemState[] | undefined): Overlay[] => {
  const p = patternOf(label)
  return [...(p ? [p] : []), ...(state?.includes('wet') ? ['wet' as const] : []), ...(state?.includes('torn') ? ['torn' as const] : [])]
}

function Garment({ id, shape, label, state, mark }: { id: string; shape: GarmentShape; label: string; state?: ItemState[]; mark?: 'on' | 'fresh' }) {
  const color = colorOf(label)
  return (
    <>
      <g
        fill={color ?? NO_COLOR}
        stroke={mark === 'on' ? 'var(--cta)' : mark === 'fresh' ? undefined : outline(color)}
        strokeWidth={mark ? 3 : 1.4}
        strokeLinejoin="round"
        className={mark === 'fresh' ? 'stroke-emerald-500' : undefined}
      >
        <Paths shape={shape} d={shape.d} />
      </g>
      {overlaysOf(label, state).map((o) => <g key={o} fill={`url(#${id}-${o})`}><Paths shape={shape} d={shape.d} /></g>)}
      {shape.lines && <g fill="none" stroke={outline(color)} strokeWidth="1.3" strokeLinecap="round" opacity=".75"><Paths shape={shape} d={shape.lines} /></g>}
    </>
  )
}

/** The dressed figure. `active` outlines the parts of one slot (card) or one item (Dashboard); `places` are empty slots that light up under the pointer. */
export function Figure({ items, label, active, places = [], onPick, className }: {
  items: FigureItem[]
  label: string
  active?: { slot?: SlotKey | null; id?: string | null }
  places?: SlotKey[]
  onPick?: (slot: SlotKey, id: string | null) => void
  className?: string
}) {
  const id = useId().replace(/[^\w-]/g, '')
  const drawn = items
    .flatMap((it) => {
      const shape = shapeOf(it.slot, it)
      return shape && isDrawn(it.slot) ? [{ it, shape, z: layerOf(it.slot, shape) }] : []
    })
    .sort((a, b) => a.z - b.z)
  const used = new Set(drawn.flatMap(({ it }) => overlaysOf(it.label, it.state)))
  const isOn = (slot: SlotKey, itemId?: string) => (!!active?.slot && active.slot === slot) || (!!itemId && active?.id === itemId)
  return (
    <svg viewBox="6 -6 150 346" role="img" aria-label={label} className={cn('block h-auto w-full overflow-visible', className)} data-testid="wardrobe-figure">
      <Defs id={id} used={used} />
      <g fill="color-mix(in oklab, var(--muted-foreground) 24%, var(--card))">
        <circle cx="80" cy="42" r="21" />
        <path d={BODY} />
      </g>
      {places.filter(isDrawn).map((slot) => {
        const shape = GARMENTS[slot].shapes[0]!
        return (
          <g
            key={slot}
            onClick={onPick ? () => onPick(slot, null) : undefined}
            strokeWidth="2"
            strokeDasharray="4 4"
            className={cn('cursor-pointer', isOn(slot) ? 'fill-cta/15 stroke-cta' : 'fill-transparent stroke-transparent hover:fill-cta/15 hover:stroke-cta')}
            data-place={slot}
          >
            <Paths shape={shape} d={shape.d} />
          </g>
        )
      })}
      {drawn.map(({ it, shape }) => (
        <g key={it.id} onClick={onPick ? () => onPick(it.slot, it.id) : undefined} className={onPick ? 'cursor-pointer hover:brightness-125' : undefined} data-garment={`${it.slot}.${shape.id}`}>
          <title>{it.label}</title>
          <Garment id={id} shape={shape} label={it.label} state={it.state} mark={isOn(it.slot, it.id) ? 'on' : it.fresh ? 'fresh' : undefined} />
        </g>
      ))}
    </svg>
  )
}

/** One shape of a slot in the colours of a label, for the shape picker. The box is the slot's, so lengths compare. */
export function ShapeThumb({ slot, shape, label }: { slot: DrawnSlot; shape: GarmentShape; label: string }) {
  const id = useId().replace(/[^\w-]/g, '')
  return (
    <svg viewBox={GARMENTS[slot].box} aria-hidden="true" className="h-13 w-15">
      <Defs id={id} used={new Set(overlaysOf(label, undefined))} />
      <Garment id={id} shape={shape} label={label} />
    </svg>
  )
}

/** The square before a name: the colour the figure uses, empty when the name says none. */
export function Swatch({ label, className }: { label: string; className?: string }) {
  const color = colorOf(label)
  return <span aria-hidden="true" className={cn('inline-block size-3 shrink-0 rounded-[4px] border', color ? 'border-foreground/45' : 'border-dashed border-muted-foreground', className)} style={color ? { backgroundColor: color } : undefined} />
}
