import { describe, expect, it } from 'bun:test'
import { bookChanges, bookOf, entryKey, flatBook, flatPatch, type FlatBook } from '../src/lib/book-draft'
import { effectivePatch, mergeDraft } from '../src/lib/card-draft'
import { revertChange } from '../src/lib/draft-changes'
import { formChanges, putBack } from '../src/lib/form-changes'
import type { Lorebook, LoreEntry } from '../src/lib/types'

const entry = (id: string, content = id): LoreEntry => ({ id, title: id.toUpperCase(), content, keys: [id] }) as LoreEntry
const book = (...entries: LoreEntry[]): Lorebook => ({ id: 'b', name: 'Pass', globalActive: false, folders: [], entries }) as unknown as Lorebook
const stored = book(entry('a'), entry('b'), entry('c'))
const base = flatBook(stored)
/** What the editor does: a patch to the book on screen, laid into the draft. */
const edit = (draft: Partial<FlatBook>, patch: (b: Lorebook) => Partial<Lorebook>): Partial<FlatBook> => {
  const shown = bookOf({ ...base, ...draft } as FlatBook, base)
  return { ...draft, ...flatPatch(shown, patch(shown)) }
}
const show = (draft: Partial<FlatBook>) => bookOf({ ...base, ...draft } as FlatBook, base)

describe('a lorebook draft', () => {
  it('a book survives the way there and back, and the same book gives the same record', () => {
    expect(show({})).toEqual(stored)
    expect(flatBook(stored)).toBe(base)
  })

  it('an edited entry changes that entry only', () => {
    const d = edit({}, (b) => ({ entries: b.entries.map((e) => (e.id === 'b' ? { ...e, content: 'new' } : e)) }))
    expect(Object.keys(d)).toEqual([entryKey('b')])
    expect(show(d).entries.map((e) => e.content)).toEqual(['a', 'new', 'c'])
    const [row] = bookChanges(base, effectivePatch(base, d))
    expect(row).toMatchObject({ entry: { title: 'B', state: 'changed' }, parts: [{ before: 'b', after: 'new' }] })
  })

  it('new entries stand first, the newest on top; one added and deleted again leaves nothing', () => {
    let d = edit({}, (b) => ({ entries: [entry('x'), ...b.entries] }))
    d = edit(d, (b) => ({ entries: [entry('y'), ...b.entries] }))
    expect(show(d).entries.map((e) => e.id)).toEqual(['y', 'x', 'a', 'b', 'c'])
    d = edit(d, (b) => ({ entries: b.entries.filter((e) => e.id !== 'x' && e.id !== 'y') }))
    expect(Object.keys(effectivePatch(base, d))).toEqual([])
    expect(show(d)).toEqual(stored)
  })

  it('a deleted entry is a row of its own and comes back to its place', () => {
    const d = edit({}, (b) => ({ entries: b.entries.filter((e) => e.id !== 'b') }))
    expect(show(d).entries.map((e) => e.id)).toEqual(['a', 'c'])
    const [row] = bookChanges(base, effectivePatch(base, d))
    expect(row?.entry).toEqual({ title: 'B', state: 'gone' })
    expect(show(revertChange(base, d, row!) as Partial<FlatBook>)).toEqual(stored)
  })

  it('a change made elsewhere to another entry is no conflict and is kept; to the same entry it is', () => {
    const d = edit({}, (b) => ({ name: 'Ridge', entries: b.entries.map((e) => (e.id === 'a' ? { ...e, content: 'mine' } : e)) }))
    const now = flatBook(book(entry('a'), entry('b', 'theirs'), entry('c'), entry('z')))
    const m = mergeDraft(base, now, d)
    expect(m.conflicting).toEqual({})
    const saved = bookOf({ ...now, ...m.patch } as FlatBook, now)
    expect([saved.name, ...saved.entries.map((e) => e.content)]).toEqual(['Ridge', 'mine', 'theirs', 'c', 'z'])
    expect(Object.keys(mergeDraft(base, flatBook(book(entry('a', 'theirs'), entry('b'), entry('c'))), d).conflicting)).toEqual([entryKey('a')])
  })
})

describe('the Dashboard settings list of changes', () => {
  const was = { mode: 'sensor', injection: { enabled: true, maxTokens: 200 }, parts: { a: 'x' } }
  it('names one setting at a time and puts back only that one', () => {
    const now = { mode: 'fast', injection: { enabled: true, maxTokens: 300 }, parts: { a: 'x' } }
    expect(formChanges(was, now)).toEqual([{ path: 'mode', before: 'sensor', after: 'fast' }, { path: 'injection.maxTokens', before: 200, after: 300 }])
    expect(putBack(was, now, 'injection.maxTokens')).toEqual({ ...now, injection: was.injection })
    expect(formChanges(was, putBack(was, putBack(was, now, 'mode'), 'injection.maxTokens'))).toEqual([])
  })
})
