// The Creator's two models (#629): one invents (concepts), one writes (the card and its layers). '' = the card tasks
// chain (Settings, Card tasks). Kept in this browser until a Creator block joins Settings, Model.

export interface CreatorModels { ideas: string; writing: string }
const KEY = 'rp.creator.models'
const REF = /^[^\s]{1,200}$/

/** The saved picks; anything unreadable is the default. */
export function loadCreatorModels(store: Pick<Storage, 'getItem'> | null = globalThis.localStorage ?? null): CreatorModels {
  try {
    const raw = JSON.parse(store?.getItem(KEY) ?? 'null') as Partial<CreatorModels> | null
    const pick = (v: unknown) => (typeof v === 'string' && REF.test(v) ? v : '')
    return { ideas: pick(raw?.ideas), writing: pick(raw?.writing) }
  } catch {
    return { ideas: '', writing: '' }
  }
}

export function saveCreatorModels(m: CreatorModels, store: Pick<Storage, 'setItem'> | null = globalThis.localStorage ?? null): void {
  try { store?.setItem(KEY, JSON.stringify(m)) } catch { /* private mode: the picks last this session only */ }
}
