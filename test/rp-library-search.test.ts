import { describe, expect, it } from 'bun:test'
import { cardMatches, creatorKey, creatorsOf } from '../src/lib/character-search'
import { groupChats, sortChats } from '../src/lib/chat-list'

describe('Characters search and creators', () => {
  const card = { name: 'The Lighthouse Keeper', nickname: 'Mara', creator: 'Anon', tags: ['mystery'] }

  it('finds a card by name, nickname, creator, tag or description, every word anywhere', () => {
    expect(cardMatches(card, 'lighthouse')).toBe(true)
    expect(cardMatches(card, 'mara')).toBe(true)
    expect(cardMatches(card, 'ANON')).toBe(true)
    expect(cardMatches(card, 'myst')).toBe(true)
    expect(cardMatches(card, 'storm', 'A storm at sea')).toBe(true)
    expect(cardMatches(card, 'mara anon')).toBe(true)
    expect(cardMatches(card, 'mara bob')).toBe(false)
    expect(cardMatches(card, '  ')).toBe(true)
  })

  it('counts creators without case or outer spaces, most cards first', () => {
    expect(creatorKey(' Anon ')).toBe('anon')
    const rows = creatorsOf([{ creator: 'Anon' }, { creator: 'anon ' }, { creator: 'Zed' }, { creator: '' }, {}])
    expect(rows).toEqual([{ key: 'anon', name: 'Anon', count: 2 }, { key: 'zed', name: 'Zed', count: 1 }])
  })
})

describe('Chats grouped by character', () => {
  const chats = [
    { id: 'a1', title: '', updatedAt: 10, owner: 'a' },
    { id: 'b1', title: '', updatedAt: 30, owner: 'b' },
    { id: 'a2', title: '', updatedAt: 20, owner: 'a' },
    { id: 'p', title: '', updatedAt: 5, owner: 'a', pinned: true },
  ]
  it('pins first, then one section per character, the most recent character and chat first', () => {
    const sorted = sortChats(chats, 'character', () => 0, () => '')
    expect(groupChats(sorted, 'character', 0, (c) => c.owner).map((g) => [g.key, g.chats.map((c) => c.id)])).toEqual([
      ['pinned', ['p']],
      ['char:b', ['b1']],
      ['char:a', ['a2', 'a1']],
    ])
  })
})
