import type { GrowthEntry } from '@/components/character/memory-api'

/**
 * Blocks doubled on disk from before a same-title proposal revised the block it repeats (Molfar.Vertep#566): accepted, on,
 * one title in one section, about the same character and for the same story. `keep` maps the newest of each such group to
 * the older ones; `older` is those older ones.
 */
export function growthTwins(entries: GrowthEntry[]): { keep: Map<string, string[]>; older: Set<string> } {
  const groups = new Map<string, GrowthEntry[]>()
  for (const e of entries) {
    const title = (e.title ?? '').trim().toLowerCase()
    if (!title || !e.on || e.state !== 'accepted') continue
    const key = JSON.stringify([e.of ?? '', e.section, e.scope === 'story' ? (e.from?.chatId ?? '') : '', title])
    groups.set(key, [...(groups.get(key) ?? []), e])
  }
  const keep = new Map<string, string[]>()
  const older = new Set<string>()
  for (const list of groups.values()) {
    if (list.length < 2) continue
    const [newest, ...rest] = [...list].sort((a, b) => b.at - a.at)
    keep.set(newest.id, rest.map((e) => e.id))
    for (const e of rest) older.add(e.id)
  }
  return { keep, older }
}
