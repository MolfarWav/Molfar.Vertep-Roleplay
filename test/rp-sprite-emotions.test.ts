/**
 * Which face a reply shows on a small set, the twelve faces Social's character art has: everyday words, words that
 * only look like an emotion, denial, the end of a reply over its start, and the mood the Dashboard read.
 */
import { describe, expect, it } from 'bun:test'
import { detectExpressionLabels, isKnownEmotion, readEmotion, resolveExpressionSprite } from '../src/lib/expressions'
import { moodFor, moodsOf } from '../src/lib/sprite-moods'
import { memberSprite, type StageMember } from '../src/lib/sprite-stage'

const FACES = ['angry', 'calm', 'disgust', 'laugh', 'love', 'sad', 'scared', 'shy', 'sleepy', 'smile', 'smirk', 'surprised']
const set = FACES.map((name) => ({ name, url: name }))
const face = (text: string, mood?: { text: string; changed: boolean }) => resolveExpressionSprite(readEmotion(text, mood), set)!.name

describe('twelve faces', () => {
  const CASES: [string, string][] = [
    ['smile', 'Вона тепло всміхнулася і поправила пасмо.'],
    ['laugh', 'Вона голосно засміялася.'],
    ['laugh', 'She burst out laughing.'],
    ['smirk', 'He smirked at you.'],
    ['smirk', 'Вона хитро посміхнулася.'],
    ['sleepy', 'Вона позіхнула і потерла очі.'],
    ['shy', 'Її щоки спалахнули, вона відвела погляд.'],
    ['surprised', 'Її очі розширилися.'],
    ['angry', '"Get out!" he hissed through clenched teeth.'],
    ['sad', 'Она заплакала, закрыв лицо руками.'],
    ['scared', 'Он побледнел и попятился.'],
    ['disgust', 'She wrinkled her nose.'],
    ['love', 'Він притиснув її до себе і поцілував.'],
    ['calm', 'Вона поставила чашку на стіл.'],
  ]
  for (const [want, text] of CASES) it(`${want}: ${text}`, () => expect(face(text)).toBe(want))

  it('every emotion the rules know lands on a face that is not the fallback, or on the resting one', () => {
    for (const [label, want] of Object.entries({ grief: 'sad', remorse: 'sad', nervousness: 'scared', annoyance: 'angry', gratitude: 'smile', pride: 'smirk', realization: 'surprised', hurt: 'sad', caring: 'love', determined: 'smirk', thinking: 'calm' })) {
      expect(resolveExpressionSprite([label], set)?.name).toBe(want)
    }
  })
  it('a sprite named in words of another language is found by what it says', () => {
    const own = ['спокійна', 'засмучена', 'засміялась'].map((name) => ({ name, url: name }))
    expect(resolveExpressionSprite(detectExpressionLabels('She sobs.'), own)?.name).toBe('засмучена')
    expect(resolveExpressionSprite(detectExpressionLabels('She sits down.'), own)?.name).toBe('спокійна')
  })
})

describe('names the app knows', () => {
  it('every face of the small set, labels, synonyms and words; not a stray name', () => {
    for (const n of [...FACES, 'joy', 'Happy', 'neutral', 'спокійна', 'засмучена']) expect([n, isKnownEmotion(n)]).toEqual([n, true])
    for (const n of ['img', 'xyzzy', 'sheet', '']) expect([n, isKnownEmotion(n)]).toEqual([n, false])
  })
})

describe('words that only look like an emotion', () => {
  for (const s of [
    'Вона зробила ще кілька кроків ближче, більше не поспішаючи.', 'Він узяв більшу шоколадку і подивився у вікно.',
    'Она взяла большой рюкзак и больше не оглядывалась.', 'У лютому вона купила футболку.', 'Скулы у неё были острые.',
    'He painted the wall beside a crystal vase; a wonderful, awesome room.', 'She got out of bed and opened the window.',
  ]) it(s, () => expect(detectExpressionLabels(s)).toEqual([]))
})

describe('how the words are weighed', () => {
  it('a denied emotion and the user\'s own do not count', () => {
    expect(face('"I am not angry," she smiled.')).toBe('smile')
    expect(face('She was no longer afraid; she smiled.')).toBe('smile')
    expect(detectExpressionLabels('She looks at your smile.')).toEqual([])
    // a double denial says yes
    expect(face('Він не міг не всміхнутися.')).toBe('smile')
  })
  it('the end of a reply weighs more than its start', () => {
    expect(face('She laughs at the joke. She pours the tea. She sits down. Then her tears start to fall.')).toBe('sad')
  })
  it('what is told weighs more than what is said', () => {
    expect(face('She smiles. "You cry too much."')).toBe('smile')
  })
})

describe('the Dashboard\'s mood', () => {
  const kept = { length: 10, moods: { Aria: { text: 'wary, tense', changed: true } } }
  it('decides where the prose says nothing, and gives way where the prose is loud', () => {
    expect(face('She sets the cup down.', { text: 'furious', changed: false })).toBe('angry')
    expect(face('She laughs, doubled over. She laughs until she wheezes, giggling.', { text: 'calm', changed: false })).toBe('laugh')
  })
  it('is read only for the reply the Dashboard read, by name, while its text stands', () => {
    const view = { key: 'm1#0', stale: false, chars: { Aria: { mood: 'wary', moodWas: 'calm' }, Bo: { mood: null, moodWas: null } } } as never
    const msg = { id: 'm1', activeSwipe: 0, role: 'assistant' as const }
    expect(moodsOf(view, msg)).toEqual({ Aria: { text: 'wary', changed: true } })
    expect(moodsOf(view, { ...msg, activeSwipe: 1 })).toBeNull()
    expect(moodsOf({ ...(view as object), stale: true } as never, msg)).toBeNull()
    expect(moodFor(kept, 10, 'Aria')?.text).toBe('wary, tense')
    expect(moodFor(kept, 11, 'Aria')).toBeNull()
    expect(moodFor(kept, 10, 'Bo')).toBeNull()
  })
  it('reaches a sprite window', () => {
    const m: StageMember = { key: 'c:1', name: 'Aria', card: { expressions: set }, character: '', outfitKey: '', voice: null, ownerId: null }
    const said = { text: 'She sets the cup down.', ago: 0, order: 0 }
    expect(memberSprite(m, said, undefined)?.sprite.name).toBe('calm')
    expect(memberSprite(m, said, undefined, 'bust', kept.moods.Aria)?.sprite.name).toBe('scared')
  })
})
