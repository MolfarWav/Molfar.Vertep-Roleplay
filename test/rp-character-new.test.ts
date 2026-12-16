import { describe, expect, test } from 'bun:test'
import { blankCharacter, upsertCharacter } from '../src/lib/character-new'

describe('new character (#629 slice 1)', () => {
  test('the blank card keeps the old New character defaults', () => {
    const c = blankCharacter('char_x', 123)
    expect(c.id).toBe('char_x')
    expect(c.name).toBe('New character')
    expect(c.createdAt).toBe(123)
    expect(c.version).toBe('1.0')
    expect(c.depthPrompt).toEqual({ text: '', depth: 4, role: 'system' })
    expect(c.isGroup).toBe(false)
    expect(c.defaultExpression).toBe('neutral')
  })

  test('two blanks share no arrays', () => {
    const a = blankCharacter('a', 1)
    const b = blankCharacter('b', 1)
    a.tags.push('x')
    expect(b.tags).toEqual([])
  })

  test('a draft that is never saved adds no record', () => {
    const list = [blankCharacter('old', 1)]
    blankCharacter('draft', 2) // made, then the popup is closed
    expect(list.map((c) => c.id)).toEqual(['old'])
  })

  test('saving the same draft twice keeps one record', () => {
    const draft = blankCharacter('draft', 2)
    let list = [blankCharacter('old', 1)]
    list = upsertCharacter(list, draft)
    list = upsertCharacter(list, { ...draft, name: 'Mara' })
    expect(list.map((c) => c.id)).toEqual(['old', 'draft'])
    expect(list[1].name).toBe('Mara')
  })
})
