/** "Fill it" for the card's scenario: reads the text on screen, files a proposal, never writes the card. */
import { describe, expect, it } from 'bun:test'
import { handleRoute, scenarioSource } from '../plugins/profile/plugin.js'

const CARD = { name: 'Maren Holt', description: 'A harbour pilot.', personality: 'Dry.', scenario: '', first_mes: 'Maren did not look up. The storm had shut the harbour.' }
const FILE = 'characters/maren/card.json'
const DRAFT = 'profile-drafts/scenario-maren.json'

function setup(card: object = CARD) {
  const files: Record<string, string> = { [FILE]: JSON.stringify(card) }
  const results: Record<string, unknown> = {}
  const requests: Record<string, any>[] = []
  const host = {
    fs: {
      read: (p: string) => { if (!(p in files)) throw new Error(`ENOENT ${p}`); return files[p]! },
      write: (p: string, s: string) => { files[p] = s },
      remove: (p: string) => { delete files[p] },
    },
    llm: { request: (_k: string, spec: Record<string, any>) => { requests.push(spec) }, results },
  }
  const post = (body: object = {}) => handleRoute({ method: 'POST', path: '/profile/scenario', query: {}, body: { characterId: 'maren', ...body } }, host) as any
  const draft = (method = 'GET') => (handleRoute({ method, path: '/profile/scenario-draft', query: { characterId: 'maren' } }, host) as any).json.draft
  return { files, results, requests, post, draft }
}

describe('POST /profile/scenario', () => {
  it('sends the working text, the wish and the scenario there is, with the picked model', () => {
    const m = setup()
    expect(m.post({ card: { personality: 'Edited.', scenario: 'Old start.' }, wish: 'at night', taskModel: 'c/m', cast: ['Maren', 'Oda'] }).__llmPending).toBe(true)
    expect(m.requests[0]!.model).toBe('c/m')
    const said = m.requests[0]!.messages[0].content as string
    for (const x of ['Edited.', 'Old start.', 'at night', CARD.description, CARD.first_mes, 'Maren, Oda']) expect(said).toContain(x)
  })

  it('files a clean proposal and leaves the card alone', () => {
    const m = setup()
    m.results.scenario = { text: '<think>hm</think>**Scenario:** Night. The harbour is shut.', model: 'c/m' }
    const { json } = m.post()
    expect(json.draft.text).toBe('Night. The harbour is shut.')
    expect(json.draft.cut).toBeUndefined()
    expect(m.files[FILE]).toBe(JSON.stringify(CARD))
    expect(m.draft().text).toBe(json.draft.text)
    m.draft('DELETE')
    expect(m.draft()).toBeNull()
    m.results.scenario = { text: 'Night. The harbour is' }
    expect(m.post().json.draft.cut).toBe(true)
  })

  it('refuses with a reason and files nothing', () => {
    const m = setup()
    expect(m.post({ characterId: 'nobody' }).status).toBe(404)
    expect(m.post({ characterId: undefined, personaId: 'me' }).status).toBe(400)
    expect(m.post({ card: { description: '', personality: ' ', first_mes: '' } }).status).toBe(400)
    expect(m.requests).toHaveLength(0)
    for (const r of [{ error: 'HTTP 429' }, { text: '  ' }, { text: '<think>only</think>' }]) {
      m.results.scenario = r
      expect(m.post().json.ok).toBe(false)
    }
    expect(m.files[DRAFT]).toBeUndefined()
  })
})

it('a small window keeps the first message before the rest', () => {
  const card = { ...CARD, description: 'Long. '.repeat(2000), personality: 'Traits. '.repeat(500) }
  const s = scenarioSource(card, 4000)
  expect(s.first).toBe(CARD.first_mes)
  expect(s.used).toBeLessThanOrEqual(4000)
  expect(s.personality.length).toBeGreaterThan(100)
  expect(scenarioSource(CARD, 4000).used).toBe(scenarioSource(CARD, 4000).total)
})
