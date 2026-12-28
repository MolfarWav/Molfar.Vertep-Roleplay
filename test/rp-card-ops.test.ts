/**
 * Field-level card and lorebook operations (Molfar.Vertep#623): lib/card-ops.ts, the `studio-cards` plugin that
 * carries a built copy of it, and the editor adapter. All card content here is synthetic.
 */
import { describe, expect, it } from 'bun:test'
import { handleRoute } from '../plugins/studio-cards/plugin.js'
import { outOfDate } from '../scripts/sync-card-ops'
import { applyProfile, normalizeProfile, withSummary } from '../src/lib/profile'

;(globalThis as { location?: unknown }).location ??= { pathname: '/app/user/roleplay/', origin: 'http://localhost', href: 'http://localhost/app/user/roleplay/' }
const { cardOperations } = await import('../src/lib/card-operations')
const { cardToCharacter } = await import('../src/lib/engine')

type Files = Record<string, string>
function memHost(files: Files) {
  return {
    fs: {
      read: (p: string) => { if (!(p in files)) throw new Error('ENOENT ' + p); return files[p]! },
      write: (p: string, s: string) => { files[p] = s },
      remove: (p: string) => { delete files[p] },
      list: (dir: string) => [...new Set(Object.keys(files).filter((f) => f.startsWith(dir + '/')).map((f) => f.slice(dir.length + 1).split('/')[0]!))],
    },
  }
}
const pretty = (v: unknown) => JSON.stringify(v, null, 2) + '\n'

function call(files: Files, method: string, path: string, arg?: Record<string, unknown>) {
  const get = method === 'GET'
  const res = handleRoute({ method, path, query: get ? (arg ?? {}) : {}, body: get ? undefined : arg }, memHost(files)) as { status: number; json: any } | null
  if (!res) throw new Error('not routed')
  return res
}

const card = () => ({
  spec: 'chara_card_v2',
  name: 'Harbour Crew',
  description: 'Written by hand.',
  personality: '',
  scenario: '',
  first_mes: 'The ferry horn sounds.',
  mes_example: '',
  my_tool: { keep: ['me'] },
  extensions: {
    third_party: { nested: { n: 1 } },
    molfar_profile: {
      v: 1,
      free: true,
      identity: { first: 'Mira', age: '' },
      cast: [{ identity: { first: 'Mira', age: '40' }, custom: 'kept' }],
      mine: 7,
    },
    molfar_soul: { v: 1, characters: { Mira: { class: 'ally', pronouns: 'she', traits: { patience: 40 }, own: true } }, minor: [] },
    molfar_relations: { v: 1, people: [], hidden: [], pairs: [] },
  },
  studio: { linkedLorebookIds: ['harbour'], favorite: true, descVariants: [{ id: 'd1', label: 'winter', content: 'Cold.' }], unknownBag: { a: 1 } },
})
const book = () => ({
  id: 'harbour',
  name: 'Harbour',
  extra: { kept: true },
  entries: [
    { uid: 1, title: 'Ferry', keys: ['ferry'], secondaryKeys: [], content: 'An old ferry.', enabled: true, status: 'normal', order: 100, custom: 'x' },
    { uid: 2, title: 'Fog', keys: [], secondaryKeys: [], content: 'Thick.', enabled: true, status: 'normal', order: 100 },
  ],
})
const files = (): Files => ({
  'characters/c1/card.json': pretty(card()),
  'characters/c2/card.json': pretty({ spec: 'chara_card_v2', name: 'Pilot', studio: { embeddedLorebookId: 'harbour' } }),
  'lorebooks/harbour.json': pretty(book()),
})
const stored = (f: Files, id = 'c1') => JSON.parse(f[`characters/${id}/card.json`]!)

function previewOf(f: Files, changes: unknown, id = 'c1', kind = 'card') {
  const base = kind === 'card' ? call(f, 'GET', '/card-ops/outline', { characterId: id }).json.revision : call(f, 'GET', '/card-ops/lore', { bookId: id }).json.revision
  return call(f, 'POST', '/card-ops/preview', { v: 1, target: { kind, id }, base, changes })
}
function commit(f: Files, changes: unknown, id = 'c1', kind = 'card') {
  const p = previewOf(f, changes, id, kind)
  expect(p.json.error).toBeUndefined()
  return call(f, 'POST', '/card-ops/apply', { v: 1, previewId: p.json.previewId })
}

describe('card operations', () => {
  it('the plugin carries the current build of card-ops', () => {
    expect(outOfDate()).toBeNull()
  })

  it('outlines a card without its texts and reads only the asked fields', () => {
    const f = files()
    const out = call(f, 'GET', '/card-ops/outline', { characterId: 'c1' }).json
    expect(out.profile.subjects).toEqual([{ id: 'main', name: 'Mira' }, { id: 'cast:1', name: 'Mira' }])
    expect(out.souls).toEqual(['Mira'])
    expect(out.books).toEqual([{ id: 'harbour', name: 'Harbour', entries: 2, as: 'linked', sharedWithCount: 1, sharedWith: [{ id: 'c2', name: 'Pilot' }] }])
    expect(JSON.stringify(out)).not.toContain('Written by hand')
    const read = call(f, 'GET', '/card-ops/fields', { characterId: 'c1', fields: 'profile.identity.age', subject: 'cast:1' }).json
    expect(read.fields).toEqual([{ field: 'profile.identity.age', subject: 'cast:1', missing: false, value: '40' }])
  })

  it('writes the Summary without switching it on, and the outline says which is sent, it or the lists (#678)', () => {
    const f = files()
    // the profile writes the card here: the shared card is under Free write
    const own = stored(f)
    f['characters/c1/card.json'] = pretty({ ...own, description: '', personality: '', extensions: { ...own.extensions, molfar_profile: { ...own.extensions.molfar_profile, free: false } } })
    commit(f, [{ field: 'profile.lists.flaws', value: ['proud'], mode: 'set' }, { field: 'profile.summary', value: 'Mira waits for the fog.' }])
    const kept = stored(f)
    expect(kept.personality).toContain('Flaws: proud')
    expect(kept.personality).not.toContain('waits for the fog')
    expect(call(f, 'GET', '/card-ops/outline', { characterId: 'c1' }).json.profile.subjects[0]).toEqual({ id: 'main', name: 'Mira', summary: 'kept' })
    // the user picks it in the Profile tab
    const on = applyProfile({ cardExtras: { extensions: kept.extensions } } as never, withSummary(normalizeProfile(kept.extensions.molfar_profile), { on: true }))
    f['characters/c1/card.json'] = pretty({ ...kept, description: on.description, personality: on.personality, extensions: on.cardExtras!.extensions })
    expect(call(f, 'GET', '/card-ops/outline', { characterId: 'c1' }).json.profile.subjects[0].summary).toBe('sent')
    commit(f, [{ field: 'profile.summary', value: 'Mira no longer waits.', mode: 'set' }])
    expect(stored(f).personality).toContain('Mira no longer waits.')
    expect(stored(f).personality).not.toContain('Flaws: proud')
    expect(call(f, 'GET', '/card-ops/fields', { characterId: 'c1', fields: 'profile.summary' }).json.fields[0].value).toBe('Mira no longer waits.')
    expect(call(f, 'GET', '/card-ops/catalogue').json.fields.profile).toContain('summary')
  })

  it('names the fields a reader may ask for', () => {
    const out = call(files(), 'GET', '/card-ops/catalogue').json
    expect(out.fields.core).toContain('description')
    expect(out.fields.profile).toContain('identity.age')
    expect(out.fields.soul).toContain('class')
  })

  it('stays small on a large card', () => {
    const f = files()
    const big = card()
    big.description = 'long text '.repeat(100_000)
    ;(big as Record<string, unknown>).avatar = 'data:image/png;base64,' + 'A'.repeat(2_000_000)
    f['characters/c1/card.json'] = pretty(big)
    const out = call(f, 'GET', '/card-ops/outline', { characterId: 'c1' }).json
    const read = call(f, 'GET', '/card-ops/fields', { characterId: 'c1', fields: 'core.description' }).json
    expect(JSON.stringify(out).length).toBeLessThan(2_000)
    expect(JSON.stringify(read).length).toBeLessThan(2_000)
    const diff = previewOf(f, [{ field: 'core.scenario', value: 'At dawn.' }]).json
    expect(JSON.stringify(diff).length).toBeLessThan(500)
  })

  it('changing one Profile field of one of two namesakes keeps everything else', () => {
    const f = files()
    const before = stored(f)
    const res = commit(f, [{ field: 'profile.identity.age', subject: 'main', value: '31' }])
    expect(res.status).toBe(200)
    const after = stored(f)
    expect(after.extensions.molfar_profile.identity).toEqual({ first: 'Mira', age: '31' })
    before.extensions.molfar_profile.identity.age = '31'
    expect(after).toEqual(before)
  })

  it('writes the compiled texts of a Profile that writes them, and nothing else of the card', () => {
    const f = files()
    const own = card()
    own.description = ''
    delete (own.extensions.molfar_profile as Record<string, unknown>).free
    f['characters/c1/card.json'] = pretty(own)
    const p = previewOf(f, [{ field: 'profile.identity.age', value: '31' }])
    expect(p.json.alsoRewrites).toContain('description')
    expect(call(f, 'POST', '/card-ops/apply', { v: 1, previewId: p.json.previewId }).status).toBe(200)
    const after = stored(f)
    expect(after.description).toContain('31')
    expect(after.extensions.molfar_soul).toEqual(own.extensions.molfar_soul)
    expect(after.extensions.molfar_profile.cast[0].custom).toBe('kept')
    expect(after.extensions.molfar_profile.mine).toBe(7)
    expect(previewOf(f, [{ field: 'core.description', value: 'x', mode: 'set' }]).status).toBe(422)
    // a hand edit of a compiled text stops further Profile writes
    after.description += ' Edited by hand.'
    f['characters/c1/card.json'] = pretty(after)
    expect(previewOf(f, [{ field: 'profile.identity.age', value: '32', mode: 'set' }]).json.error).toContain('edited by hand')
  })

  it('soul, variant and relation changes touch only their own place', () => {
    const f = files()
    commit(f, [
      { field: 'soul.traits.patience', subject: 'Mira', value: 70, mode: 'set' },
      { field: 'variant.description', subject: 'd1', value: 'Colder.', mode: 'set' },
      { field: 'relations.pair', from: 'Mira', to: 'Oren', value: { rung: 4, feel: 20 } },
    ])
    const after = stored(f)
    expect(after.extensions.molfar_soul.characters.Mira).toEqual({ class: 'ally', pronouns: 'she', traits: { patience: 70 }, own: true })
    expect(after.studio.descVariants).toEqual([{ id: 'd1', label: 'winter', content: 'Colder.' }])
    expect(after.studio.unknownBag).toEqual({ a: 1 })
    expect(after.extensions.molfar_relations.pairs).toContainEqual(expect.objectContaining({ from: 'Mira', to: 'Oren', rung: 4, feel: 20 }))
    expect(after.extensions.third_party).toEqual({ nested: { n: 1 } })
    expect(after.my_tool).toEqual({ keep: ['me'] })
  })

  it('refuses without writing: unknown fields, paths, prototype keys, filled fields, wrong targets', () => {
    const f = files()
    const before = { ...f }
    const refused = (changes: unknown) => {
      const res = previewOf(f, changes)
      expect(res.status).toBeGreaterThanOrEqual(400)
      return res.json.error as string
    }
    expect(refused([{ field: 'core.avatar', value: 'x' }])).toContain('Unknown field')
    expect(refused([{ field: 'profile.__proto__.x', value: 'x' }])).toContain('Unknown field')
    expect(refused([{ field: 'core.first_mes', value: 'New.' }])).toContain('not empty')
    expect(refused([{ field: 'core.scenario', value: 'x', path: '/etc' }])).toContain('unknown key')
    expect(refused([{ field: 'profile.identity.age', subject: 'cast:9', value: 'x' }])).toContain('subject')
    expect(refused([{ field: 'soul.class', subject: 'constructor', value: 'ally', mode: 'set' }])).toContain('Unknown soul')
    expect(refused([{ field: 'core.scenario', value: 'ok' }, { field: 'core.nope', value: 'x' }])).toContain('Unknown field')
    expect(call(f, 'GET', '/card-ops/outline', { characterId: '../settings' }).status).toBe(400)
    expect(call(f, 'POST', '/card-ops/preview', JSON.parse('{"v":1,"__proto__":{},"target":{"kind":"card","id":"c1"},"base":"x","changes":[]}')).status).toBe(400)
    expect(call(f, 'POST', '/card-ops/preview', { v: 1, target: { kind: 'chat', id: 'c1' }, base: 'x', changes: [] }).status).toBe(400)
    expect(Object.keys(f).filter((k) => !k.startsWith('.cache/'))).toEqual(Object.keys(before))
    expect(f['characters/c1/card.json']).toBe(before['characters/c1/card.json']!)
  })

  it('refuses a stale preview, applies once, and undoes only what is still its own', () => {
    const f = files()
    const stale = previewOf(f, [{ field: 'core.scenario', value: 'At dawn.' }]).json.previewId
    const edited = stored(f)
    edited.first_mes = 'Changed in the editor.'
    f['characters/c1/card.json'] = pretty(edited)
    expect(call(f, 'POST', '/card-ops/apply', { v: 1, previewId: stale }).status).toBe(409)
    expect(stored(f).scenario).toBe('')

    const p = previewOf(f, [{ field: 'core.scenario', value: 'At dawn.' }]).json.previewId
    const done = call(f, 'POST', '/card-ops/apply', { v: 1, previewId: p }).json
    expect(call(f, 'POST', '/card-ops/apply', { v: 1, previewId: p }).status).toBe(404)

    const later = stored(f)
    later.first_mes = 'Edited after the apply.'
    f['characters/c1/card.json'] = pretty(later)
    expect(call(f, 'POST', '/card-ops/undo', { v: 1, undoId: done.undoId }).status).toBe(200)
    expect(stored(f)).toMatchObject({ scenario: '', first_mes: 'Edited after the apply.' })

    const second = commit(f, [{ field: 'core.scenario', value: 'At dusk.' }]).json
    const clash = stored(f)
    clash.scenario = 'Mine now.'
    f['characters/c1/card.json'] = pretty(clash)
    expect(call(f, 'POST', '/card-ops/undo', { v: 1, undoId: second.undoId }).status).toBe(409)
    expect(stored(f).scenario).toBe('Mine now.')
  })

  it('edits a shared book by uid, keeps the rest of it, and says who else it touches', () => {
    const f = files()
    const found = call(f, 'GET', '/card-ops/lore', { bookId: 'harbour', q: 'fog' }).json
    expect(found.usedBy).toBe(2)
    expect(found.entries).toEqual([{ uid: 2, title: 'Fog', keys: [], enabled: true, status: 'normal', length: 6, problems: ['no keys and not constant: it never fires'] }])
    expect(call(f, 'GET', '/card-ops/lore', { bookId: 'harbour', check: '1' }).json.check.problemCount).toBe(1)
    const p = previewOf(f, [{ uid: 2, field: 'keys', value: ['fog'] }], 'harbour', 'lorebook').json
    expect(p.affectsCount).toBe(2)
    const done = call(f, 'POST', '/card-ops/apply', { v: 1, previewId: p.previewId }).json
    const after = JSON.parse(f['lorebooks/harbour.json']!)
    const expected = book()
    expected.entries[1]!.keys = ['fog'] as never
    expect(after).toEqual(expected)
    expect(call(f, 'POST', '/card-ops/undo', { v: 1, undoId: done.undoId }).status).toBe(200)
    expect(JSON.parse(f['lorebooks/harbour.json']!)).toEqual(book())
    f['lorebooks/harbour.json'] = pretty({ ...book(), ownerChatId: 'ch1' })
    expect(previewOf(f, [{ uid: 1, field: 'content', value: 'x', mode: 'set' }], 'harbour', 'lorebook').status).toBe(422)
  })

  it('the editor adapter makes the same change as the plugin', () => {
    const changes = [
      { field: 'profile.identity.age', value: '31' },
      { field: 'soul.traits.patience', subject: 'Mira', value: 70, mode: 'set' },
      { field: 'core.scenario', value: 'At dawn.' },
    ]
    const own = card()
    own.description = ''
    delete (own.extensions.molfar_profile as Record<string, unknown>).free

    let working = cardToCharacter(own as never, 'c1')
    const ops = cardOperations({ read: () => working, canEdit: () => true, stage: (patch) => { working = { ...working, ...patch } } })
    const preview = ops.preview(ops.outline().revision, changes)
    if (preview.status !== 'ready') throw new Error(preview.status)
    const start = working
    expect(ops.apply(preview.preview)).toEqual({ status: 'applied' })
    expect(ops.apply(preview.preview)).toEqual({ status: 'consumed' })

    const f = files()
    f['characters/c1/card.json'] = pretty(own)
    commit(f, changes)
    const fromPlugin = cardToCharacter(stored(f) as never, 'c1')
    for (const key of ['description', 'personality', 'scenario'] as const) expect(working[key]).toBe(fromPlugin[key])
    const profileOf = (c: typeof working) => structuredClone((c.cardExtras?.extensions as any).molfar_profile)
    const [a, b] = [profileOf(working), profileOf(fromPlugin)]
    if (a.compiled) a.compiled.at = b.compiled.at = 0
    expect(a).toEqual(b)
    expect((working.cardExtras?.extensions as any).molfar_soul).toEqual((fromPlugin.cardExtras?.extensions as any).molfar_soul)

    expect(ops.revert(preview.preview)).toEqual({ status: 'applied' })
    expect(working.scenario).toBe(start.scenario)
    expect(working.description).toBe(start.description)
    expect(ops.preview('old', changes)).toEqual({ status: 'conflict' })
  })

  it('adds and deletes entries by uid, and undo puts both back in place', () => {
    const f = files()
    const p = previewOf(f, [
      { op: 'add', entry: { title: 'Pier', keys: ['pier'], content: 'A long pier.' } },
      { op: 'delete', uid: 1 },
      { uid: 2, field: 'keys', value: ['fog'] },
    ], 'harbour', 'lorebook').json
    expect(p.diff.map((d: any) => [d.uid, d.op ?? d.field])).toEqual([[3, 'add'], [1, 'delete'], [2, 'keys']])
    const done = call(f, 'POST', '/card-ops/apply', { v: 1, previewId: p.previewId }).json
    const after = JSON.parse(f['lorebooks/harbour.json']!)
    expect(after.entries.map((e: any) => e.uid)).toEqual([2, 3])
    expect(after.entries[1]).toMatchObject({ uid: 3, title: 'Pier', keys: ['pier'], status: 'normal', enabled: true, order: 100, position: 'after_char', selectiveLogic: 'AND_ANY' })
    expect(after.extra).toEqual({ kept: true })
    expect(call(f, 'POST', '/card-ops/undo', { v: 1, undoId: done.undoId }).status).toBe(200)
    expect(JSON.parse(f['lorebooks/harbour.json']!)).toEqual(book())
    // a new entry that could never fire, an unknown key, a uid that is not there
    expect(previewOf(f, [{ op: 'add', entry: { content: 'No keys.' } }], 'harbour', 'lorebook').status).toBe(422)
    expect(previewOf(f, [{ op: 'add', entry: { content: 'x', keys: ['x'], color: 'red' } }], 'harbour', 'lorebook').status).toBe(400)
    expect(previewOf(f, [{ op: 'delete', uid: 9 }], 'harbour', 'lorebook').status).toBe(422)
  })

  it('makes a new book, and undo removes it until something links it', () => {
    const f = files()
    expect(call(f, 'POST', '/card-ops/preview', { v: 1, target: { kind: 'new-lorebook', name: 'Docks' }, base: 'x' }).status).toBe(400)
    const p = call(f, 'POST', '/card-ops/preview', { v: 1, target: { kind: 'new-lorebook', name: 'Docks' }, changes: [{ op: 'add', entry: { title: 'Crane', keys: ['crane'], content: 'A rusty crane.' } }] }).json
    expect(Object.keys(f).some((k) => k.includes(p.bookId))).toBe(false)
    const done = call(f, 'POST', '/card-ops/apply', { v: 1, previewId: p.previewId }).json
    const made = JSON.parse(f[`lorebooks/${done.bookId}.json`]!)
    expect(made).toMatchObject({ id: done.bookId, name: 'Docks', globalActive: false, entries: [{ uid: 1, title: 'Crane' }] })
    expect(made.settings.scanDepth).toBe(4)
    commit(f, [{ field: 'books.linked', op: 'add', value: done.bookId }])
    expect(stored(f).studio.linkedLorebookIds).toEqual(['harbour', done.bookId])
    expect(call(f, 'POST', '/card-ops/undo', { v: 1, undoId: done.undoId }).status).toBe(409)
    commit(f, [{ field: 'books.linked', op: 'remove', value: done.bookId }])
    expect(call(f, 'POST', '/card-ops/undo', { v: 1, undoId: done.undoId }).json).toEqual({ ok: true, removed: done.bookId })
    expect(f[`lorebooks/${done.bookId}.json`]).toBeUndefined()
  })

  // #643: a whole book goes through the user's yes, so a new entry takes what a hand-written file could hold
  it('sets the conditions, the secret and the timing of an entry, and clears them again', () => {
    const f = files()
    const entry = {
      title: 'The heir', keys: ['Vera'], content: 'Vera is the lost heir.', position: 'at_depth', depth: 2, role: 'system', latch: true, sticky: 3, probability: 80,
      secret: { knownBy: ['Mira'], cover: 'Vera is a cook.', reveal: ['lost heir'] },
      moreKeys: [{ logic: 'NOT_ANY', keys: ['kitchen'] }], sceneFilter: { places: ['Palace'], times: ['Night'] },
    }
    const add = previewOf(f, [{ op: 'add', entry }], 'harbour', 'lorebook').json
    call(f, 'POST', '/card-ops/apply', { v: 1, previewId: add.previewId })
    const made = () => JSON.parse(f['lorebooks/harbour.json']!).entries.find((e: any) => e.title === 'The heir')
    expect(made()).toMatchObject({ ...entry, sceneFilter: { places: ['Palace'], placesExclude: false, times: ['night'], present: [] } })
    const uid = made().uid
    const clear = previewOf(f, [{ uid, field: 'secret', value: null, mode: 'set' }, { uid, field: 'sceneFilter', value: null, mode: 'set' }, { uid, field: 'latch', value: false, mode: 'set' }], 'harbour', 'lorebook').json
    const done = call(f, 'POST', '/card-ops/apply', { v: 1, previewId: clear.previewId }).json
    expect('secret' in made() || 'sceneFilter' in made()).toBe(false)
    expect(made().moreKeys).toEqual(entry.moreKeys)
    expect(call(f, 'POST', '/card-ops/undo', { v: 1, undoId: done.undoId }).status).toBe(200)
    expect(made().secret).toEqual(entry.secret)
    // a word out of place is refused, never dropped in silence
    const bad = (extra: object) => previewOf(f, [{ op: 'add', entry: { content: 'x', keys: ['x'], ...extra } }], 'harbour', 'lorebook').status
    for (const extra of [{ position: 'top' }, { probability: 0 }, { secret: { who: ['Mira'] } }, { secret: 'yes' }, { moreKeys: [{ logic: 'OR', keys: ['a'] }] }, { moreKeys: [] },
      { sceneFilter: { times: ['noonish'] } }, { sceneFilter: {} }, { sceneFilter: { places: 'Palace' } }, { latch: 'yes' }]) expect({ extra, status: bad(extra) }).toEqual({ extra, status: 400 })
    expect(previewOf(f, [{ uid, field: 'content', value: null, mode: 'set' }], 'harbour', 'lorebook').status).toBe(400)
  })

  it('makes a whole world in one step, and the card names its entries', () => {
    const f = files()
    const changes = Array.from({ length: 100 }, (_, i) => ({ op: 'add', entry: { title: `Place number ${i + 1} of the long coast`, keys: [`place${i + 1}`, `the old name of place ${i + 1}`], content: 'A place on the coast.', folder: 'Places' } }))
    const p = call(f, 'POST', '/card-ops/preview', { v: 1, target: { kind: 'new-lorebook', name: 'Coast' }, changes })
    expect(p.status).toBe(200)
    expect(p.json.diff).toHaveLength(101)
    const ask = handleRoute({ method: 'POST', path: '/card-ops/apply', query: {}, body: { v: 1, previewId: p.json.previewId }, from: 'agent' }, memHost(f)) as { status: number; json: any }
    expect(ask.status).toBe(428)
    expect(ask.json.confirm.question).toBe('Create the lorebook "Coast" with 100 entries?')
    const detail: string = ask.json.confirm.detail
    expect(detail.startsWith('+ Place number 1 of the long coast (place1, the old name of place 1)\n')).toBe(true)
    // the engine cuts a card at 4000 characters: the count of the rest must survive that
    expect(detail.length).toBeLessThan(4000)
    const shown = detail.split('\n').length - 1
    expect(detail.endsWith(`... and ${100 - shown} more`)).toBe(true)
    const done = call(f, 'POST', '/card-ops/apply', { v: 1, previewId: p.json.previewId }).json
    expect(JSON.parse(f[`lorebooks/${done.bookId}.json`]!).entries).toHaveLength(100)
    expect(call(f, 'POST', '/card-ops/preview', { v: 1, target: { kind: 'new-lorebook', name: 'Coast' }, changes: [...changes, changes[0]] }).status).toBe(400)
  })

  it('links only a book that is there and is not a chat world', () => {
    const f = files()
    f['lorebooks/world-ch1.json'] = pretty({ id: 'world-ch1', name: 'World', ownerChatId: 'ch1', entries: [] })
    expect(previewOf(f, [{ field: 'books.linked', op: 'add', value: 'nope' }]).status).toBe(422)
    expect(previewOf(f, [{ field: 'books.linked', op: 'add', value: 'world-ch1' }]).status).toBe(422)
    expect(previewOf(f, [{ field: 'books.linked', op: 'add', value: 'harbour' }]).status).toBe(422)
    expect(previewOf(f, [{ field: 'books.linked', value: 'harbour' }]).status).toBe(400)
  })

  it('adds a cast member, a soul and pictures, and keeps the rest of the card', () => {
    const f = files()
    const before = stored(f)
    const asset = '/v1/assets/' + 'a'.repeat(64)
    const done = commit(f, [
      { field: 'profile.cast', op: 'add', value: 'Oskar' },
      { field: 'soul', op: 'add', subject: 'Oskar', value: { class: 'neutral', pronouns: 'he' } },
      { field: 'gallery', op: 'add', value: { url: asset, caption: 'At the pier' } },
      { field: 'sprite', op: 'add', value: { name: 'joy', url: asset } },
    ]).json
    const after = stored(f)
    expect(after.extensions.molfar_profile.cast.map((m: any) => m.identity.first)).toEqual(['Mira', 'Oskar'])
    expect(after.extensions.molfar_soul.characters.Oskar).toEqual({ class: 'neutral', pronouns: 'he', locked: true, ratedBy: 'molfar' })
    expect(after.extensions.molfar_soul.characters.Mira).toEqual(before.extensions.molfar_soul.characters.Mira)
    expect(after.studio.gallery).toEqual([{ id: expect.stringMatching(/^gal_/), url: asset, type: 'image', caption: 'At the pier' }])
    expect(after.studio.expressions).toEqual([{ name: 'joy', url: asset }])
    expect(after.studio.unknownBag).toEqual({ a: 1 })
    expect(after.my_tool).toEqual(before.my_tool)
    const out = call(f, 'GET', '/card-ops/outline', { characterId: 'c1' }).json
    expect(out.pictures).toEqual({ gallery: [{ id: after.studio.gallery[0].id, caption: 'At the pier', stored: true }], galleryCount: 1, sprites: [{ name: 'joy' }], spriteCount: 1 })
    // a picture that is not in the asset store, a second soul of one name, a sprite twice without "set"
    expect(previewOf(f, [{ field: 'gallery', op: 'add', value: { url: 'data:image/png;base64,AAAA' } }]).status).toBe(400)
    expect(previewOf(f, [{ field: 'soul', op: 'add', subject: 'oskar' }]).status).toBe(422)
    expect(previewOf(f, [{ field: 'sprite', op: 'add', value: { name: 'Joy', url: asset } }]).status).toBe(422)
    expect(previewOf(f, [{ field: 'sprite', op: 'add', value: { name: 'Joy', url: '/v1/assets/' + 'b'.repeat(64) }, mode: 'set' }]).status).toBe(200)
    expect(call(f, 'POST', '/card-ops/undo', { v: 1, undoId: done.undoId }).status).toBe(200)
    expect(stored(f)).toEqual(before)
  })

  it('proposes habits, and leaves an accepted one alone unless told "set"', () => {
    const f = files()
    f['characters/c1/memory.json'] = pretty({ v: 1, skills: [{ id: 'k2', name: 'Knots', rule: 'Ties every rope twice.', on: true, origin: 'user', state: 'accepted' }], nextSkill: 2, inject: { habitsMaxTokens: 300 } })
    const read = call(f, 'GET', '/card-ops/habits', { characterId: 'c1' }).json
    expect(read.habits.map((k: any) => [k.id, k.state])).toEqual([['k2', 'accepted']])
    const habit = (changes: unknown) => call(f, 'POST', '/card-ops/preview', { v: 1, target: { kind: 'habits', id: 'c1' }, base: call(f, 'GET', '/card-ops/habits', { characterId: 'c1' }).json.revision, changes })
    expect(habit([{ op: 'add', name: 'Again', rule: 'Ties every rope twice!' }]).status).toBe(422)
    expect(habit([{ op: 'edit', id: 'k2', rule: 'Ties it once.' }]).status).toBe(422)
    const p = habit([{ op: 'add', name: 'Fog  horn', rule: 'Counts the horns.\n\nNever says why.', when: 'in fog' }]).json
    const done = call(f, 'POST', '/card-ops/apply', { v: 1, previewId: p.previewId }).json
    const mem = JSON.parse(f['characters/c1/memory.json']!)
    expect(mem.skills).toBeUndefined()
    expect(mem.inject).toEqual({ habitsMaxTokens: 300 })
    expect(mem.nextHabit).toBe(3)
    expect(mem.habits[1]).toEqual({ id: 'k3', name: 'Fog horn', rule: 'Counts the horns.\nNever says why.', when: 'in fog', on: true, origin: 'molfar', state: 'proposed' })
    expect(habit([{ op: 'remove', id: 'k3' }, { op: 'edit', id: 'k2', on: false, mode: 'set' }]).status).toBe(200)
    expect(call(f, 'POST', '/card-ops/undo', { v: 1, undoId: done.undoId }).status).toBe(200)
    expect(JSON.parse(f['characters/c1/memory.json']!).habits.map((k: any) => k.id)).toEqual(['k2'])
    expect(JSON.parse(f['characters/c1/memory.json']!).nextHabit).toBe(3)
    // a card with no memory file yet
    expect(call(f, 'GET', '/card-ops/habits', { characterId: 'c2' }).json).toEqual({ characterId: 'c2', revision: 'none', habits: [], max: 30 })
    expect(call(f, 'GET', '/card-ops/habits', { characterId: 'zz' }).status).toBe(404)
  })

  it('says which groups, personas and chats use a book', () => {
    const f = files()
    f['groups/g1.json'] = pretty({ name: 'Crew', memberIds: ['c1'], linkedLorebookIds: ['harbour'] })
    f['personas/p1.json'] = pretty({ id: 'p1', name: 'Me', lorebookIds: ['harbour'] })
    f['personas/p2.json'] = pretty({ id: 'p2', name: 'Other', lorebookIds: ['elsewhere'] })
    f['chats/ch1.meta.json'] = pretty({ title: 'Night shift', lorebookIds: ['harbour'] })
    f['chats/ch1.jsonl'] = '{"text":"harbour"}\n'
    const lore = call(f, 'GET', '/card-ops/lore', { bookId: 'harbour', q: 'fog' }).json
    expect(lore.alsoUsedBy).toEqual({ groups: [{ id: 'g1', name: 'Crew' }], personas: [{ id: 'p1', name: 'Me' }], chats: [{ id: 'ch1', name: 'Night shift' }], chatCount: 1 })
    expect(previewOf(f, [{ uid: 2, field: 'keys', value: ['fog'] }], 'harbour', 'lorebook').json.affectsAlso.groups).toHaveLength(1)
  })

  // #632: the agent writes only after the user's yes; the engine shows the route's card and sends again, confirmed
  it('asks the user before an apply or an undo the agent sends', () => {
    const f = files()
    const agent = (path: string, body: unknown, confirmed = false) =>
      handleRoute({ method: 'POST', path, query: {}, body, from: 'agent', ...(confirmed ? { confirmed: true } : {}) }, memHost(f)) as { status: number; json: any }
    const p = previewOf(f, [{ field: 'core.scenario', value: 'A foggy pier.' }])
    const ask = agent('/card-ops/apply', { v: 1, previewId: p.json.previewId })
    expect(ask.status).toBe(428)
    expect(ask.json.confirm.question).toBe("Change 1 thing in Harbour Crew's card?")
    expect(ask.json.confirm.detail).toContain('~ core.scenario: (empty)  =>  A foggy pier.')
    expect(ask.json.confirm.yes).toBe('Apply')
    expect(stored(f).scenario).toBe('')
    // the preview is still there: the same request, now confirmed, writes it
    const done = agent('/card-ops/apply', { v: 1, previewId: p.json.previewId }, true)
    expect(done.status).toBe(200)
    expect(stored(f).scenario).toBe('A foggy pier.')
    const back = agent('/card-ops/undo', { v: 1, undoId: done.json.undoId })
    expect(back.status).toBe(428)
    expect(back.json.confirm.question).toBe("Undo Molfar's change to Harbour Crew's card?")
    expect(stored(f).scenario).toBe('A foggy pier.')
    expect(agent('/card-ops/undo', { v: 1, undoId: done.json.undoId }, true).status).toBe(200)
    expect(stored(f).scenario).toBe('')
    // a stale preview fails before anyone is asked
    const stale = previewOf(f, [{ field: 'core.scenario', value: 'Again.' }])
    commit(f, [{ field: 'core.personality', value: 'Calm.' }])
    expect(agent('/card-ops/apply', { v: 1, previewId: stale.json.previewId }).status).toBe(409)
    // a shared book names who else the change reaches
    const lp = previewOf(f, [{ uid: 2, field: 'content', value: 'Thin.', mode: 'set' }], 'harbour', 'lorebook')
    const lask = agent('/card-ops/apply', { v: 1, previewId: lp.json.previewId })
    expect(lask.json.confirm.question).toBe('Change 1 thing in the lorebook "Harbour"?')
    expect(lask.json.confirm.detail).toContain('This book is shared: the change reaches 2 cards.')
    // the editor's own request is not asked
    expect(call(f, 'POST', '/card-ops/apply', { v: 1, previewId: lp.json.previewId }).status).toBe(200)
  })
})
