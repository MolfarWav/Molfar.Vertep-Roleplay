/**
 * The Profile's Summary (Molfar.Vertep#678): free prose that takes the place of the Personality lists in the card's text. The rule
 * these tests hold: the lists or the Summary, never both and never neither; and a card without a Summary writes what it always wrote.
 */
import { describe, expect, it } from 'bun:test'
import { cleanSummaryText, handleRoute, proseCut, summaryMessage } from '../plugins/profile/plugin.js'
import { locateInCard } from '../plugins/agents/plugin.js'
import {
  acceptDraft,
  acceptSummary,
  applyProfile,
  compileProfile,
  compileProfileMarked,
  normalizeProfile,
  originalVersion,
  profileOf,
  setSummaryCover,
  summaryContext,
  summaryFits,
  summaryOn,
  summarySource,
  summaryStale,
  summaryStamp,
  trimVersions,
  unmarkText,
  withSummary,
  type Profile,
} from '../src/lib/profile'

const PROSE = 'Mira gives orders because silence frightens her.\n\nWith {{user}} she is softer, and hates that it shows.'
const base = (): Profile => ({
  identity: { first: 'Mira' },
  lists: { strengths: ['observant', 'loyal'], flaws: ['possessive'], fears: ['being left'] },
  cognition: { selfPerception: 'thinks she is hard to love', blindSpots: 'takes a refusal for the end' },
  behaviors: { speech: 'short sentences, never raises her voice', social: 'holds the room', quirks: 'counts exits' },
  goals: { life: 'run the harbour' },
  notes: { description: '', personality: 'Plays chess on Sundays.' },
})
const withText = (p: Profile, on = true): Profile => withSummary(p, { text: PROSE, on })
const card = (profile: Profile | null, extra: Record<string, unknown> = {}) => {
  const c = { cardExtras: { extensions: {} as Record<string, unknown> }, description: '', personality: '', scenario: '', firstMessage: '', exampleDialogue: '', systemPromptOverride: '', postHistoryInstructions: '', versions: [] as never[], ...extra }
  return (profile ? { ...c, ...applyProfile(c as never, profile) } : c) as any
}
const LIST_LINES = ['Strengths: observant, loyal', 'Flaws: possessive', 'Fears: being left']

describe('the lists or the Summary, never both', () => {
  it('writes the prose in place of every list and leaves the other sections where they were', () => {
    const before = compileProfile(base())
    const after = compileProfile(withText(base()))
    for (const l of LIST_LINES) {
      expect(before.personality).toContain(l)
      expect(after.personality).not.toContain(l)
    }
    expect(after.personality.startsWith(PROSE)).toBe(true)
    // everything after the lists is the same text, and the description does not move
    expect(after.personality.slice(PROSE.length)).toBe(before.personality.slice(LIST_LINES.join('\n').length))
    expect(after.description).toBe(before.description)
  })

  it('sends the lists while the Summary is off, empty, or only spaces', () => {
    const lists = compileProfile(base())
    expect(compileProfile(withText(base(), false))).toEqual(lists)
    expect(compileProfile({ ...base(), summary: { on: true, text: '  \n ' } })).toEqual(lists)
    expect(compileProfile({ ...base(), summary: { on: true } })).toEqual(lists)
  })

  it('sends neither when Personality is switched off, and then holds no other section back', () => {
    const p = { ...withSummary(withText(base()), { covers: { cognition: true, behaviors: true } }), sections: { personality: false } }
    const out = compileProfile(p).personality
    expect(out).not.toContain('Mira gives orders')
    expect(out).not.toContain('Flaws:')
    expect(out).toContain('Self-perception: thinks she is hard to love')
    expect(out).toContain('Socially: holds the room')
  })

  it('does not touch a card without a Summary, not even by one character', () => {
    expect(compileProfile(normalizeProfile(base()))).toEqual({
      description: 'Full name: Mira',
      personality: [
        ...LIST_LINES, '',
        'Self-perception: thinks she is hard to love', 'Blind spots: takes a refusal for the end', '',
        'Speech: short sentences, never raises her voice', 'Quirks: counts exits', 'Socially: holds the room', '',
        'Life goal: run the harbour', '', 'Plays chess on Sundays.',
      ].join('\n'),
    })
  })

  it('is decided for each character of a card on its own', () => {
    const p: Profile = { ...withText(base()), cast: [{ identity: { first: 'Danylo' }, lists: { flaws: ['proud'] } }, withSummary({ identity: { first: 'Olha' }, lists: { flaws: ['cold'] } }, { text: 'Olha waits.', on: true })] }
    const out = compileProfile(p).personality
    expect(out).toContain('### Mira\nMira gives orders')
    expect(out).toContain('### Danylo\nFlaws: proud')
    expect(out).toContain('### Olha\nOlha waits.')
    expect(out).not.toContain('possessive')
    expect(out).not.toContain('cold')
  })

  it('reads the same with the export headings taken out', () => {
    const p = withText(base())
    const marked = compileProfileMarked(p)
    expect(marked.personality).toContain('## Personality\nMira gives orders')
    expect(unmarkText(marked.personality)).toBe(compileProfile(p).personality)
  })
})

describe('Cognition and Behaviors: a section the Summary covers is not sent on its own', () => {
  it('takes Cognition in, and Behaviors without Speech', () => {
    const p = withSummary(withText(base()), { covers: { cognition: true, behaviors: true } })
    const out = compileProfile(p).personality
    for (const gone of ['Self-perception:', 'Blind spots:', 'Socially:', 'Quirks:']) expect(out).not.toContain(gone)
    expect(out).toContain('Speech: short sentences, never raises her voice')
    expect(out).toContain('Life goal: run the harbour')
  })

  it('a switch on a written text waits for the next writing: until then the section is still sent', () => {
    const p = setSummaryCover(withText(base()), 'cognition', true)
    expect(compileProfile(p).personality).toContain('Self-perception:')
    expect(summaryStale(p)).toBe(true)
    // back to what the text holds: nothing is waiting any more
    expect(summaryStale(setSummaryCover(p, 'cognition', false))).toBe(false)
    // "It still fits": the user says the text covers it
    const fits = summaryFits(p)
    expect(summaryStale(fits)).toBe(false)
    expect(compileProfile(fits).personality).not.toContain('Self-perception:')
  })

  it('is asked for without a text yet, and applies to the first one', () => {
    const p = setSummaryCover(base(), 'behaviors', true)
    expect(p.summary).toEqual({ covers: { cognition: false, behaviors: true } })
    expect(compileProfile(p)).toEqual(compileProfile(base()))
    expect(summarySource(p)).toContain('Socially: holds the room')
    expect(summarySource(p)).not.toContain('Speech:')
  })
})

describe('a Summary knows when it is older than the form', () => {
  it('a changed list makes it old; a change elsewhere does not', () => {
    const p = withText(base())
    expect(summaryStale(p)).toBe(false)
    expect(summaryStale({ ...p, goals: { life: 'leave the harbour' } })).toBe(false)
    expect(summaryStale({ ...p, cognition: { selfPerception: 'other' } })).toBe(false)
    const changed = { ...p, lists: { ...p.lists, flaws: ['possessive', 'proud'] } }
    expect(summaryStale(changed)).toBe(true)
    // editing the prose by hand does not hide that; saying it fits does
    expect(summaryStale(withSummary(changed, { text: 'New.' }))).toBe(true)
    expect(summaryStale(summaryFits(changed))).toBe(false)
  })
})

describe('accepting', () => {
  const draft = (p: Profile, over = {}) => ({ kind: 'summary' as const, text: PROSE, covers: { cognition: true, behaviors: false }, from: summaryStamp(p, { cognition: true, behaviors: false }), model: 'c/m', ...over })

  it('puts the prose in place of the lists, keeps the lists in the form and the old text in Versions', () => {
    const c = card(base())
    const next = { ...c, ...acceptSummary(c, draft(base()), 5) }
    const p = profileOf(next)!
    expect(summaryOn(p)).toBe(true)
    expect(p.lists).toEqual(base().lists!)
    expect(next.personality).toBe(compileProfile(p).personality)
    expect(next.personality).not.toContain('Self-perception:')
    expect(next.versions[0].label.startsWith('Before Summary')).toBe(true)
    expect(next.versions[0].snapshot.personality).toBe(c.personality)
    expect(summaryStale(p)).toBe(false)
  })

  it('a form changed while the model was writing shows at once as newer', () => {
    const changed = { ...base(), lists: { flaws: ['proud'] } }
    const c = card(changed)
    expect(summaryStale(profileOf({ ...c, ...acceptSummary(c, draft(base())) })!)).toBe(true)
  })

  it('goes to the cast member it was written for, and nowhere when that place is gone', () => {
    const c = card({ ...base(), cast: [{ identity: { first: 'Danylo' }, lists: { flaws: ['proud'] } }] })
    const next = { ...c, ...acceptSummary(c, draft(base(), { member: 1, text: 'Danylo argues.' })) }
    expect(next.personality).toContain('### Danylo\nDanylo argues.')
    expect(next.personality).toContain('Flaws: possessive')
    expect(acceptSummary(c, draft(base(), { member: 2 }))).toBeNull()
  })

  it('under Free write it is kept, but the user\'s own text stays', () => {
    const c = { ...card({ ...base(), free: true }), personality: 'My own words.' }
    const patch = acceptSummary(c, draft(base()))!
    expect('personality' in patch).toBe(false)
    expect('versions' in patch).toBe(false)
  })

  it('a new Structure it goes back to the lists, as its preview showed, and keeps the prose', () => {
    const c = card(withText(base()))
    const next = { ...c, ...acceptDraft(c, { profile: { lists: { flaws: ['proud'] } } }) }
    const p = profileOf(next)!
    expect(next.personality).toContain('Flaws: proud')
    expect(next.personality).not.toContain('Mira gives orders')
    expect(p.summary!.text).toBe(PROSE)
    expect(summaryStale(p)).toBe(true)
  })
})

describe('the author\'s own text', () => {
  const v = (label: string, savedAt: number) => ({ id: `v${savedAt}`, label, savedAt, snapshot: {} })
  it('is the version before the FIRST Structure it', () => {
    expect(originalVersion([v('Auto: x', 9), v('Before Structure it: later', 7), v('Before Fill empty: x', 5), v('Before Structure it: first', 3)])!.savedAt).toBe(3)
    expect(originalVersion([v('Auto: x', 9)])).toBeUndefined()
  })
  it('is never pushed out by newer versions', () => {
    const many = [...Array.from({ length: 24 }, (_, i) => v('Auto: x', 100 - i)), v('Before Structure it: first', 3), v('Auto: older', 1)]
    const kept = trimVersions(many)
    expect(kept).toHaveLength(20)
    expect(kept[19]!.savedAt).toBe(3)
    expect(kept[0]!.savedAt).toBe(100)
    // once kept, the next automatic version keeps it again
    expect(trimVersions([v('Auto: x', 200), ...kept]).at(-1)!.savedAt).toBe(3)
    const few = many.slice(0, 5)
    expect(trimVersions(few)).toEqual(few)
    expect(trimVersions(many.slice(0, 24))).toEqual(many.slice(0, 20))
  })
})

describe('normalizeProfile', () => {
  it('reads what a hand or a tool may write, and never switches it on by itself', () => {
    expect(normalizeProfile({ summary: 'Plain text' }).summary).toEqual({ text: 'Plain text' })
    expect(summaryOn(normalizeProfile({ summary: 'Plain text' }))).toBe(false)
    expect('summary' in normalizeProfile({ summary: 5 })).toBe(false)
    expect(normalizeProfile({ summary: { text: 'T', on: 'yes', covers: { cognition: 'x', behaviors: true }, from: 4, note: 'kept' } }).summary as unknown).toEqual({ text: 'T', covers: { cognition: false, behaviors: true }, note: 'kept' })
  })
})

// ---------- the plugin ----------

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
const store = () => memHost({ 'characters/mira/card.json': JSON.stringify({ name: 'Mira', description: 'd', personality: 'p' }) })
const post = (m: ReturnType<typeof memHost>, body: Record<string, unknown>, stash?: unknown) =>
  handleRoute({ method: 'POST', path: '/profile/summary', query: {}, body: { characterId: 'mira', ...body }, stash }, m.host) as { __llmPending?: boolean; stash?: any; status?: number; json: Record<string, any> }

describe('POST /profile/summary', () => {
  const body = { name: 'Mira', fields: summarySource(base()), covers: { cognition: true, behaviors: false }, from: 'abcd', original: { description: 'Mira runs the harbour.', personality: 'She regrets it at night.' }, rest: summaryContext(base()) }

  it('sends the fields, the author\'s text and what goes separately, and files a proposal; the card is not touched', () => {
    const m = store()
    const before = m.files['characters/mira/card.json']
    const first = post(m, body)
    expect(first.__llmPending).toBe(true)
    const said = m.requests[0]!.spec.messages[0].content as string
    expect(said).toContain('Flaws: possessive')
    expect(said).toContain('She regrets it at night.')
    expect(said.indexOf('The fields')).toBeLessThan(said.indexOf('The author\'s own text'))
    expect(said.split('Sent separately')[1]).toContain('Speech: short sentences')
    m.results.summary = { text: `${PROSE}`, model: 'c/m' }
    const { json } = post(m, body, first.stash)
    expect(json.draft).toMatchObject({ kind: 'summary', text: PROSE, covers: { cognition: true, behaviors: false }, from: 'abcd', original: true, model: 'c/m' })
    expect(json.draft.cut).toBeUndefined()
    expect(m.files['characters/mira/card.json']).toBe(before)
    const read = (method: string, query: Record<string, string>) => (handleRoute({ method, path: '/profile/summary-draft', query }, m.host) as any).json
    expect(read('GET', { characterId: 'mira' }).draft.text).toBe(PROSE)
    expect(read('GET', { characterId: 'mira', member: '1' }).draft).toBeNull()
    read('DELETE', { characterId: 'mira' })
    expect(read('GET', { characterId: 'mira' }).draft).toBeNull()
  })

  it('keeps one proposal per character of the card', () => {
    const m = store()
    m.results.summary = { text: PROSE, model: 'c/m' }
    post(m, body, {})
    post(m, { ...body, member: { index: 2, name: 'Olha' } }, {})
    expect(Object.keys(m.files).filter((f) => f.startsWith('profile-drafts/')).sort()).toEqual(['profile-drafts/summary-mira-2.json', 'profile-drafts/summary-mira.json'])
    expect(JSON.parse(m.files['profile-drafts/summary-mira-2.json']!)).toMatchObject({ member: 2, name: 'Olha' })
  })

  it('refuses with a reason: nothing to write from, no card, a persona, a failed or an empty reply', () => {
    const m = store()
    expect(post(m, { name: 'Mira', fields: '', rest: 'x' }).status).toBe(400)
    expect(post(m, { ...body, characterId: 'nobody' }).status).toBe(404)
    expect(post(m, { ...body, characterId: undefined, personaId: 'me' }).status).toBe(400)
    expect(m.requests).toHaveLength(0)
    m.results.summary = { error: 'HTTP 429' }
    expect(post(m, body, {}).json).toEqual({ ok: false, error: 'HTTP 429' })
    m.results.summary = { text: '<think>hm</think>  ', model: 'c/m' }
    expect(post(m, body, {}).json.ok).toBe(false)
    expect(Object.keys(m.files).some((f) => f.startsWith('profile-drafts/'))).toBe(false)
  })

  it('a card longer than the window sends the personality first, keeps the fields whole and says how much it read', () => {
    const long = { description: Array.from({ length: 80 }, (_, i) => `Backstory paragraph ${i} ${'x'.repeat(180)}`).join('\n\n'), personality: 'She regrets it at night.' }
    const m = summaryMessage({ ...body, original: long }, 5000, null) as { text: string; read: { used: number; total: number } }
    expect(m.text).toContain('Flaws: possessive')
    expect(m.text).toContain('She regrets it at night.')
    expect(m.text.length).toBeLessThan(5600)
    expect(m.read.used).toBeLessThan(m.read.total)
  })
})

describe('cleanSummaryText', () => {
  it('takes the prose out of thinking, fences, headings and a lead-in', () => {
    expect(cleanSummaryText('<think>plan</think>\n```text\n## Mira\n\nShe waits.\n```')).toBe('She waits.')
    expect(cleanSummaryText('Here is the portrait:\n\n**Personality**\nShe waits.')).toBe('She waits.')
    expect(cleanSummaryText('Summary: She waits.')).toBe('She waits.')
    expect(cleanSummaryText('She *hates* waiting: always.\r\n\r\n\r\nYet she waits.')).toBe('She *hates* waiting: always.\n\nYet she waits.')
  })
  it('tells a text that stops in the middle', () => {
    expect(proseCut('She waits and then')).toBe(true)
    for (const whole of ['She waits.', 'She said "go."', 'Вона чекає…', 'Чекає?»']) expect(proseCut(whole)).toBe(false)
  })
})

describe('around it', () => {
  it('"How they changed" finds a sentence of the Summary by its quote', () => {
    const text = compileProfile(withText(base())).personality
    expect(locateInCard([['personality', text]], 'With {{user}} she is softer, and hates that it shows.', {})).toBeTruthy()
  })
})
