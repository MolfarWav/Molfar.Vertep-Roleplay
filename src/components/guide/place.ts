// Where the user is, as far as the guide cares: a screen reports its place while it is
// mounted. A tiny module store (not the app store): the newest report wins, and when it
// goes away the one under it (a chat under the Canvas drawer) is current again.
import { useEffect, useSyncExternalStore } from 'react'
import type { Place } from '@/lib/guide'

interface Entry { place: Place }

let stack: Entry[] = []
let current: Place | null = null
/** every place on screen, bottom to top; a new array only when it changed */
let open: readonly Place[] = []
const listeners = new Set<() => void>()

const publish = () => {
  const places = stack.map((e) => e.place)
  if (places.length === open.length && places.every((p, i) => p === open[i])) return
  open = places
  current = places[places.length - 1] ?? null
  for (const l of listeners) l()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

/** The screen that draws `place` calls this; `ready` false = it is mounted but not
 *  showing its content yet (loading, empty), so no tour should start on it. */
export function useGuidePlace(place: Place, ready = true): void {
  useEffect(() => {
    if (!ready) return
    const entry: Entry = { place }
    stack.push(entry)
    publish()
    return () => {
      stack = stack.filter((e) => e !== entry)
      publish()
    }
  }, [place, ready])
}

/** The place the user is on now, or null. */
export function useCurrentPlace(): Place | null {
  return useSyncExternalStore(subscribe, () => current, () => null)
}

const NONE: readonly Place[] = []

/** Every place on screen now, the newest last: a window behind another one still shows its place. */
export function useOpenPlaces(): readonly Place[] {
  return useSyncExternalStore(subscribe, () => open, () => NONE)
}
