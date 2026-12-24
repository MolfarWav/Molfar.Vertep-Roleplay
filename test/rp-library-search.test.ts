import { describe, expect, it } from 'bun:test'
import { cardMatches, creatorKey, creatorsOf } from '../src/lib/character-search'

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
