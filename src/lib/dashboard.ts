// The relationship dashboard as the UI reads it: GET /dashboard/state?chatId=&view=1
// (plugins/relations `stateView`). Pure module: no React, no store. The plugin has
// already settled the view for the active line, so nothing here filters notes by
// source or picks snapshots.

import { j } from '@/lib/engine'
import type { PairTie } from '@/lib/pair-ties.js'
import type { DispositionStat, PulseStat, SoulClass } from '@/lib/soul'

export type How = 'saw' | 'heard' | 'guess'
export type Weight = 'routine' | 'significant' | 'pivotal'

export type Stats = Record<DispositionStat, number>
export type Pulse = Record<PulseStat, number>

export interface Clock {
  day: number
  /** "HH:MM", or null when the story gave only a part of the day */
  time: string | null
  /** minutes this turn moved the clock */
  minutes: number
  band: string | null
  place: string | null
  weather: string | null
  /** the time was worked out from the part of the day, not stated by the story (#113) */
  approx?: boolean
  /** the user set the time or the day by hand (#490): the sensor's own guess does not move it */
  hand?: boolean
  /** the user locked the scene to this place (#706): the sensor does not move it */
  placeLock?: boolean
  /** "YYYY-MM-DD" from the chat's calendar; null when it is hidden or there is none yet (#113) */
  date?: string | null
  /** the date as words under a world's own calendar ("3 Frostmoon 1204 AR"); then `date` is null (#272) */
  dateText?: string | null
}

/** A world's own calendar: months with their lengths, optional weekday names and era (#272). */
export interface CustomCalendar { months: { name: string; days: number }[]; weekdays?: string[]; era?: string }
/** A date in it: year, month number from 1, day, and the index of its weekday (absent = the first). */
export interface CustomDate { y: number; m: number; d: number; wd?: number }
export const CUSTOM_CALENDAR_LIMITS = { months: 24, days: 100, name: 24, weekdays: 14, year: 1000000 }

export interface DashEvent {
  id: string
  family: string
  weight: Weight
  /** "user", a character name, or null */
  from: string | null
  to: string | null
  quote: string
  /** the code's arithmetic, one plain English line each ("trust +1 base", "x2 significant") */
  math: string[]
}

/** A thread; `by: 'user'` when the user added it (round 3 plugin). */
export interface Thread {
  id: string
  text: string
  since: number
  status: 'open' | 'resolved'
  by?: 'user'
  /** quests (#117): missing = side; a thread with a parent is a step of that open main quest */
  kind?: QuestKind
  parent?: string
  /** the turn it closed on (resolved threads stay as history, the newest 20) */
  resolvedAt?: number
}
export type QuestKind = 'main' | 'side' | 'everyday'
/** What waits for the user (#117, #86): a quest that did not fit its limit, or one the story left alone. */
export interface QuestProposal { id: string; type: 'open' | 'close'; why: 'limit' | 'stale'; text: string; kind: QuestKind; parent?: string; threadId?: string; by?: 'user'; turn: number }
export interface QuestLimits { main: number; side: number; steps: number; everyday?: number; everydayTurns: number; retireAfter: number }
export interface Edge {
  from: string
  to: string
  role: string
  warmth: string
  rung?: number
  feel?: number
  ties?: PairTie[]
  marks?: { turn: number; k: 'rung' | 'tie' | 'feel'; v: string; up?: true }[]
  ev?: { k: string; turn: number }
  by?: 'player'
  origin?: 'card'
  /** the pair still stands as the card states it: the sensor's words do not change it (#706) */
  stated?: boolean
  /** a story event changed the pair, and only the card's family tie still stands (#706) */
  turned?: boolean
}
export type NoteTag = 'pinned' | 'important' | 'everyday'
export const NOTE_TAGS: readonly NoteTag[] = ['pinned', 'important', 'everyday']
/** A notebook entry. `tag`, `by` and `edited` come from the user overlay (round 3 plugin); an older plugin sends none. */
export interface Note {
  id: string
  text: string
  how: How
  from: string | null
  believes?: boolean
  turn: number
  tag?: NoteTag | null
  by?: 'user'
  edited?: boolean
}
export const SAID_KINDS = ['vow', 'promise', 'threat', 'confession', 'secret', 'order', 'refusal', 'lie', 'other'] as const
export type SaidKind = (typeof SAID_KINDS)[number]
/** A strong statement a character made (#98). A lie is `hidden` until the user asks to see it. */
export interface SaidNote {
  id: string
  text: string
  kind: SaidKind
  hidden: boolean
  turn: number
  /** where it was written: the chat, later maybe a messenger plugin */
  source: string
  edited?: boolean
  /** a lie: the listeners who still take it as true (#184 P4); absent when nobody does or on an older plugin */
  believers?: string[]
  /** the user said it was a lie, or that it was not one (#184 P4); the plugin's own reading is overridden */
  userLie?: boolean
  notLie?: boolean
}
/** A line of a character's journal about a person: the sensor's reading, or one the user wrote. Absent on an older engine. */
export interface JournalLine { id: string; about: string; text: string; by: 'sensor' | 'user'; turn: number }
/** The journal's settings (the view's `journal`, the config's `journal`). */
export interface JournalSettings { on: boolean; inject: boolean; thoughtTurns: number; maxTokens: number }
/** What an older engine means: the journal on, in the prompt, a thought for 3 turns, 120 tokens a character. */
export const DEFAULT_JOURNAL: JournalSettings = { on: true, inject: true, thoughtTurns: 3, maxTokens: 120 }
/** A character's own plan (#573): what they want for themselves, apart from the player. */
export interface AgendaPlan {
  id: string
  text: string
  doneWhen: string
  horizon: 'today' | 'week' | 'arc'
  step: string
  /** the plan is about the player's character (at most one open plan per person is) */
  involvesUser: boolean
  origin: 'card' | 'story' | 'player'
  by?: 'player'
  born: number
  touched: number
  status: 'open' | 'done' | 'dropped'
  clock?: { size: number; filled: number }
  closedAt?: number
  /** the story day the plan was born on; absent on an older engine or before the clock knew the day */
  bornDay?: number
  /** the Plan checks it lived through with the same words */
  checked?: number
  /** the turn the Plan check found it stuck: the box asks the player to close, drop or keep it */
  stuck?: number
  /** the turn the player chose to keep it */
  keptAt?: number
}
/** One line of the log of what the Dashboard did with the plans (newest first in the view). */
export interface AgendaLogLine { turn: number; who: string; what: string; why: string; id?: string; text?: string }
/** The plans' settings (the view's `agendaCfg`, the config's `agenda`). `stuck`: a stuck plan waits for the player ("ask") or ends by itself ("drop"). */
export interface AgendaSettings { on: boolean; scope: 'focus' | 'present'; todayTurns: number; weekTurns: number; stuck: 'ask' | 'drop'; checkEvery?: number }
export const DEFAULT_AGENDA: AgendaSettings = { on: false, scope: 'focus', todayTurns: 8, weekTurns: 30, stuck: 'ask' }
/** The most open plans one person has (the plugin enforces it). */
export const AGENDA_OPEN_MAX = 3
const HORIZON_RANK = { today: 0, week: 1, arc: 2 } as const
/** Open plans, the nearest horizon first. */
export const agendaOpen = (plans: AgendaPlan[]): AgendaPlan[] =>
  plans.filter((p) => p.status === 'open').sort((a, b) => HORIZON_RANK[a.horizon] - HORIZON_RANK[b.horizon] || a.born - b.born)
/** One person's plans in a view; none for an older plugin. */
export const agendaOf = (view: { agenda?: Record<string, AgendaPlan[]> } | null | undefined, name: string): AgendaPlan[] => view?.agenda?.[name] ?? []
/** What a person settled on for a day or an hour (#675). `inDays`: from the story's day now. `roll` comes only once the time has come. */
export interface Agreement {
  id: string
  who: string
  /** 'user' or a name */
  with: string
  what: string
  place: string
  day: number
  time: string
  /** no exact hour was said */
  approx?: boolean
  inDays: number
  /** the date in the ordinary calendar; a world's own calendar gives it as words */
  date?: string | null
  dateText?: string | null
  /** done: the story settled it before the time; hand: the player called it off */
  status: 'open' | 'kept' | 'late' | 'off' | 'forgot' | 'done' | 'hand'
  roll?: number
  lateBy?: number
  /** the story jumped over the time */
  passed?: boolean
  born: number
  closedAt?: number
}
/** The journal settings of a view, the defaults for every field an older engine leaves out. */
export function journalOf(view: { journal?: Partial<JournalSettings> | null } | null | undefined): JournalSettings {
  const j = view?.journal
  return {
    on: j?.on ?? DEFAULT_JOURNAL.on,
    inject: j?.inject ?? DEFAULT_JOURNAL.inject,
    thoughtTurns: j?.thoughtTurns ?? DEFAULT_JOURNAL.thoughtTurns,
    maxTokens: j?.maxTokens ?? DEFAULT_JOURNAL.maxTokens,
  }
}

export interface NameInfo { knowsUserName: boolean; calls: string }
export type HistoryLine =
  | { turn: number; kind: 'tier'; stat: DispositionStat; from: number; to: number }
  | { turn: number; kind: 'constellation'; from: string; to: string }
  /** the form of address changed ("" = none before) */
  | { turn: number; kind: 'calls'; from: string; to: string }
  /** the soul's start values changed after the character entered: the stats shifted by to - from */
  | { turn: number; kind: 'seed'; from: Record<string, number>; to: Record<string, number> }

/** One worn or held item of a character, with the thing's id. */
export interface DashItem {
  id: string
  kind: 'wear' | 'hold'
  text: string
  /** a worn thing's wardrobe slot (src/lib/wardrobe.ts SLOTS, never 'held'); absent on items from before Block 2B */
  slot?: string
  /** a worn thing's state: wet, torn, open */
  state?: string[]
  /** the user locked this garment (#706): the sensor cannot change it, take it off or put another in its place */
  lock?: boolean
}

export interface DashChar {
  cls: SoulClass
  stats: Stats
  pulse: Pulse
  /** 0..100 for the hostile class, else null */
  hostility: number | null
  /** how well the character knows the user, 0..100 (grows with meetings and shared experience); absent on an older plugin */
  familiarity?: number
  constellation: string
  prevConstellation: string | null
  mood: string | null
  moodWas: string | null
  condition: string | null
  outfit: string | null
  holding: string | null
  /** the items behind `outfit` and `holding`, each with its id; absent on an older plugin, which also means they cannot be corrected by hand */
  items?: DashItem[]
  goal: string | null
  leads: string | null
  blindSpot: string | null
  /** true = not in the scene, or beyond the four with full state: an ensemble entry */
  compact: boolean
  pronouns: 'she' | 'he' | 'they' | null
  /** the character has a soul (saved or proposed) */
  rated: boolean
  pulseBase: Pulse
  /** the same character in the snapshot before, for change arrows */
  prev: { stats: Stats; pulse: Pulse; hostility: number | null; constellation: string | null; /** the snapshot before's outfit and holding, when the plugin sends them */ outfit?: string | null; holding?: string | null } | null
  notebook: Note[]
  /** notes the user removed (restorable); absent on an older plugin, which also means notes cannot be edited */
  retired?: Note[]
  /** what the character said and is held to (#98); absent on an older plugin */
  said?: SaidNote[]
  saidRemoved?: SaidNote[]
  name: NameInfo | null
  history: HistoryLine[]
  /** up to the last 10 snapshots that have this character, oldest first */
  series: { turn: number; stats: Stats }[]
  /** the thought the sensor wrote for the next reply (journal); absent on an older engine */
  thought?: string | null
  /** the turn the thought was written on */
  thoughtTurn?: number | null
  /** false once the thought is past its turns and no longer goes into the prompt */
  thoughtFresh?: boolean
  /** what the character thinks of the people around it; absent on an older engine */
  journal?: JournalLine[]
}

/** Two Dashboard characters that may be one person; `why` is the registry's reason. */
export interface DashSuggest { a: string; b: string; why: string }

export interface DashView {
  key: string
  turn: number
  /** ms timestamp the snapshot was made */
  at: number
  op: string | null
  partial: boolean
  sensorModel: string
  /** the newest message has no snapshot yet */
  stale: boolean
  clock: Clock | null
  /** the clock one reading before (hour and day only), for "12:51 → 12:56"; null when there is none (Molfar.Vertep#406) */
  prevClock?: { day: number; time: string; approx?: boolean } | null
  present: string[]
  /** every character: full ones in the scene first, then compact, then absent */
  order: string[]
  /** named people of the World who are not on the Dashboard, heaviest first: they may be paired in Relations (#574) */
  world?: string[]
  events: DashEvent[]
  threads: Thread[]
  edges: Edge[]
  chars: Record<string, DashChar>
  usage: { calls: number; inTokens: number; outTokens: number; lastMs: number; cachedTokens?: number }
  lastError: { at: number; message: string } | null
  /** facts the last report wrote that could not be kept: for the user's own character, or for someone not in the scene (#97); null when all were kept */
  keptOut?: { at: number; turn: number; user: number; absent: number; /** significant events that came with no quote and counted as routine (#86) */ noQuote?: number; /** what could not be kept, one row each, 8 at most (#184 P6) */ rows?: { why: string; who: string; text: string }[] } | null
  /** the earlier chat this one continues and whether its Dashboard state was carried in (#100); absent when it continues nothing */
  inherit?: DashInherit | null
  /** what the next reply's prompt insert would weigh; null when there is none */
  insert: { tokens: number; budget: number; trimmed: string[]; saidTokens?: number } | null
  insertEnabled: boolean
  mode: 'sensor' | 'fast' | 'manual' | string
  /** the open-thread limit (config `maxThreads`), when the plugin says */
  maxThreads?: number
  /** proposals waiting for the user and the quest limits (#117); absent on an older plugin */
  proposals?: QuestProposal[]
  proposalsDropped?: number
  limits?: QuestLimits
  /** the newest snapshot was read from the story reply itself (fast mode), not by a sensor call; absent on an older plugin */
  fast?: boolean
  /** the pending "Story, move" nudge (threadId null = all open threads); absent on an older plugin */
  nudge?: Nudge | null
  /** where the story changed place along the active line: the message key ("<id>#<swipe>") and the new place, with the clock as it was then; absent on an older plugin */
  scenes?: { key: string; place: string; day: number | null; time: string | null; band: string | null; approx?: boolean; date?: string | null; dateText?: string | null }[]
  /** where the date comes from (the story's text, today's date, the user) and whether it is hidden; absent on an older plugin, null before the first reading (#113) */
  calendar?: { source: 'text' | 'today' | 'user'; off: boolean; custom?: CustomCalendar | null; today?: CustomDate | null } | null
  /** the journal's settings; absent on an older engine (see journalOf) */
  journal?: JournalSettings
  /** each person's own plans (#573), the log of what was done with them and the setting; absent on an older plugin */
  agenda?: Record<string, AgendaPlan[]>
  agendaLog?: AgendaLogLine[]
  agendaCfg?: AgendaSettings
  /** agreements with a date (#675), open ones first; absent on an older plugin */
  agreements?: { on: boolean; list: Agreement[] }
  /** pairs of characters that may be one person (display names), and why; absent on an older plugin */
  suggest?: DashSuggest[]
}

/** "Mon, 26 Oct 2026" in the app's language; the date is a calendar date, so no time zone moves it. */
export function formatStoryDate(ymd: string, lang: string, long = false): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  if (!m) return ymd
  const d = new Date(0)
  d.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  try {
    return d.toLocaleDateString(lang, { weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short', year: 'numeric', timeZone: 'UTC' })
  } catch {
    return ymd
  }
}

export interface Nudge { threadId: string | null; /** a twist: an event in none of the quests (#117) */ twist?: boolean; at: number }

/** The plugin has the user overlay (notes and threads can be edited). */
export function canEditNotes(view: DashView | null): boolean {
  return !!view && Object.values(view.chars).some((c) => Array.isArray(c.retired))
}

/** The insert's order: pinned, important, unmarked, everyday. */
const TAG_RANK: Record<string, number> = { pinned: 0, important: 1, everyday: 3 }
export function sortedNotes(list: Note[]): Note[] {
  const rank = (n: Note) => (n.tag ? TAG_RANK[n.tag] ?? 2 : 2)
  return [...list].sort((a, b) => rank(a) - rank(b) || (b.turn ?? 0) - (a.turn ?? 0))
}

export interface DashInherit {
  from: string
  title: string
  /** the earlier chat's state is in this chat's Dashboard */
  on: boolean
  /** the user chose to start clean */
  off: boolean
  notes: number
  threads: number
  /** true until the chat has a Dashboard snapshot of its own */
  canSwitch: boolean
  /** linked after the chat read turns of its own: its Dashboard can be rebuilt on top of the earlier chat */
  canRebase?: boolean
}

/** A reply that let a character act on a secret it does not know, waiting for the user's answer (#184 P3). */
export interface LeakHit {
  /** the reply's message key, "<id>#<swipe>" */
  key: string
  msgId: string
  swipe: number
  who: string
  /** the Litopys fact it concerns */
  factId: string
  text: string
  quote: string
  /** #415: the character was in touch from elsewhere and reacted to what the player's character did not send (`factId` starts with `remote:`) */
  remote?: 'text' | 'letter' | 'call' | 'video'
}

export interface DashResponse {
  exists: boolean
  chat: boolean
  messages: number
  view: DashView | null
  inherit?: DashInherit | null
  lastError: { at: number; message: string } | null
  /** open leak hits on the active line; absent on an older plugin */
  leaks?: LeakHit[]
  /** the pending "Story, move" nudge, also before the chat has any state (the view's copy needs one) */
  nudge?: Nudge | null
}

export const DISPOSITION: readonly DispositionStat[] = ['trust', 'comfort', 'attraction', 'respect', 'affection']
export const PULSE: readonly PulseStat[] = ['excitement', 'arousal']
export const BANDS = ['dawn', 'morning', 'late morning', 'day', 'evening', 'night'] as const

/** Same thresholds as the plugin's tierIndex: < -50, -50..-1, 0..50, > 50. */
export function tierIndex(v: number): 0 | 1 | 2 | 3 {
  if (v < -50) return 0
  if (v < 0) return 1
  if (v <= 50) return 2
  return 3
}

export type FamiliarityBand = 'barely' | 'little' | 'fair' | 'well' | 'through'
/** The word for how well a character knows the user (`dash.knows.<band>`). */
export function familiarityBand(v: number): FamiliarityBand {
  if (v < 10) return 'barely'
  if (v < 25) return 'little'
  if (v < 60) return 'fair'
  if (v < 85) return 'well'
  return 'through'
}

/** Stats each constellation rule reads, in ray order; the widget joins these stars. */
export const CONSTELLATION_STATS: Record<string, readonly DispositionStat[]> = {
  contempt: ['respect'],
  hatred: ['trust', 'affection'],
  grudging_respect: ['respect'],
  fear: ['comfort', 'respect'],
  betrayed: ['trust', 'affection'],
  love_hate: ['attraction', 'affection'],
  not_that_way: ['attraction', 'affection'],
  passion: ['trust', 'comfort', 'attraction', 'affection'],
  romance: ['trust', 'attraction', 'affection'],
  dangerous_pull: ['trust', 'attraction'],
  honor_without_trust: ['trust', 'respect'],
  infatuation: ['trust', 'attraction'],
  resentment: ['affection'],
  uneasy_respect: ['comfort', 'respect'],
  devoted: ['trust', 'comfort', 'affection'],
  admiration: ['trust', 'respect', 'affection'],
  loyal: ['trust', 'attraction', 'respect'],
  family: ['comfort', 'attraction', 'affection'],
  friendship: ['trust', 'comfort', 'affection'],
  outsider: ['trust', 'comfort'],
  wary: ['trust', 'comfort'],
  distant: ['trust', 'affection'],
  cautious_warmth: ['trust', 'affection'],
  ease: ['trust', 'comfort'],
  friendly: ['trust', 'comfort', 'affection'],
  strangers: ['trust', 'comfort', 'attraction', 'respect', 'affection'],
  unsettled: [],
}
export const CONSTELLATIONS = Object.keys(CONSTELLATION_STATS)

export const CONSTELLATION_GOLD = '#f2c27a'
export const ZERO_RING = '#538796'
export const COLD_STAR = '#6aa3b5'

/** -1, 0 or 1: how a value moved since the snapshot before (no snapshot = 0). */
export function trend(now: number, before: number | null | undefined): -1 | 0 | 1 {
  if (before === null || before === undefined || before === now) return 0
  return now > before ? 1 : -1
}

/** "+12", "-4", "0". */
export function signed(v: number): string {
  return v > 0 ? `+${v}` : String(v)
}

/** Seconds since the snapshot, never negative. */
export function ageSeconds(at: number, now = Date.now()): number {
  return Math.max(0, Math.round((now - at) / 1000))
}

/** Notebook counts for the strip chips. */
export function noteCounts(c: DashChar): { about: number; heard: number } {
  return { about: c.notebook.length, heard: c.notebook.filter((n) => n.how === 'heard').length }
}

/** Open threads first (newest first), then resolved ones. */
export function sortedThreads(list: Thread[]): Thread[] {
  const open = list.filter((t) => t.status === 'open').sort((a, b) => b.since - a.since)
  return [...open, ...list.filter((t) => t.status !== 'open')]
}

export const QUEST_KINDS: readonly QuestKind[] = ['main', 'side', 'everyday']
/** The kind of a thread: one with none (everything before quests) is a side quest. */
export const questKindOf = (t: Thread): QuestKind => (t.kind && QUEST_KINDS.includes(t.kind) ? t.kind : 'side')
/** The limits when the plugin sends none (an older one): the defaults, with its one open-thread limit as the side limit. */
export const questLimitsOf = (limits: QuestLimits | undefined, maxThreads?: number): QuestLimits =>
  limits ?? { main: 1, side: maxThreads ?? 3, steps: 6, everyday: 10, everydayTurns: 8, retireAfter: 3 }

export interface QuestGroups {
  /** each open main quest with its open steps and how many of its steps are done */
  main: { quest: Thread; steps: Thread[]; done: number }[]
  side: Thread[]
  everyday: Thread[]
  resolved: Thread[]
}
/** Open quests by kind, steps under their main quest; resolved ones apart (a resolved step is history, but counts as done). */
export function questGroups(threads: Thread[]): QuestGroups {
  const sorted = sortedThreads(threads)
  const open = sorted.filter((t) => t.status === 'open')
  const mains = open.filter((t) => !t.parent && questKindOf(t) === 'main')
  return {
    main: mains.map((quest) => ({
      quest,
      steps: open.filter((t) => t.parent === quest.id).reverse(),
      done: sorted.filter((t) => t.status !== 'open' && t.parent === quest.id).length,
    })),
    side: open.filter((t) => !t.parent && questKindOf(t) === 'side'),
    everyday: open.filter((t) => !t.parent && questKindOf(t) === 'everyday'),
    resolved: sorted.filter((t) => t.status !== 'open'),
  }
}

/** Is this kind full (a step: this main quest's steps)? Everyday quests have no limit. */
export function questFull(limits: QuestLimits, threads: Thread[], kind: QuestKind, parent?: string): boolean {
  const open = threads.filter((t) => t.status === 'open')
  if (parent) return open.filter((t) => t.parent === parent).length >= limits.steps
  const n = open.filter((t) => !t.parent && questKindOf(t) === kind).length
  return kind === 'main' ? n >= limits.main : kind === 'side' ? n >= limits.side : false
}

/** The open quests a new one of this kind could replace (same kind, or the same main quest's steps). */
export function questReplaceable(threads: Thread[], kind: QuestKind, parent?: string): Thread[] {
  return threads.filter((t) => t.status === 'open' && (parent ? t.parent === parent : !t.parent && questKindOf(t) === kind))
}

/** The dashed zero ring and the outer edge of the constellation, in viewBox units (the box is 100 wide). */
export const ZERO_RADIUS = 21.5
export const EDGE_RADIUS = 43

/**
 * Distance of a star from the centre: -100 at the centre, 0 on the dashed ring, +100 at the edge,
 * monotonic. A square root spreads the small values, which otherwise sit on the zero ring.
 */
export function starRadius(v: number): number {
  const c = Math.max(-100, Math.min(100, v))
  const k = Math.sqrt(Math.abs(c) / 100)
  return c >= 0 ? ZERO_RADIUS + k * (EDGE_RADIUS - ZERO_RADIUS) : ZERO_RADIUS - k * ZERO_RADIUS
}

/** Arm the one-time "Story, move" nudge for the next reply (POST /dashboard/nudge). Throws with the server's message (409 when the thread is no longer open). */
export async function armNudge(chatId: string, threadId: string | null, twist = false): Promise<Nudge | null> {
  const r = await j<{ ok?: boolean; nudge?: Nudge | null }>('/dashboard/nudge', { method: 'POST', body: JSON.stringify({ chatId, threadId, ...(twist ? { twist: true } : {}) }) })
  return r?.nudge ?? null
}

/** Cancel the pending nudge (DELETE /dashboard/nudge); the new nudge is always null. */
export async function clearNudge(chatId: string): Promise<null> {
  await j<{ ok?: boolean }>(`/dashboard/nudge?chatId=${encodeURIComponent(chatId)}`, { method: 'DELETE' })
  return null
}

/** The two ops that join or separate characters (POST /dashboard/notes). */
export type MergeOp = { op: 'merge-character'; from: string; into: string } | { op: 'apart-characters'; a: string; b: string }

/** The other side of every suggested pair that has `name` in it, the first suggestion first; pairs naming someone who is gone are skipped. */
export function suggestionsFor(view: DashView | null, name: string): { other: string; why: string }[] {
  if (!view?.suggest) return []
  const out: { other: string; why: string }[] = []
  for (const s of view.suggest) {
    const other = s.a === name ? s.b : s.b === name ? s.a : ''
    if (other && other !== name && view.chars[other]) out.push({ other, why: s.why })
  }
  return out
}
