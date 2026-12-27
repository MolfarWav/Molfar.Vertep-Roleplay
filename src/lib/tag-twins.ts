// Tags that differ only in letter case ("academy" and "Academy", "Маги" and "маги"): cards from different sources
// write the same tag differently, so the Filter lists it twice and each half finds only its own cards (#712).
// Pure: the groups, a card's tags after a merge and after its undo, and the tag list's records. The saving is in
// components/tags/tag-twins.tsx.

import type { Tag } from './types'

export interface TagTwins {
  /** the spelling that stays: the one most cards use; a tie goes to the one listed first */
  keep: string
  /** every spelling with the number of cards that carry it, the kept one first */
  names: { name: string; n: number }[]
  /** how many cards a merge changes: those that carry a spelling other than the kept one */
  cards: number
}

type Tagged = { tags: readonly string[] }

/** Two spellings of one tag have the same key. Works for any alphabet; "й" typed as one sign or two is the same letter. */
export const tagKey = (name: string): string => name.normalize('NFC').toLowerCase()

/** The groups of tags that differ only in letter case. `listed` = the tag list's names in its order; a tag that is only on cards comes after them. */
export function tagTwins(cards: readonly Tagged[], listed: readonly string[]): TagTwins[] {
  const groups = new Map<string, Map<string, number>>()
  const spelling = (name: string) => {
    if (!name.trim()) return null
    const key = tagKey(name)
    const names = groups.get(key) ?? new Map<string, number>()
    groups.set(key, names)
    if (!names.has(name)) names.set(name, 0)
    return names
  }
  for (const name of listed) spelling(name)
  for (const c of cards) for (const name of new Set(c.tags)) {
    const names = spelling(name)
    if (names) names.set(name, names.get(name)! + 1)
  }
  const out = new Map<string, TagTwins>()
  for (const [key, found] of groups) {
    if (found.size < 2) continue
    // the sort is stable: spellings with the same count keep the order they were listed in
    const names = [...found].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n)
    out.set(key, { keep: names[0].name, names, cards: 0 })
  }
  // one pass over the cards, whatever the number of groups: a library may hold thousands of cards
  const wrong = new Map([...out.values()].flatMap((g) => g.names.slice(1).map((x) => [x.name, g] as const)))
  if (wrong.size) for (const c of cards) for (const g of new Set(c.tags.map((t) => wrong.get(t)))) if (g) g.cards++
  return [...out.values()]
}

/** A card's tags with every spelling of `keep` written as `keep`, once, where the first of them stood. Null = nothing to change. */
export function mergedTags(tags: readonly string[], keep: string): string[] | null {
  const key = tagKey(keep)
  if (!tags.some((t) => t !== keep && tagKey(t) === key)) return null
  const out: string[] = []
  for (const t of tags) {
    if (tagKey(t) !== key) out.push(t)
    else if (!out.includes(keep)) out.push(keep)
  }
  return out
}

/** The undo for one card: `before` when nothing touched its tags since; else only the kept spelling goes back to what the card had. Null = nothing to undo. */
export function unmergedTags(now: readonly string[], before: readonly string[], keep: string): string[] | null {
  const after = mergedTags(before, keep)
  if (!after) return null
  if (after.length === now.length && after.every((t, i) => t === now[i])) return [...before]
  if (!now.includes(keep)) return null
  const own = before.filter((t) => tagKey(t) === tagKey(keep))
  return [...new Set(now.flatMap((t) => (t === keep ? own : [t])))]
}

const inList = (t: Tag, scope: Tag['scope']) => t.scope === scope

/**
 * The tag list after a merge: one record is left, with the kept spelling. It is the kept spelling's own record (its colour and
 * visibility); when that spelling was only on cards, the first of the others takes its name. A group with a folder stays a folder, or
 * its cards would drop out of the row above the list. `still` = spellings that some card kept because its save failed: their
 * records stay. The other section's tags (`scope`) are left alone.
 */
export function mergedRecords(tags: readonly Tag[], keep: string, scope?: Tag['scope'], still: ReadonlySet<string> = new Set()): Tag[] {
  const key = tagKey(keep)
  const group = tags.filter((t) => inList(t, scope) && tagKey(t.name) === key).sort((a, b) => a.order - b.order)
  if (!group.some((t) => t.name !== keep)) return [...tags]
  const survivor = group.find((t) => t.name === keep) ?? group.find((t) => !still.has(t.name))
  const asFolder = group.some((t) => t.asFolder)
  return tags.flatMap((t) => {
    if (t === survivor) return [{ ...t, name: keep, asFolder }]
    return group.includes(t) && t.name !== keep && !still.has(t.name) ? [] : [t]
  })
}

/** The undo for the list: the group's records as they were in `before`, the rest as it is now. */
export function unmergedRecords(now: readonly Tag[], before: readonly Tag[], keep: string, scope?: Tag['scope']): Tag[] {
  const key = tagKey(keep)
  const old = before.filter((t) => inList(t, scope) && tagKey(t.name) === key)
  const ids = new Set(old.map((t) => t.id))
  return [...now.filter((t) => !ids.has(t.id)), ...old]
}
