// The persona on a chat's row in Chats (Molfar.Vertep#432).
import { describe, expect, it } from 'bun:test'
import { rowPersonaName } from '../src/lib/chat-persona'

const ana = { id: 'p1', name: 'Ana', isDefault: true }
const bo = { id: 'p2', name: 'Bo', isDefault: false }

describe('rowPersonaName', () => {
  it("names the chat's own persona, else the default one", () => {
    expect(rowPersonaName({ personaId: 'p2' }, [ana, bo])).toBe('Bo')
    expect(rowPersonaName({ personaId: null }, [ana, bo])).toBe('Ana')
  })

  it('says nothing with a single persona or a persona that is gone', () => {
    expect(rowPersonaName({ personaId: 'p1' }, [ana])).toBe('')
    expect(rowPersonaName({ personaId: 'p9' }, [ana, bo])).toBe('')
  })
})

describe('cardHasSprites (the Emotions badge after a download, #432)', () => {
  it('counts a summary card by its number and a whole card by its pictures', async () => {
    const { cardHasSprites } = await import('../src/lib/expressions')
    expect(cardHasSprites({ stub: true, spriteCount: 3, expressions: [] })).toBe(true)
    expect(cardHasSprites({ stub: true, expressions: [] })).toBe(false)
    expect(cardHasSprites({ expressions: [{ url: null }, { url: 'data:image/png;base64,AA' }] })).toBe(true)
    expect(cardHasSprites({ expressions: [{ url: null }] })).toBe(false)
  })
})
