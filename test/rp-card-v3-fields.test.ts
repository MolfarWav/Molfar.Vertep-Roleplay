/**
 * Card v3 fields the editor shows (nickname, source, creator_notes_multilingual): the card adapter keeps them through a
 * save, an import from a link adds its link to `source`, and the engine names the character by the nickname in a chat
 * (or only in {{char}}, by the setting `ui.nicknameMacroOnly`). All card content here is synthetic.
 */
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { withSource } from '../plugins/studio-import/plugin.js'
import { chatNameOf, macroNameOf as clientMacroName } from '../src/lib/nickname'

;(globalThis as { location?: unknown }).location ??= { pathname: '/app/user/roleplay/', origin: 'http://localhost', href: 'http://localhost/app/user/roleplay/' }
const { cardToCharacter, characterToCard, characterToExportCard } = await import('../src/lib/engine')
const engine = (await import(new URL('../plugins/engine/plugin.js', import.meta.url).href)) as {
  handleRoute: Function; withNickname: (card: unknown, macroOnly: boolean) => Record<string, unknown>; macroNameOf: (card: unknown) => string
}

const V3 = {
  spec: 'chara_card_v3', name: 'The Lighthouse Keeper', nickname: 'Ilse', description: 'Keeps the light.',
  first_mes: 'I am {{char}}.', creator: 'someone', creator_notes: '# Notes',
  creator_notes_multilingual: { ja: 'ノート', bad: 3 }, source: ['https://example.org/c/1'], future_field: { a: 1 },
}

describe('card adapter', () => {
  it('reads and writes nickname, source and multilingual notes', () => {
    const c = cardToCharacter(V3 as never, 'keeper')
    expect(c.nickname).toBe('Ilse')
    expect(c.source).toEqual(['https://example.org/c/1'])
    expect(c.creatorNotesMultilingual).toEqual({ ja: 'ノート' })
    expect(c.cardExtras).toEqual({ future_field: { a: 1 } })
    const back = characterToCard({ ...c, nickname: 'Isa', source: ['https://example.org/c/1', 'mine'] })
    expect(back.nickname).toBe('Isa')
    expect(back.source).toEqual(['https://example.org/c/1', 'mine'])
    expect(back.creator_notes_multilingual).toEqual({ ja: 'ノート' })
    expect(back.future_field).toEqual({ a: 1 })
  })
  it('an extras bag from an older build does not undo an edit', () => {
    const c = cardToCharacter(V3 as never, 'keeper')
    const back = characterToCard({ ...c, nickname: '', cardExtras: { ...c.cardExtras, nickname: 'Old' } })
    expect(back.nickname).toBeUndefined()
  })
  it('a card without them writes none of them', () => {
    const c = cardToCharacter({ spec: 'chara_card_v2', name: 'Plain' } as never, 'plain')
    const back = characterToCard(c) as Record<string, unknown>
    expect('nickname' in back || 'source' in back || 'creator_notes_multilingual' in back).toBe(false)
  })
  it('export keeps them under data', () => {
    const c = cardToCharacter(V3 as never, 'keeper')
    const out = characterToExportCard(c, [], { markSections: false }) as { data: Record<string, unknown> }
    expect(out.data.nickname).toBe('Ilse')
    expect(out.data.source).toEqual(['https://example.org/c/1'])
  })
})

describe('client names', () => {
  it('chat name follows the setting; {{char}} always takes the nickname', () => {
    expect(chatNameOf({ name: 'Card', nickname: ' Ilse ' })).toBe('Ilse')
    expect(chatNameOf({ name: 'Card', nickname: 'Ilse' }, true)).toBe('Card')
    expect(chatNameOf({ name: 'Card', nickname: '' })).toBe('Card')
    expect(clientMacroName({ name: 'Card', nickname: 'Ilse' })).toBe('Ilse')
    expect(clientMacroName({ name: 'Card' })).toBe('Card')
  })
})

describe('import source', () => {
  it('adds the link once, after what the card lists', () => {
    expect(withSource({ name: 'a' }, 'https://chub.ai/characters/x/y').source).toEqual(['https://chub.ai/characters/x/y'])
    expect(withSource({ name: 'a', source: ['id:1'] }, 'https://x.org/c').source).toEqual(['id:1', 'https://x.org/c'])
    expect(withSource({ name: 'a', source: ['https://x.org/c'] }, 'https://x.org/c').source).toEqual(['https://x.org/c'])
  })
  it('takes https links only', () => {
    expect(withSource({ name: 'a' }, 'http://x.org/c')).toEqual({ name: 'a' })
    expect(withSource({ name: 'a' }, 'javascript:alert(1)')).toEqual({ name: 'a' })
  })
})

describe('engine nickname', () => {
  it('withNickname and macroNameOf', () => {
    const card = { name: 'Card', nickname: 'Ilse' }
    expect(engine.withNickname(card, false).name).toBe('Ilse')
    expect(engine.withNickname(card, true).name).toBe('Card')
    expect(engine.macroNameOf(engine.withNickname(card, true))).toBe('Ilse')
    expect(engine.macroNameOf({ name: 'Card' })).toBe('Card')
  })

  let root: string
  const host = () => ({
    fs: {
      root,
      read: (rel: string) => fs.readFileSync(path.resolve(root, rel), 'utf8'),
      write: (rel: string, content: string) => { const f = path.resolve(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, content, 'utf8') },
      list: (rel = '.') => fs.readdirSync(path.resolve(root, rel)).sort(),
      remove: (rel: string) => fs.rmSync(path.resolve(root, rel), { recursive: true, force: true }),
    },
    store: { get: () => null, put: () => {}, delete: () => {}, keys: () => [] },
    llm: { request: () => {}, results: {}, embed: () => {}, embedResults: {} },
    net: { request: () => {}, results: {} },
    zip: { entries: () => { throw new Error('no zip') }, list: () => 0 },
    log: () => {},
  })
  const settings = (ui: Record<string, unknown>) => fs.writeFileSync(path.join(root, 'settings.json'), JSON.stringify({ model: null, personaId: 'you', ui }))
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'card-v3-'))
    for (const d of ['characters/keeper', 'personas', 'presets', 'regex', 'groups', 'lorebooks', 'chats']) fs.mkdirSync(path.join(root, d), { recursive: true })
    fs.writeFileSync(path.join(root, 'presets', 'default.json'), JSON.stringify({ id: 'default', name: 'Default', prompts: [], prompt_order: [] }))
    fs.writeFileSync(path.join(root, 'personas', 'you.json'), JSON.stringify({ id: 'you', name: 'You', description: '' }))
    fs.writeFileSync(path.join(root, 'characters', 'keeper', 'card.json'), JSON.stringify(V3))
  })
  afterEach(() => { try { fs.rmSync(root, { recursive: true, force: true }) } catch { /* temp dir */ } })
  const greet = () => {
    const r = engine.handleRoute({ method: 'POST', path: '/chats', query: {}, body: { characterId: 'keeper' } }, host()) as { json: { meta: { title: string }; messages: { name: string; text: string }[] } }
    return { title: r.json.meta.title, msg: r.json.messages[0]! }
  }
  it('a new chat greets with the nickname by default', () => {
    settings({})
    const { title, msg } = greet()
    expect(msg.name).toBe('Ilse')
    expect(msg.text).toBe('I am Ilse.')
    expect(title).toBe('The Lighthouse Keeper')
  })
  it('with "nickname only in {{char}}" the chat keeps the card name', () => {
    settings({ nicknameMacroOnly: true })
    const { msg } = greet()
    expect(msg.name).toBe('The Lighthouse Keeper')
    expect(msg.text).toBe('I am Ilse.')
  })
})
