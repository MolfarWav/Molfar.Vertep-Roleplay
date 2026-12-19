/**
 * Sprite views (portrait, bust, full): a sprite may say how much of the character it shows. A card without views
 * behaves as before; a waist-up `joy` and a full-length `joy` are two slots; file names, the batch, the chat's
 * choice, the card's load and save and the CHARX asset names all keep the view.
 */
import { describe, expect, it } from 'bun:test'
import {
  emotionAssetName,
  hasSpriteSets,
  parseEmotionAssetName,
  parseSpriteFile,
  pickView,
  resolveSprite,
  spriteKey,
  viewOf,
  viewsIn,
} from '../src/lib/expressions'
import { pickSprite } from '../src/lib/sprite-pick'
import { batchFromNames, batchGroups, mergeSprites, planBatch, setGroup } from '../src/lib/sprite-batch'

;(globalThis as { location?: unknown }).location ??= { pathname: '/app/user/roleplay/', origin: 'http://localhost', href: 'http://localhost/app/user/roleplay/' }
const { cardToCharacter, characterToCard } = await import('../src/lib/engine')

const sp = (name: string, view?: string, outfit?: string) => ({ name, url: `u:${outfit ?? 'default'}/${view ?? '-'}/${name}`, ...(view ? { view } : {}), ...(outfit ? { outfit } : {}) })

describe('the view of a sprite', () => {
  it('is one of three words, anything else is none', () => {
    expect(viewOf({ view: 'Full' })).toBe('full')
    expect(viewOf({ view: 'bust' })).toBe('bust')
    expect(viewOf({ view: 'legs' })).toBe('')
    expect(viewOf({})).toBe('')
  })
  it('makes its own slot', () => {
    expect(spriteKey(sp('joy', 'bust'))).not.toBe(spriteKey(sp('joy', 'full')))
    expect(spriteKey(sp('joy'))).not.toBe(spriteKey(sp('joy', 'full')))
    expect(spriteKey(sp('Joy', 'FULL'))).toBe(spriteKey(sp('joy', 'full')))
    // a word that is not a view is ignored, so an odd value does not split a slot
    expect(spriteKey({ name: 'joy', url: null, view: 'legs' })).toBe(spriteKey(sp('joy')))
  })
  it('turns the grouped view on', () => {
    expect(hasSpriteSets([sp('joy'), sp('anger')])).toBe(false)
    expect(hasSpriteSets([sp('joy'), sp('joy', 'full')])).toBe(true)
  })
})

describe('reading a file name', () => {
  it('finds the view words', () => {
    expect(parseSpriteFile('joy_portrait.png')).toMatchObject({ emotion: 'joy', view: 'portrait', outfit: '' })
    expect(parseSpriteFile('avatar-anger.webp')).toMatchObject({ emotion: 'anger', view: 'portrait' })
    expect(parseSpriteFile('joy_bust.png')).toMatchObject({ emotion: 'joy', view: 'bust' })
    expect(parseSpriteFile('waist_up_joy.png')).toMatchObject({ emotion: 'joy', view: 'bust', outfit: '' })
    expect(parseSpriteFile('Aria_joy_dress_full.png', [{ label: 'Aria', key: 'Aria' }])).toMatchObject({ character: 'Aria', outfit: 'dress', emotion: 'joy', view: 'full' })
    expect(parseSpriteFile('fullbody_sadness.png')).toMatchObject({ emotion: 'sadness', view: 'full' })
    expect(parseSpriteFile('full_body_sadness.png')).toMatchObject({ emotion: 'sadness', view: 'full', outfit: '' })
  })
  it('leaves names without a view as they were', () => {
    expect(parseSpriteFile('joy_pyjamas.png')).toMatchObject({ emotion: 'joy', outfit: 'pyjamas', view: '' })
    // a lone view word is kept as the slot's name
    expect(parseSpriteFile('portrait.png')).toMatchObject({ emotion: 'portrait', view: '' })
  })
})

describe('which sprite shows', () => {
  const mixed = [sp('joy', 'bust'), sp('neutral', 'bust'), sp('joy', 'full'), sp('anger', 'full')]
  it('an old card shows what it always did', () => {
    const old = [sp('joy'), sp('neutral')]
    expect(resolveSprite(['joy'], old)?.url).toBe('u:default/-/joy')
    expect(resolveSprite(['joy'], old, { view: 'full' })?.url).toBe('u:default/-/joy')
  })
  it('the wanted view wins over the emotion', () => {
    expect(resolveSprite(['joy'], mixed, { view: 'full' })?.url).toBe('u:default/full/joy')
    expect(resolveSprite(['anger'], mixed, { view: 'bust' })?.url).toBe('u:default/bust/neutral')
  })
  it('with no choice: sprites that say none, else the first view', () => {
    expect(pickView(['bust', 'full'])).toBe('bust')
    expect(pickView(['full', ''])).toBe('')
    expect(pickView(['full', ''], 'full')).toBe('full')
    expect(pickView([], 'full')).toBeNull()
    expect(resolveSprite(['joy'], mixed)?.url).toBe('u:default/bust/joy')
  })
  it('the chat choice reaches the message picture, inside the outfit', () => {
    const card = { expressions: [...mixed, sp('joy', 'portrait', 'coat')] }
    const p = pickSprite('She smiles, happy.', card, [], undefined, { '': 'full' })
    expect(p?.views).toEqual(['bust', 'full'])
    expect(p?.view).toBe('full')
    expect(p?.sprite.url).toBe('u:default/full/joy')
    expect(viewsIn(card.expressions.filter((s) => s.outfit === 'coat'))).toEqual(['portrait'])
  })
})

describe('the batch keeps the view', () => {
  it('groups, plans and merges by view', () => {
    let files = batchFromNames(['joy_bust.png', 'joy_full.png', 'anger.png'], [])
    expect(batchGroups(files).map((g) => g.view)).toEqual(['bust', 'full', ''])
    // the user picks a view for the rest
    files = setGroup(files, [2], { view: 'full' })
    expect(files[2]!.view).toBe('full')
    const plan = planBatch(files, [], 'replace')
    expect(plan.adds.map((a) => a.view)).toEqual(['bust', 'full', 'full'])
    const { list } = mergeSprites([sp('joy', 'bust')], plan.adds.map((a) => ({ ...a, url: `new:${a.name}` })))
    expect(list).toHaveLength(3)
    expect(list.find((s) => s.view === 'full' && s.name === 'joy')?.url).toBe('new:joy')
    expect(list.find((s) => s.view === 'bust')?.url).toBe('new:joy')
  })
  it('setting none takes the view away', () => {
    const files = setGroup(batchFromNames(['joy_full.png'], []), [0], { view: '' })
    expect(files[0]!.view).toBe('')
  })
})

describe('saving, loading and CHARX keep the view', () => {
  it('the card round trip keeps a valid view and drops a wrong one', () => {
    const c = cardToCharacter({ name: 'V', data: { name: 'V' }, studio: { expressions: [sp('joy', 'full'), { name: 'anger', url: null, view: 'legs' }, sp('neutral')] } } as never, 'c1')
    expect(c.expressions.map((e) => e.view)).toEqual(['full', undefined, undefined])
    const back = characterToCard(c) as { studio: { expressions: { view?: string }[] } }
    expect(back.studio.expressions[0]!.view).toBe('full')
    expect(cardToCharacter(back as never, 'c1').expressions[0]!.view).toBe('full')
  })
  it('asset names carry the view on the outfit part', () => {
    expect(emotionAssetName(sp('joy'))).toBe('joy')
    expect(emotionAssetName(sp('joy', undefined, 'dress'))).toBe('dress__joy')
    expect(emotionAssetName(sp('joy', 'full'))).toBe('default@full__joy')
    expect(emotionAssetName({ ...sp('joy', 'bust', 'dress'), character: 'Aria' })).toBe('Aria__dress@bust__joy')
    for (const s of [sp('joy', 'full'), sp('joy', 'portrait', 'coat'), { ...sp('joy', 'bust'), character: 'Aria' }, sp('joy', undefined, 'dress')]) {
      const back = parseEmotionAssetName(emotionAssetName(s))
      expect(back.name).toBe(s.name)
      expect(back.view).toBe(s.view as never)
      expect(back.outfit).toBe(s.outfit as never)
    }
    // an outfit with an @ that is not a view stays the outfit
    expect(parseEmotionAssetName('me@home__joy')).toEqual({ name: 'joy', outfit: 'me@home' })
  })
})
