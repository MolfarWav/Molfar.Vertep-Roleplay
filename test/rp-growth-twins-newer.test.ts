/** Doubled growth blocks and an installed agent older than the app's recipe (Molfar.Vertep#566). */
import { describe, expect, it } from 'bun:test'
import type { GrowthEntry } from '@/components/character/memory-api'
import { growthTwins } from '@/lib/growth-twins'
import { newerRecipe, versionAbove } from '@/lib/agent-newer'
import { AGENT_RECIPES } from '@/lib/forge-recipes'

const block = (id: string, at: number, extra: Partial<GrowthEntry> = {}) =>
  ({ id, at, section: 'trauma', kind: 'changed', title: 'Void Terror', text: 't', on: true, state: 'accepted', ...extra }) as GrowthEntry

describe('growthTwins', () => {
  it('points the newest at the older ones with the same title in one section', () => {
    const t = growthTwins([block('g1', 1), block('g2', 3, { title: ' void terror ' }), block('g3', 2)])
    expect([...t.keep]).toEqual([['g2', ['g3', 'g1']]])
    expect([...t.older].sort()).toEqual(['g1', 'g3'])
  })

  it('leaves apart other characters, sections, stories, switched off, waiting and untitled blocks', () => {
    const t = growthTwins([
      block('a', 1),
      block('b', 2, { of: 'Mira' }),
      block('c', 3, { section: 'goals' }),
      block('d', 4, { scope: 'story', from: { chatId: 'c1', title: '', at: 0 } }),
      block('e', 5, { scope: 'story', from: { chatId: 'c2', title: '', at: 0 } }),
      block('f', 6, { on: false }),
      block('g', 7, { state: 'proposed' }),
      block('h', 8, { title: '' }),
      block('i', 9, { title: '' }),
    ])
    expect(t.keep.size).toBe(0)
  })
})

describe('newerRecipe', () => {
  const recipe = AGENT_RECIPES.find((r) => (r.agent as { id?: string }).id === 'character-growth')!
  const meta = recipe.agent as { id: string; author: string; version: string }

  it('compares versions by number', () => {
    expect(versionAbove('2.10.0', '2.9.1')).toBe(true)
    expect(versionAbove('2.3.0', '2.3.0')).toBe(false)
    expect(versionAbove('2.1.0', '2.3.0')).toBe(false)
  })

  it('offers the recipe to an older install only', () => {
    expect(newerRecipe({ id: meta.id, author: meta.author, version: '2.1.0' })?.version).toBe(meta.version)
    expect(newerRecipe({ id: meta.id, author: meta.author, version: meta.version })).toBeNull()
    expect(newerRecipe({ id: meta.id, author: meta.author, version: '99.0.0' })).toBeNull()
  })

  it("never offers to overwrite someone else's agent of the same id", () => {
    expect(newerRecipe({ id: meta.id, author: 'me', version: '1.0.0' })).toBeNull()
    expect(newerRecipe({ id: 'my-own', author: meta.author, version: '1.0.0' })).toBeNull()
  })
})
