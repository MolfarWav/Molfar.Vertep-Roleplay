import { useState } from 'react'
import { Clock, Flag, Heart, Hourglass, MapPin, Notebook, PushPin, Sparkle, TShirt, UsersThree, Pulse } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/use-t'
import { layoutChanged } from '@/lib/layout-history'
import { loadLayout, saveLayout } from '@/lib/layout-store'
import { cn } from '@/lib/utils'
import { TONE } from './dash-common'

export const PIN_BLOCKS = {
  clock: ['dash.tab.scene', Clock, 'scene'],
  people: ['dash.present', UsersThree, 'people'],
  changes: ['dash.since.title', Sparkle, 'scene'],
  attitude: ['dash.attitude', Heart, 'people'],
  quests: ['dash.threads', Flag, 'plot'],
  meanwhile: ['world.mw.title', Hourglass, 'plot'],
  here: ['dash.tab.here', MapPin, 'place'],
  mood: ['dash.pulse', Pulse, 'scene'],
  outfit: ['dash.outfit.title', TShirt, 'thing'],
  notes: ['dash.tab.notes', Notebook, 'memory'],
} as const
export type DashPin = keyof typeof PIN_BLOCKS
const ALL_PINS = Object.keys(PIN_BLOCKS) as DashPin[]
const DEFAULTS: DashPin[] = ['clock', 'people', 'changes', 'attitude', 'quests']
const KEY = 'rp.dashStripPins'
/** The strip's "Customize layout" scope (dash-strip.tsx). */
export const STRIP_LAYOUT = 'scene.strip.v3'

function readPins(): DashPin[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (Array.isArray(stored)) return ALL_PINS.filter((id) => stored.includes(id))
  } catch { /* No persistent storage or invalid preferences. */ }
  return DEFAULTS
}

/** Like the width, this preference belongs to the display, independent of the scene. */
export function useStripPins() {
  const [pins, setPins] = useState(readPins)
  const save = (next: DashPin[]) => {
    // a block put away in the strip's layout ("Change with Molfar") and pinned again is wanted back
    const now = loadLayout(STRIP_LAYOUT)
    const back = (now.hidden ?? []).filter((id) => next.includes(id as DashPin) && !pins.includes(id as DashPin))
    if (back.length) { saveLayout(STRIP_LAYOUT, { ...now, hidden: now.hidden!.filter((id) => !back.includes(id)) }); layoutChanged() }
    setPins(next)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* Keep the current session usable. */ }
  }
  return { pins, save }
}

export function PinPicker({ pins, save }: ReturnType<typeof useStripPins>) {
  const t = useT()
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border p-3" role="group" aria-label={t('dash.strip.pins')}>
      {ALL_PINS.map((id) => {
        const active = pins.includes(id)
        const [label, Icon, tone] = PIN_BLOCKS[id]
        return (
          <Button
            key={id}
            size="sm"
            variant="outline"
            className={cn('rounded-none max-md:min-h-10', active && [TONE[tone].text, 'border-current'])}
            aria-pressed={active}
            onClick={() => save(active ? pins.filter((p) => p !== id) : [...pins, id])}
          >
            <Icon aria-hidden="true" />
            {t(label)}
            {active && <PushPin weight="fill" aria-hidden="true" />}
          </Button>
        )
      })}
      <Button size="sm" variant="ghost" onClick={() => save(DEFAULTS)}>{t('dash.set.reset')}</Button>
    </div>
  )
}
