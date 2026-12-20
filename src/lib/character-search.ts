// The Characters list's search and its Creator filter. Pure, so the list and the tests share one definition.

export interface SearchableCard {
  name: string
  /** Card v3 `nickname`: what the chat calls the character. */
  nickname?: string
  /** The card's author (`creator`). */
  creator?: string
  tags: string[]
}

/** Creator names compare without case and outer spaces: "Anon " and "anon" are one author. */
export const creatorKey = (name: string | undefined): string => (name ?? '').trim().toLowerCase()

/** Every word typed is somewhere in the name, the nickname, the creator, a tag or `text` (the description). */
export function cardMatches(c: SearchableCard, query: string, text = ''): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = [c.name, c.nickname ?? '', c.creator ?? '', ...c.tags, text].join('\n').toLowerCase()
  return words.every((w) => hay.includes(w))
}

/** The creators of these cards with how many cards each wrote: most cards first, then by name.
 *  The name shown is the first spelling met. Cards with no creator are left out. */
export function creatorsOf(cards: Pick<SearchableCard, 'creator'>[]): { key: string; name: string; count: number }[] {
  const seen = new Map<string, { key: string; name: string; count: number }>()
  for (const c of cards) {
    const key = creatorKey(c.creator)
    if (!key) continue
    const row = seen.get(key)
    if (row) row.count++
    else seen.set(key, { key, name: c.creator!.trim(), count: 1 })
  }
  return [...seen.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}
