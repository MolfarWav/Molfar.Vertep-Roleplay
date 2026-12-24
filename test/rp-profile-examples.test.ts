/**
 * "Fill it" for the example dialogue (Molfar.Vertep#679). What these tests hold: the whole card is read and its personality survives a
 * small window; the reply becomes scenes with {{user}} and {{char}} as speakers; the card is never written; one scene can be
 * written again without touching the others.
 */
import { describe, expect, it } from 'bun:test'
import { handleRoute } from '../plugins/profile/plugin.js'
import { crCleanScenes, crDialogueMessage, crJoinScenes, crVoiceCard } from '../src/lib/creator/packs/character.js'

// The component reads its app id from the page's address when it loads, so the address has to be there first.
(globalThis as unknown as { location: unknown }).location ??= { pathname: '/app/u/roleplay/', origin: 'http://x', hash: '', search: '' }
const { addExamples } = await import('../src/components/character/examples-fill')

const CARD = {
  name: 'Maren Holt', nickname: '', description: 'A harbour pilot. Oda, the harbourmaster, plays cards with her.', personality: 'Short sentences. Dry.',
  scenario: 'Late autumn.', first_mes: 'Maren did not look up.\n\n"You\'re late," she said.', mes_example: '',
}
const SCENES = [
  '=== calm ===', '{{user}}: Is it cold?', '{{char}}: "Been worse." She coiled the rope.', '',
  '=== pressure ===', 'User: You were wrong.', '**Maren Holt:** "No."', '',
  '=== offguard ===', '{{user}}: I fixed the stove.', 'Maren: She looked at it. "Right."', '',
  '=== other: Oda ===', 'Oda: Deal.', '{{char}}: "Friday\'s mine."',
].join('\n')
const scenesOf = (reply: string, asked: string[] | null = null, card: object = CARD, cast: string[] = []) => {
  const r = crCleanScenes(reply, asked, card, cast)
  if ('error' in r && r.error) throw new Error(r.error)
  return (r as { scenes: { kind: string; who?: string; unknown?: boolean; cut?: boolean; text: string }[] }).scenes
}

describe('the reply as scenes', () => {
  it('reads four scenes and writes the speakers as macros, whatever the model called them', () => {
    const s = scenesOf(SCENES)
    expect(s.map((x) => x.kind)).toEqual(['calm', 'pressure', 'offguard', 'other'])
    expect(s[1]!.text).toBe('{{user}}: You were wrong.\n{{char}}: "No."')
    expect(s[2]!.text).toContain('{{char}}: She looked at it.')
    expect(s[3]).toEqual({ kind: 'other', who: 'Oda', text: 'Oda: Deal.\n{{char}}: "Friday\'s mine."' })
    expect(s.some((x) => x.cut)).toBe(false)
  })

  it('takes thinking, a code fence and markdown headings', () => {
    const s = scenesOf(`<think>=== calm ===\n{{char}}: no</think>\n\`\`\`text\n### Calm\n{{user}}: Hi\n{{char}}: "Hm."\n**Off-guard:**\n{{char}}: "Oh."\n\`\`\``)
    expect(s.map((x) => [x.kind, x.text])).toEqual([['calm', '{{user}}: Hi\n{{char}}: "Hm."'], ['offguard', '{{char}}: "Oh."']])
  })

  it('falls back to the order of <START> blocks, and one asked scene is that scene under any name', () => {
    expect(scenesOf('<START>\n{{user}}: a\n{{char}}: "b."\n<START>\n{{user}}: c\n{{char}}: "d."').map((x) => x.kind)).toEqual(['calm', 'pressure'])
    expect(scenesOf('{{user}}: a\n{{char}}: "b."', ['offguard'])).toEqual([{ kind: 'offguard', text: '{{user}}: a\n{{char}}: "b."' }])
    expect(scenesOf('=== calm ===\n{{char}}: "b."', ['pressure'])[0]!.kind).toBe('pressure')
  })

  it('marks a person the card does not name, a declined name is still that person, and a scene that stops midway', () => {
    const other = (who: string, card: object = CARD) => scenesOf(`=== other: ${who} ===\n${who}: Hey.\n{{char}}: "Yes."`, ['other'], card)[0]!
    expect(other('Oda').unknown).toBeUndefined()
    expect(other('Gareth').unknown).toBe(true)
    expect(other('Соломія', { ...CARD, description: 'Живе з Соломією.' }).unknown).toBeUndefined()
    expect(scenesOf('=== calm ===\n{{char}}: "I was going to')[0]!.cut).toBe(true)
    expect(scenesOf('=== calm ===\n{{char}}: "I was going to—"')[0]!.cut).toBeUndefined()
  })

  it('drops a scene without a turn of the character, and refuses a reply with none', () => {
    expect(scenesOf('=== calm ===\n{{user}}: Hello?\n=== pressure ===\n{{char}}: "No."').map((x) => x.kind)).toEqual(['pressure'])
    expect((crCleanScenes('I cannot do that.') as { error?: string }).error).toBeTruthy()
    expect((crCleanScenes('') as { error?: string }).error).toBeTruthy()
  })

  it('leaves a line of narration with a colon alone, and a cast member keeps their own name', () => {
    expect(scenesOf('=== calm ===\n{{char}}: She nodded.\nOne thing was clear: rain.')[0]!.text).toContain('One thing was clear: rain.')
    const ward = { ...CARD, name: 'Night Ward' }
    expect(scenesOf('=== calm ===\nNight: "x."\nNight Ward: "y."', null, ward, ['Rhea', 'Esh'])[0]!.text).toBe('Night: "x."\n{{char}}: "y."')
  })
})

describe('the request', () => {
  it('sends the whole card, and a small window keeps the personality whole', () => {
    const full = crVoiceCard(CARD, 10000)
    for (const v of [CARD.description, CARD.personality, CARD.scenario, CARD.first_mes]) expect(full.text).toContain(v)
    expect(full.used).toBe(full.total)
    const pers = `Speech: ${'dry words. '.repeat(200)}`.trim()
    const cut = crVoiceCard({ ...CARD, description: 'Long. '.repeat(5000), personality: pers }, 5000)
    expect(cut.text).toContain(pers)
    expect(cut.used).toBeLessThanOrEqual(5000)
    expect(cut.total).toBeGreaterThan(30000)
  })

  it('says which marks the first message uses', () => {
    const marks = (first_mes: string) => crDialogueMessage({ card: { ...CARD, first_mes } }).split('The marks').pop()!
    expect(marks(CARD.first_mes)).toContain('double quotes; no asterisks')
    expect(marks('*Rhea points.* "You, love?"')).toContain('double quotes; actions stand in *asterisks*')
    expect(marks('— Не за край! — Соломія примружилась.')).toContain('opens with a dash')
    expect(marks('Він кивнув: «Добре».')).toContain('«these marks»')
    expect(crDialogueMessage({ card: { ...CARD, first_mes: '' } })).toContain('In every turn of {{char}} speech stands in double quotes')
  })

  it('asks for one scene when told, shows the examples the card has, and lets a cast speak', () => {
    const one = crDialogueMessage({ card: { ...CARD, mes_example: '<START>\n{{char}}: "Old."' }, scenes: ['pressure'], others: '<START>\n{{char}}: "Other."' })
    expect(one).toContain('Write this one scene:\n- pressure:')
    expect(one).not.toContain('- calm:')
    expect(one).toContain('"Old."')
    expect(one).toContain('Do not repeat their situation')
    const cast = crDialogueMessage({ card: CARD, cast: ['Rhea', 'Esh'] })
    expect(cast).toContain('This card plays several characters: Rhea, Esh.')
    expect(cast).toContain('two of these characters talk with each other')
  })
})

function memHost(files: Record<string, string>) {
  const results: Record<string, unknown> = {}
  const requests: { key: string; spec: Record<string, any> }[] = []
  return {
    files, results, requests,
    host: {
      fs: {
        read: (p: string) => { if (!(p in files)) throw new Error(`ENOENT ${p}`); return files[p]! },
        write: (p: string, s: string) => { files[p] = s },
        remove: (p: string) => { delete files[p] },
      },
      llm: { request: (key: string, spec: Record<string, any>) => { requests.push({ key, spec }) }, results },
    },
  }
}
const DRAFT = 'profile-drafts/examples-maren.json'
const store = () => memHost({ 'characters/maren/card.json': JSON.stringify(CARD) })
const post = (m: ReturnType<typeof memHost>, body: Record<string, unknown> = {}) =>
  handleRoute({ method: 'POST', path: '/profile/examples', query: {}, body: { characterId: 'maren', ...body } }, m.host) as { __llmPending?: boolean; status?: number; json: Record<string, any> }
const draftOf = (m: ReturnType<typeof memHost>, method = 'GET') => (handleRoute({ method, path: '/profile/examples-draft', query: { characterId: 'maren' } }, m.host) as any).json

describe('POST /profile/examples', () => {
  it('reads the text on screen, files a proposal and never writes the card', () => {
    const m = store()
    const before = m.files['characters/maren/card.json']
    expect(post(m, { card: { personality: 'Edited, not saved.' }, taskModel: 'c/m' }).__llmPending).toBe(true)
    expect(m.requests[0]!.spec.model).toBe('c/m')
    const said = m.requests[0]!.spec.messages[0].content as string
    expect(said).toContain('Edited, not saved.')
    expect(said).toContain(CARD.description)
    m.results.examples = { text: SCENES, model: 'c/m' }
    const { json } = post(m)
    expect(json.draft.scenes).toHaveLength(4)
    expect(json.draft.read).toBeUndefined()
    expect(m.files['characters/maren/card.json']).toBe(before)
    expect(draftOf(m).draft.at).toBe(json.draft.at)
    draftOf(m, 'DELETE')
    expect(draftOf(m).draft).toBeNull()
  })

  it('writes one scene again in its place and keeps the others and the proposal itself', () => {
    const m = store()
    m.results.examples = { text: SCENES, model: 'c/m' }
    const first = post(m).json.draft
    m.results.examples = { text: '=== pressure ===\n{{user}}: No.\n{{char}}: "Then don\'t."', model: 'c/m' }
    const next = post(m, { scene: 'pressure', at: first.at }).json.draft
    expect(next.at).toBe(first.at)
    expect(next.scenes.map((s: any) => s.kind)).toEqual(['calm', 'pressure', 'offguard', 'other'])
    expect(next.scenes[1].text).toContain('Then don\'t.')
    expect(next.scenes[0]).toEqual(first.scenes[0])
    // a proposal that was dismissed meanwhile is not brought back
    expect(post(m, { scene: 'pressure', at: 1 }).json.ok).toBe(false)
    expect(draftOf(m).draft).toEqual(next)
  })

  it('says how much of a long card it read', () => {
    const m = store()
    m.results.examples = { text: SCENES }
    const { read } = post(m, { card: { description: 'Long. '.repeat(3000) }, limits: { inputChars: 6000 } }).json.draft
    expect(read.used).toBeLessThan(read.total)
  })

  it('refuses with a reason: no card, a persona, nothing to read, a failed or an empty reply', () => {
    const m = store()
    expect(post(m, { characterId: 'nobody' }).status).toBe(404)
    expect(post(m, { characterId: undefined, personaId: 'me' }).status).toBe(400)
    expect(post(m, { card: { description: '', personality: ' ', first_mes: '' } }).status).toBe(400)
    expect(m.requests).toHaveLength(0)
    m.results.examples = { error: 'HTTP 429' }
    expect(post(m).json).toEqual({ ok: false, error: 'HTTP 429' })
    m.results.examples = { text: 'Sorry.' }
    expect(post(m).json.ok).toBe(false)
    expect(m.files[DRAFT]).toBeUndefined()
  })
})

describe('into the field', () => {
  it('goes under what is there, or fills an empty field', () => {
    const scenes = crJoinScenes([{ text: '{{char}}: a' }, { text: '{{char}}: b' }])
    expect(scenes).toBe('<START>\n{{char}}: a\n\n<START>\n{{char}}: b')
    expect(addExamples('  \n', scenes)).toBe(scenes)
    expect(addExamples('<START>\n{{char}}: old\n\n', scenes)).toBe(`<START>\n{{char}}: old\n\n${scenes}`)
  })
})
