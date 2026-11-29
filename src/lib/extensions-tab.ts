// Open Extensions on a given tab (#268: "No image connection" landed on the first tab, Regex, not on Image Generation).
// A fresh Extensions view takes the pending tab when it mounts; one already on screen hears the event.

const EVENT = 'rp:extensions-tab'
let pending: string | null = null

/** Remember the tab and switch to Extensions (`setView` is the store's). */
export function openExtensionsAt(tab: string, setView: (v: 'extensions') => void): void {
  pending = tab
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENT, { detail: tab }))
  setView('extensions')
}

/** The tab asked for since the last call, once. */
export function takeExtensionsTab(): string | null {
  const tab = pending
  pending = null
  return tab
}

/** For a mounted Extensions view: called with the tab whenever one is asked for. */
export function onExtensionsTab(fn: (tab: string) => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const h = (e: Event) => {
    const tab = (e as CustomEvent<string>).detail
    if (typeof tab === 'string') { pending = null; fn(tab) }
  }
  window.addEventListener(EVENT, h)
  return () => window.removeEventListener(EVENT, h)
}
