// Letters from cards (#72): the pure part, no network and no DOM, so tests import it directly.
// The plugin (plugins/letters) owns the data, the limits and the model call; this file decides who is due.
import type { Character, Chat } from '@/lib/types'
import { cardTypeOf } from '@/lib/soul'

export type LetterWhy = 'idle' | 'unplayed' | 'nosoul' | 'meanwhile'

/** One letter, as GET /letters lists it: unread, or read in the reader and kept until dismissed. */
export interface Letter {
  id: string
  characterId: string
  chatId?: string
  why: LetterWhy
  /** a news letter (#449 M3): the Meanwhile event ("m3") or rumour ("r1") it tells, and the registry id of who wrote it */
  ref?: string
  by?: string
  text: string
  at: number
  model?: string
  /** opened in the reader: it stays in the inbox until dismissed, but no longer counts on the badge */
  readAt?: number
}

export interface LettersConfig {
  enabled: boolean
  idleDays: number
  perDay: number
  perCardDays: number
  model: string
}

export const DEFAULT_LETTERS_CONFIG: LettersConfig = { enabled: false, idleDays: 14, perDay: 3, perCardDays: 30, model: '' }

/** localStorage key of "Not now" on the offer card. */
export const LETTERS_OFFER_KEY = 'rp.letters.offer'

/** The offer card shows while the plugin is there, the switch is off and the player has not said "Not now". */
export function showLettersOffer(s: { available: boolean; enabled: boolean; dismissed: boolean }): boolean {
  return s.available && !s.enabled && !s.dismissed
}

/** One card the pass may ask the plugin about; `chatId` is set for an idle chat and for news, `ref` for news. */
export interface LetterCandidate {
  characterId: string
  chatId?: string
  why: LetterWhy
  ref?: string
}

/** One item of GET /meanwhile/news (#449 M3): a card that is away and took part in something, or heard a rumour. */
export interface MeanwhileNews {
  chatId: string
  characterId: string
  ref: string
  kind: 'event' | 'rumour'
  at: number
}

/** Tolerant read of GET /meanwhile/news: anything unusable is dropped. */
export function newsOf(body: unknown): MeanwhileNews[] {
  const list = (body as { news?: unknown } | null)?.news
  if (!Array.isArray(list)) return []
  const out: MeanwhileNews[] = []
  for (const n of list) {
    const r = n as Partial<MeanwhileNews> | null
    if (!r || typeof r.chatId !== 'string' || typeof r.characterId !== 'string' || typeof r.ref !== 'string' || !/^[mr]\d{1,6}$/.test(r.ref)) continue
    out.push({ chatId: r.chatId, characterId: r.characterId, ref: r.ref, kind: r.kind === 'rumour' ? 'rumour' : 'event', at: Number(r.at) || 0 })
  }
  return out
}

const DAY_MS = 24 * 60 * 60 * 1000
/** A card that was played last this long ago is no longer "mid-play" for the Soul nudge. */
const SOUL_QUIET_DAYS = 3

const isWriter = (c: Pick<Character, 'isGroup' | 'cardExtras'>) => !c.isGroup && cardTypeOf(c) !== 'assistant'

/** Tolerant read of GET /letters: anything unusable is dropped, newest first. */
export function lettersOf(body: unknown): Letter[] {
  const list = (body as { letters?: unknown } | null)?.letters
  if (!Array.isArray(list)) return []
  const out: Letter[] = []
  for (const l of list) {
    const r = l as Partial<Letter> | null
    if (!r || typeof r.id !== 'string' || typeof r.characterId !== 'string' || typeof r.text !== 'string' || !r.text.trim()) continue
    const why: LetterWhy = r.why === 'unplayed' || r.why === 'nosoul' || r.why === 'meanwhile' ? r.why : 'idle'
    out.push({ id: r.id, characterId: r.characterId, ...(typeof r.chatId === 'string' && r.chatId ? { chatId: r.chatId } : {}), why, ...(typeof r.ref === 'string' && r.ref ? { ref: r.ref } : {}), ...(typeof r.by === 'string' && r.by ? { by: r.by } : {}), text: r.text.trim(), at: Number(r.at) || 0, ...(typeof r.model === 'string' ? { model: r.model } : {}), ...(Number(r.readAt) > 0 ? { readAt: Number(r.readAt) } : {}) })
  }
  // unread first, then read; newest first within each
  return out.sort((a, b) => (a.readAt ? 1 : 0) - (b.readAt ? 1 : 0) || b.at - a.at)
}

export interface PassInput {
  characters: Pick<Character, 'id' | 'isGroup' | 'cardExtras' | 'createdAt' | 'lastChatAt'>[]
  chats: Pick<Chat, 'id' | 'characterId' | 'updatedAt'>[]
  now: number
  config: Pick<LettersConfig, 'idleDays'>
  /** cards that must not write (muted, or already writing: an unread letter) */
  skip: ReadonlySet<string>
  /** true when the app already knows the card has a Soul (a card the list holds only as a summary says false: the plugin checks) */
  hasSoul?: (characterId: string) => boolean
  /** what cards that are away could tell (Meanwhile, #449 M3); asked after the idle chats */
  news?: MeanwhileNews[]
}

/**
 * Who is due, most deserving first: chats left idle (the longest idle first), then cards never played (the oldest
 * first), then cards that have been played but have no Soul. At most one entry per card. The plugin checks the
 * limits and the facts the app cannot see (a Soul, the chat's messages) and may refuse an entry.
 */
export function candidatesFor(input: PassInput): LetterCandidate[] {
  const idleMs = input.config.idleDays * DAY_MS
  const byCard = new Map<string, Pick<Chat, 'id' | 'characterId' | 'updatedAt'>>()
  for (const c of input.chats) {
    const cur = byCard.get(c.characterId)
    if (!cur || c.updatedAt > cur.updatedAt) byCard.set(c.characterId, c)
  }
  const idle: { at: number; cand: LetterCandidate }[] = []
  const unplayed: { at: number; cand: LetterCandidate }[] = []
  const nosoul: { at: number; cand: LetterCandidate }[] = []
  for (const ch of input.characters) {
    if (!isWriter(ch) || input.skip.has(ch.id)) continue
    const last = byCard.get(ch.id)
    if (last) {
      const quiet = input.now - last.updatedAt
      if (quiet >= idleMs) idle.push({ at: last.updatedAt, cand: { characterId: ch.id, chatId: last.id, why: 'idle' } })
      else if (quiet >= SOUL_QUIET_DAYS * DAY_MS && !input.hasSoul?.(ch.id)) nosoul.push({ at: last.updatedAt, cand: { characterId: ch.id, why: 'nosoul' } })
    } else if (!(ch.lastChatAt > 0) && ch.createdAt > 0 && input.now - ch.createdAt >= idleMs) {
      unplayed.push({ at: ch.createdAt, cand: { characterId: ch.id, why: 'unplayed' } })
    }
  }
  const oldest = (a: { at: number }, b: { at: number }) => a.at - b.at
  // news (#449 M3): a card that writes about what happened off screen, newest first, one per card, after the idle chats
  const writers = new Set(input.characters.filter((c) => isWriter(c) && !input.skip.has(c.id)).map((c) => c.id))
  const asked = new Set(idle.map((x) => x.cand.characterId))
  const news = (input.news ?? []).filter((n) => writers.has(n.characterId) && !asked.has(n.characterId)).sort((a, b) => b.at - a.at)
  const newsCands: LetterCandidate[] = []
  for (const n of news) if (!newsCands.some((c) => c.characterId === n.characterId)) newsCands.push({ characterId: n.characterId, chatId: n.chatId, why: 'meanwhile', ref: n.ref })
  const taken = new Set([...asked, ...newsCands.map((c) => c.characterId)])
  return [...idle.sort(oldest).map((x) => x.cand), ...newsCands, ...[...unplayed.sort(oldest), ...nosoul.sort(oldest)].filter((x) => !taken.has(x.cand.characterId)).map((x) => x.cand)]
}

/** A refusal that ends the pass (every other card would be refused the same way). */
export const STOPS_PASS = new Set(['off', 'daily', 'no-model', 'error'])

/** A refusal about the card itself: it is not asked again for a day (the plugin said no for a fact that will not change soon). */
export const CARD_REFUSALS = new Set(['muted', 'cooldown', 'waiting', 'no-card', 'has-soul', 'no-chat', 'bad-reply'])

/** Refusals that mean the model could not write (not a fact about one card): they feed the failure streak. */
export const MODEL_FAILURES = new Set(['error', 'no-model', 'bad-reply'])

/** Passes in a row that failed before the inbox says so. One bad pass is noise (a free model has bad hours). */
export const FAIL_AFTER = 3

/** The failure streak, kept between passes (and between sessions: a pass runs every 2.5 h). */
export interface FailStreak {
  /** passes in a row that wanted a letter and got none because of the model */
  n: number
  /** when the streak reached FAIL_AFTER (0 before): the failure's identity, so a dismissed row stays dismissed */
  since: number
  /** the last reason code (error, no-model, bad-reply) and the model's own words, when it gave any */
  code: string
  message: string
}

export const NO_STREAK: FailStreak = { n: 0, since: 0, code: '', message: '' }

/**
 * What one pass does to the streak. `written`: a letter arrived (clears it). `failure`: the last model refusal of
 * the pass, null when the pass asked nobody or was only refused for reasons about cards (the streak stays as it was).
 */
export function nextStreak(prev: FailStreak, pass: { written: boolean; failure: { code: string; message: string } | null }, now: number): FailStreak {
  if (pass.written) return NO_STREAK
  if (!pass.failure) return prev
  const n = prev.n + 1
  return { n, since: n >= FAIL_AFTER ? (prev.since || now) : 0, code: pass.failure.code, message: pass.failure.message }
}

/** True when the streak is long enough to show in the inbox. */
export const isFailing = (s: FailStreak) => s.n >= FAIL_AFTER

/** The number of ms between two passes while the app is open, and the delay of the first after start. */
export const PASS_EVERY_MS = 2.5 * 60 * 60 * 1000
export const PASS_FIRST_MS = 20_000
/** Cards asked in one pass at most (each ask may cost a model call). */
export const PASS_MAX_ASKS = 6
