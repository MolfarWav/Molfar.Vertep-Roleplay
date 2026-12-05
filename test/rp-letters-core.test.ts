/**
 * Letters from cards (#72, src/lib/letters-core.ts): who is due, in what order, and what the inbox does with a letter.
 */
import { describe, expect, it } from 'bun:test'
import { candidatesFor, FAIL_AFTER, isFailing, lettersOf, nextStreak, NO_STREAK, showLettersOffer, type FailStreak, type Letter } from '../src/lib/letters-core'
import { failReason, inboxRows, type FailedItem } from '../src/lib/attention-core'
import { holdQuote, QUOTE_TTL_MS, quoteOf, takeQuote } from '../src/lib/letter-quote'

const DAY = 86_400_000
const now = 1_000 * DAY
const card = (id: string, extra: Record<string, unknown> = {}) => ({ id, isGroup: false, cardExtras: undefined, createdAt: now - 40 * DAY, lastChatAt: 0, ...extra }) as any
const chat = (id: string, characterId: string, ago: number) => ({ id, characterId, updatedAt: now - ago * DAY })
const base = { now, config: { idleDays: 14 }, skip: new Set<string>() }

describe('candidatesFor', () => {
  it('idle chats first (the longest idle first), then unplayed cards, then played cards without a Soul', () => {
    const out = candidatesFor({
      ...base,
      characters: [card('a', { lastChatAt: 1 }), card('b', { lastChatAt: 1 }), card('c'), card('d', { createdAt: now - 90 * DAY }), card('e', { lastChatAt: 1 })],
      chats: [chat('ca', 'a', 20), chat('cb', 'b', 60), chat('ce', 'e', 5)],
    })
    expect(out.map((c) => `${c.why}:${c.characterId}`)).toEqual(['idle:b', 'idle:a', 'unplayed:d', 'unplayed:c', 'nosoul:e'])
    expect(out[0]).toEqual({ characterId: 'b', chatId: 'cb', why: 'idle' })
  })
  it('one entry per card, from its newest chat', () => {
    const out = candidatesFor({ ...base, characters: [card('a', { lastChatAt: 1 })], chats: [chat('old', 'a', 50), chat('new', 'a', 20)] })
    expect(out).toEqual([{ characterId: 'a', chatId: 'new', why: 'idle' }])
  })
  it('a chat played within the threshold, a recent card and a card in the middle of play write nothing', () => {
    const out = candidatesFor({
      ...base,
      characters: [card('a', { lastChatAt: 1 }), card('b', { createdAt: now - 3 * DAY }), card('c', { lastChatAt: 1 })],
      chats: [chat('ca', 'a', 1), chat('cc', 'c', 2)],
    })
    expect(out).toEqual([])
  })
  it('leaves out groups, assistant cards, muted cards and cards with an unread letter', () => {
    const out = candidatesFor({
      ...base,
      characters: [
        card('g', { isGroup: true }),
        card('as', { cardExtras: { extensions: { molfar_card_type: 'assistant' } } }),
        card('m'),
        card('u'),
        card('ok'),
      ],
      chats: [],
      skip: new Set(['m', 'u']),
    })
    expect(out.map((c) => c.characterId)).toEqual(['ok'])
  })
  it('a card the app knows has a Soul is not asked for the Soul nudge, but can still write as idle', () => {
    const chars = [card('a', { lastChatAt: 1 }), card('b', { lastChatAt: 1 })]
    const out = candidatesFor({ ...base, characters: chars, chats: [chat('ca', 'a', 5), chat('cb', 'b', 30)], hasSoul: () => true })
    expect(out).toEqual([{ characterId: 'b', chatId: 'cb', why: 'idle' }])
  })
  it('follows the idle threshold', () => {
    const chars = [card('a', { lastChatAt: 1 })]
    expect(candidatesFor({ ...base, config: { idleDays: 30 }, characters: chars, chats: [chat('ca', 'a', 20)] }).map((c) => c.why)).toEqual(['nosoul'])
    expect(candidatesFor({ ...base, config: { idleDays: 7 }, characters: chars, chats: [chat('ca', 'a', 20)] }).map((c) => c.why)).toEqual(['idle'])
  })
})

describe('lettersOf', () => {
  it('keeps usable letters newest first and drops the rest', () => {
    const out = lettersOf({ letters: [{ id: 'x', characterId: 'a', why: 'idle', text: ' hi there ', at: 1 }, { id: 'y', characterId: 'b', why: 'weird', text: 'ok', at: 5, chatId: 'c1' }, { id: 'z', characterId: 'c', text: '   ' }, null, 4] })
    expect(out.map((l) => l.id)).toEqual(['y', 'x'])
    expect(out[0]!.why).toBe('idle')
    expect(out[0]!.chatId).toBe('c1')
    expect(out[1]!.text).toBe('hi there')
    expect(lettersOf(undefined)).toEqual([])
  })
})

describe('the inbox and letters', () => {
  const letter = (id: string, at: number): Letter => ({ id, characterId: 'a', why: 'idle', text: 'Where are you?', at })
  const input = { settings: undefined, litopys: {}, soul: [], chatName: () => '', cardName: (id: string) => (id === 'a' ? 'Ilsa' : '') }
  it('lists letters after the other kinds and counts each as one', () => {
    const r = inboxRows({ ...input, letters: [letter('l1', 1), letter('l2', 2)], litopys: { c1: 2 } })
    expect(r.rows.map((x) => x.kind)).toEqual(['litopys', 'letter', 'letter'])
    expect(r.total).toBe(4)
    const row = r.rows[1]!
    expect(row.kind === 'letter' && row.name).toBe('Ilsa')
  })
  it('never counts a letter as a failure: the badge stays calm', () => {
    const r = inboxRows({ ...input, letters: [letter('l1', 1)] })
    expect(r.failures).toBe(0)
    expect(r.total).toBe(1)
  })
})

describe('read letters', () => {
  const input = { settings: undefined, litopys: {}, soul: [], chatName: () => '', cardName: () => 'Ilsa' }
  it('lettersOf keeps readAt and lists unread first', () => {
    const out = lettersOf({ letters: [{ id: 'old', characterId: 'a', text: 'unread one', at: 1 }, { id: 'new', characterId: 'a', text: 'read one', at: 9, readAt: 10 }, { id: 'bad', characterId: 'a', text: 'x', at: 5, readAt: 'no' }] })
    expect(out.map((l) => l.id)).toEqual(['bad', 'old', 'new'])
    expect(out[2]!.readAt).toBe(10)
    expect('readAt' in out[0]!).toBe(false)
  })
  it('a read letter stays listed but is not counted', () => {
    const r = inboxRows({ ...input, letters: [{ id: 'l1', characterId: 'a', why: 'idle', text: 'Hi', at: 2 }, { id: 'l2', characterId: 'a', why: 'idle', text: 'Hi', at: 1, readAt: 3 }] })
    expect(r.rows.length).toBe(2)
    expect(r.total).toBe(1)
  })
})

describe('the letter quote', () => {
  it('quotes every line and leaves room to write under it', () => {
    expect(quoteOf('Come back.\n\nThe tea is cold.\n')).toBe('> Come back.\n>\n> The tea is cold.\n\n')
  })
  it('waits for a new chat with the same card, once, and goes stale', () => {
    holdQuote('c1', 'q', 1000)
    expect(takeQuote('c2', 1000)).toBeNull()
    expect(takeQuote('c1', 2000)).toBe('q')
    expect(takeQuote('c1', 2000)).toBeNull()
    holdQuote('c1', 'q', 0)
    expect(takeQuote('c1', QUOTE_TTL_MS + 1)).toBeNull()
  })
})

describe('the offer card', () => {
  it('shows only while the plugin is there, the switch is off and "Not now" was not pressed', () => {
    expect(showLettersOffer({ available: true, enabled: false, dismissed: false })).toBe(true)
    expect(showLettersOffer({ available: true, enabled: true, dismissed: false })).toBe(false)
    expect(showLettersOffer({ available: true, enabled: false, dismissed: true })).toBe(false)
    expect(showLettersOffer({ available: false, enabled: false, dismissed: false })).toBe(false)
  })
})

describe('the failure streak (#198)', () => {
  const fail = { written: false, failure: { code: 'error', message: '429 rate limit' } }
  const run = (steps: Parameters<typeof nextStreak>[1][]): FailStreak => steps.reduce((s, p, i) => nextStreak(s, p, 1000 + i), NO_STREAK)
  it('one or two bad passes stay quiet; the third in a row shows', () => {
    expect(isFailing(run([fail, fail]))).toBe(false)
    const three = run([fail, fail, fail])
    expect(FAIL_AFTER).toBe(3)
    expect(isFailing(three)).toBe(true)
    expect(three).toMatchObject({ n: 3, since: 1002, code: 'error', message: '429 rate limit' })
  })
  it('`since` is when the streak reached three, not the latest try: a dismissed row stays dismissed', () => {
    const more = run([fail, fail, fail, fail, fail])
    expect(more.n).toBe(5)
    expect(more.since).toBe(1002)
  })
  it('a letter clears the streak; a pass that asked nobody, or was refused only about cards, leaves it', () => {
    const two = run([fail, fail])
    expect(nextStreak(two, { written: true, failure: null }, 5000)).toEqual(NO_STREAK)
    expect(nextStreak(two, { written: false, failure: null }, 5000)).toEqual(two)
  })
  it('shows as a failure row that names the letters, in plain words', () => {
    const item = (code: string, message: string): FailedItem => ({ worker: 'letters', ref: 'letters', title: '', code, message, at: 1 })
    expect(failReason(item('no-model', ''), 'en')).toContain('No model')
    expect(failReason(item('bad-reply', ''), 'en')).toContain('nothing')
    expect(failReason(item('error', '429 Too Many Requests'), 'en')).toContain('busy')
    const r = inboxRows({ settings: undefined, litopys: {}, soul: [], chatName: () => '', cardName: () => '', failed: [item('error', 'x')], dismissed: new Set(), letters: [] } as any)
    expect(r.failures).toBe(1)
    expect(r.rows[0]).toMatchObject({ kind: 'failed' })
  })
})
