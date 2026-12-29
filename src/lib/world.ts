// The World DM (plugins/world, #52) as the app sees it: the run after a reply and the
// live state the DM sheet reads. An app without the plugin answers 404 and stays silent.

import { create } from 'zustand'
import { ApiError, j, type EngineLorebook } from './engine'
import type { EntryLogic, LoreKeyBlock, LoreSceneFilter } from './types'

/** A chat's own world book (`ownerChatId`) stays out of the app: the engine scans it for that chat only. */
export function libraryBooks<T extends Record<string, unknown>>(items: T[]): T[] {
  return items.filter((b) => !(typeof b.ownerChatId === 'string' && b.ownerChatId))
}

/** Where a character's outfit and what is in the hands come from: the Dashboard sensor (default, cheapest) or the World DM's own lists. */
export type WorldCarrySource = 'sensor' | 'dm'

export type WorldLevel = 'off' | 'chronicler' | 'living' | 'director' | 'antagonist' | 'anime' | 'fanservice' | 'chaos'

/** Where a model in force comes from: the World's own setting, the Dashboard sensor's, Litopys's, the chat's, the app's default. */
export type WorldModelFrom = 'world' | 'helper' | 'sensor' | 'litopys' | 'chat' | 'default'
export interface WorldModelPick { model: string; from: WorldModelFrom }

export interface WorldUsage { input: number; output: number; cost: number }
/** The reply limit a call went out with; fromModel = it came from the model's parameter block in API connections. */
export interface WorldLimit { max: number; block: string | null; fromModel: boolean }

export type WorldErrorCode = 'thinking' | 'thinking-block' | 'reasoning-off' | 'rate' | 'context' | 'auth' | 'model' | 'not-json' | 'empty' | 'other'
export interface WorldError { at: number; code: WorldErrorCode; message: string; details?: string; limit?: WorldLimit }

/** One run of the history (GET /world/runs, newest first). summary can spoil: ask before showing it. */
export interface WorldRun {
  at: number
  reason: string
  changes: number
  fronts: number
  summary: string
  model: string
  ms: number
  usage: WorldUsage | null
  limit: WorldLimit | null
  /** unread messages left after this run (catch-up) */
  behind: number
  retried: boolean
  /** the reply this run read was deleted or swiped, so the world went back (#75) */
  undone?: boolean
  error?: WorldErrorCode
}

/** GET /world/state: what the sheet shows. The records themselves are not sent: the world is the DM's. */
export interface WorldView {
  /** profile: the player's own profile on this level ("" = the level's built-in one) */
  settings: { level: WorldLevel; carrySource: WorldCarrySource; everyN: number; recordsEveryN: number; stagnation: number; onTransition: boolean; onPlace: boolean; insert: boolean; textMax: number; changesMax: number; profile: string; dice: WorldDiceMode | ''; diceStat: WorldDiceStat | ''; diceChance: number; diceTilt: WorldDiceTilt | ''; diceLife: number; dicePace: number; /** when code rolls by itself, the price by the scene, the guard against a run of failures ('' = the profile decides); the world's mark ('' = as the dice's) */ diceWhen?: WorldDiceWhen | ''; diceFit?: boolean | 'on' | 'off' | ''; diceGuard?: boolean | 'on' | 'off' | ''; lifeShow?: boolean | 'on' | 'off' | ''; /** the pause after a big event, in replies (-1 = the profile decides) */ breather?: number; diceShow: boolean; /** how often a person who has been away comes back (#424) */ cast: WorldCastFreq; /** a mark under each reply that had a person come back, with who, why and the dice */ castShow: boolean; /** the code tidy-up of things that played out (#424, step 3) */ tidy: boolean; /** new people drawn from the cast deck (#424, step 4) */ castDeck: boolean; /** a person who is due waits up to a few replies for a new place or a time jump before coming back (#496; on unless switched off, an older plugin leaves it out) */ castBoundary?: boolean; /** how many people a Start or a refill writes per faction (1 to 4) */ castPer: number; /** how long a card of the deck is */ castLen: WorldCastLen; /** what the DM may write as a thing (#425): all, only a clue, hidden or promised one, none */ things: WorldThings; /** the DM may raise proposals from what the player removes and rewrites */ learn: boolean; /** rules about the story also reach the reply model (#428) */ learnWriter?: boolean; /** secret threads (#545): how many (0 = off), replies between hints (0 = events only), a mark under a hinted reply */ secrets?: number; hintEvery?: number; secretShow?: boolean; /** set an event up one reply ahead (#606): the chat's own word ('' = the profile's), and the mark under such replies; an older plugin leaves both out */ leadUp?: boolean | 'on' | 'off' | ''; leadShow?: boolean; fit?: boolean }
  /** the dice in force: this chat's own setting over the profile's option; null when the DM is off */
  dice: { mode: WorldDiceMode; stat: WorldDiceStat; chance: number; tilt: WorldDiceTilt; life: number; pace: number; /** an older plugin leaves these out */ when?: WorldDiceWhen; fit?: boolean; guard?: boolean } | null
  /** the pause after a big event in force (replies; the chat's own over the profile's), and how many replies it still holds; absent below the event levels */
  breather?: number
  pause?: number
  /** is an event set up first (#606); absent where it cannot be (no hard events, or Total chaos) */
  leadUp?: boolean
  /** the pending hard event: the next reply sets it up, or brings it */
  eventStage?: 'seed' | 'land'
  /** the pending event let a reply go by because the player directed it ([[stage direction]]) */
  eventWaited?: boolean
  ready: WorldLevel[]
  /** secret threads (#545): counts and the hint timer only; an older plugin leaves it out */
  secrets?: { count: number; nextIn: number | null; held: string | null }
  /** the profile in force: a level's id or an own profile's id; null when off */
  profile: string | null
  records: number
  retired: number
  /** active records per kind, for the tiles; old notes still in the book; what is not active (retired or tidied up) */
  kinds: { person: number; place: number; group: number; thing: number }
  notes: number
  archive: number
  dueIn: number
  lastRunAt: number | null
  lastSummary: string
  lastError: WorldError | null
  model: string
  /** the scene direction the DM goes by (the Dashboard's, else its own), null when unknown */
  direction: string | null
  /** the Dashboard has read this chat: stagnation and time skips can trigger */
  sensor: boolean
  fronts: number
  eventWaiting: boolean
  /** the play model in force for this chat */
  play: WorldModelPick | null
  lastRun: WorldRun | null
  /** the chat's total so far */
  usage: WorldUsage & { runs: number }
  /** the DM's memory for the chat panel's line and the dots: rules in force here, proposals waiting (#425) */
  learn: { on: boolean; rules: number; waiting: number; /** rules in words waiting for the model call that writes them */ phrasing: number }
  /** unread text one run cannot read: "Read the whole chat" takes `runs` runs */
  behind: { messages: number; runs: number }
  /** a Start in progress or waiting to be accepted */
  draft: WorldDraft | null
  /** events that fit the scene: null with the DM off; an older plugin leaves it out */
  fit?: WorldFit | null
  /** cards left in the events deck (their text stays the DM's) */
  deck: number
  /** cards left in the cast deck of new people (who they are stays the DM's) */
  cast: number
  /** the deck is below its floor and due for a refill: the app calls refillWorldCast once after a run */
  castRefill?: boolean
  origin: WorldOrigin | null
  /** the world's backgrounds: a folder of the Backgrounds library */
  backgroundFolderId: string | null
}

/** How long a card of the cast deck is: 5 to 6, 6 to 8 or 8 to 10 sentences. */
export type WorldCastLen = 'short' | 'normal' | 'long'
export type WorldThings = 'all' | 'reasons' | 'off'
export const WORLD_CAST_LENS: WorldCastLen[] = ['short', 'normal', 'long']

interface WorldReply extends Partial<WorldView> { ok?: boolean; error?: string; code?: WorldErrorCode; skipped?: string; changes?: number }

interface WorldLiveState {
  running: Record<string, true>
  /** the newest view per chat, from a run or a read */
  views: Record<string, WorldView>
}

export const useWorldLive = create<WorldLiveState>(() => ({ running: {}, views: {} }))

function setRunning(chatId: string, on: boolean) {
  useWorldLive.setState((s) => {
    const running = { ...s.running }
    if (on) running[chatId] = true
    else delete running[chatId]
    return { running }
  })
}

function keepView(chatId: string, v: Partial<WorldView> | null | undefined) {
  if (!v || !v.settings) return
  useWorldLive.setState((s) => ({ views: { ...s.views, [chatId]: v as WorldView } }))
}

/** Read the chat's DM state; null when the app has no World DM. */
export async function loadWorld(chatId: string): Promise<WorldView | null> {
  try {
    const v = await j<WorldView>(`/world/state?${refQuery(chatId)}`)
    keepView(chatId, v)
    return v
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

/** patch.profile picks a profile (a level id or an own one); the plugin sets the level from it. */
export async function saveWorldSettings(chatId: string, patch: Partial<WorldView['settings']>): Promise<WorldView> {
  const v = await j<WorldView>('/world/settings', { method: 'PUT', body: JSON.stringify({ ...refOf(chatId), ...patch }) })
  keepView(chatId, v)
  return v
}

/** One secret thread (#545), as GET /world/secrets shows it behind the spoiler. */
export interface WorldSecret { id: string; idea: string; surfaced: string[]; hint: string; hintUsed: boolean; status: 'active' | 'done'; by: 'dm' | 'player' }
export interface WorldSecretLine { at: number; what: 'added' | 'hint' | 'held' | 'event' | 'event-dropped' | 'done' | 'dropped' | 'edited'; id: string; why?: string; text?: string }
export interface WorldSecrets { secrets: WorldSecret[]; next: string | null; log: WorldSecretLine[] }

export async function loadWorldSecrets(chatId: string): Promise<WorldSecrets> {
  return j<WorldSecrets>(`/world/secrets?chatId=${encodeURIComponent(chatId)}`)
}

export async function postWorldSecret(chatId: string, op: 'edit' | 'drop' | 'next', id: string, extra?: { idea: string; hint: string }): Promise<WorldSecrets> {
  return j<WorldSecrets>('/world/secrets', { method: 'POST', body: JSON.stringify({ chatId, op, id, ...extra }) })
}

// ---------- events that fit the scene: the kind of the scene, the type of the story, the sizes ----------
/** The kinds of a scene (plugins/relations KIND_DIRECTION, plugins/world SCENE_KINDS), in the groups the picker shows. */
export const WORLD_KIND_GROUPS = [
  ['everyday', ['home', 'meal', 'work', 'rest', 'care']],
  ['closeness', ['first_meeting', 'date', 'walk', 'slow_burn', 'heart_to_heart', 'explicit']],
  ['people', ['company', 'celebration', 'quarrel', 'making_up']],
  ['road', ['journey', 'adventure', 'hostile_place']],
  ['matters', ['secret', 'negotiation', 'investigation']],
  ['sharp', ['threat', 'chase', 'combat', 'disaster']],
  ['between', ['aftermath', 'transition']],
] as const
export type WorldSceneKind = (typeof WORLD_KIND_GROUPS)[number][1][number]
export const WORLD_STORY_TYPES = ['everyday', 'romance', 'comedy', 'drama', 'adventure', 'mystery', 'thriller', 'action', 'horror', 'mystic', 'wonder', 'dark', 'campus', 'work', 'any'] as const
/** 'own' = a genre the user wrote (`WorldGenre`); it is not in the list above */
export type WorldStoryType = (typeof WORLD_STORY_TYPES)[number] | 'own'
/** A genre of the user's own, in one list for all chats: its name and what it is, in their words. */
export interface WorldGenre { id: string; name: string; text: string }
export const WORLD_GENRE_NAME = 60
export const WORLD_GENRE_TEXT = 1200
/** how many types a story may border on */
export const WORLD_NEAR_MAX = 4
/** What each type borders on until the player says otherwise: the plugin's `STORY_TYPES[type].near`, here so a pick shows it at once. */
export const WORLD_NEAR: Record<WorldStoryType, readonly WorldStoryType[]> = {
  everyday: ['romance', 'comedy', 'drama'],
  romance: ['everyday', 'comedy', 'drama', 'mystery'],
  comedy: ['everyday', 'romance', 'drama'],
  drama: ['everyday', 'romance', 'mystery'],
  adventure: ['everyday', 'drama', 'comedy', 'mystery'],
  mystery: ['drama', 'everyday', 'thriller'],
  thriller: ['mystery', 'drama', 'action'],
  action: ['adventure', 'thriller', 'drama'],
  horror: ['mystery', 'thriller', 'drama'],
  mystic: ['mystery', 'drama', 'everyday'],
  wonder: ['adventure', 'everyday', 'romance'],
  dark: ['drama', 'action', 'adventure'],
  campus: ['everyday', 'romance', 'comedy', 'drama'],
  work: ['everyday', 'comedy', 'drama', 'romance'],
  own: [],
  any: [],
}
export type WorldSize = 'small' | 'medium' | 'big'
export interface WorldStory { type: WorldStoryType; /** the genre itself when the type is 'own' */ own?: WorldGenre; near: WorldStoryType[]; by: 'tags' | 'dm' | 'player' }
export interface WorldFit {
  on: boolean
  /** the kind in force and whose word it is */
  kind: WorldSceneKind | null
  by: 'player' | 'sensor' | 'dm' | ''
  sensorKind: WorldSceneKind | null
  /** without the Dashboard: the kind nearest to the direction the DM named on its last run */
  dmKind?: WorldSceneKind | null
  /** the largest event the scene can carry ("" = none), and what sets the limit ("" = nothing) */
  max: WorldSize | ''
  why: 'scene' | 'pause' | 'early' | 'ladder' | 'level' | ''
  story: WorldStory | null
  /** the type without the player's word */
  autoStory: WorldStory | null
  /** a big event waits for a scene that can carry it */
  later: boolean
  /** what the DM took from the card and the opening; null = not read yet */
  read?: { about: string; style: string; at: number; by?: 'dm' | 'player'; /** the type the card reads as, "" when the DM did not name one */ type?: WorldStoryType | '' } | null
  /** this level reads the card */
  canRead?: boolean
  /** the card is still to be read (see `readStory`) */
  readDue?: boolean
  /** the user's own genres */
  genres?: WorldGenre[]
}
/** One line of the log: what was drawn on a run, what went to the story, what was made smaller or held, and why. */
export interface WorldFitLine {
  at: number
  n: number
  src: 'run' | 'event' | 'life' | 'cast' | 'later' | 'read'
  what: 'sent' | 'none' | 'parked' | 'skipped' | 'kept' | 'seed' | 'land' | 'smaller' | 'dropped' | 'old' | 'due' | 'read' | 'failed'
  kind?: WorldSceneKind
  size?: WorldSize
  was?: WorldSize
  max?: WorldSize
  why?: string
  draw?: WorldSize | 'none' | 'keep'
  gives?: string
  lean?: WorldStoryType
  reason?: string
  who?: string
}

export async function loadWorldFit(chatId: string): Promise<WorldFit & { log: WorldFitLine[] }> {
  return j<WorldFit & { log: WorldFitLine[] }>(`/world/fit?${refQuery(chatId)}`)
}

/** The player's word on this scene's kind ("" = the Dashboard's again) or on the story's type (null = the card's or the DM's again). */
export async function saveWorldFit(chatId: string, patch: { kind?: WorldSceneKind | ''; story?: { type: WorldStoryType; own?: WorldGenre; near?: WorldStoryType[] } | null; read?: { about: string; style: string } }): Promise<WorldFit & { log: WorldFitLine[] }> {
  return j<WorldFit & { log: WorldFitLine[] }>('/world/fit', { method: 'PUT', body: JSON.stringify({ ...refOf(chatId), ...patch }) })
}

/** Adds a genre of the user's own, or changes one (with an id). */
export async function saveWorldGenre(g: { id?: string; name: string; text: string }): Promise<{ genres: WorldGenre[]; genre: WorldGenre }> {
  return j<{ genres: WorldGenre[]; genre: WorldGenre }>('/world/genres', { method: 'POST', body: JSON.stringify(g) })
}
/** Takes a genre off the list; a chat that plays it keeps its copy. */
export async function deleteWorldGenre(id: string): Promise<{ genres: WorldGenre[] }> {
  return j<{ genres: WorldGenre[] }>(`/world/genres?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
}

/** How often a person who has been away is brought back: off, rare (about 60 replies of silence), normal (about 30), often (about 15). */
export type WorldCastFreq = 'off' | 'rare' | 'normal' | 'often'
export const WORLD_CAST_FREQS: WorldCastFreq[] = ['off', 'rare', 'normal', 'often']
/** Who a person or a faction is to the player's character; the weight (0 acquaintance, 1 friend or rival, 2 family or central) is how much they weigh in the story. */
export type WorldRelation = 'ally' | 'family' | 'rival' | 'enemy' | 'neutral'
export const WORLD_RELATIONS: WorldRelation[] = ['ally', 'family', 'rival', 'enemy', 'neutral']

/** 'fact' is read only: the DM and the form no longer write notes (they belong in a place's or a faction's text, or in the Litopys) */
export type WorldKind = 'person' | 'place' | 'group' | 'thing' | 'fact'
/** why a thing is in the book; a clue, a hidden thing and a promise are never tidied away */
export type WorldWhy = 'clue' | 'hidden' | 'promise' | 'gift' | 'weapon' | 'contested'
export const WORLD_WHYS: WorldWhy[] = ['clue', 'hidden', 'promise', 'gift', 'weapon', 'contested']
/** by: 'player' = written or changed by hand in the Records tab */
export interface WorldRecord {
  id: string; kind: WorldKind; name: string; aliases: string[]; text: string; status: 'active' | 'past' | 'dormant'; at: number; by?: 'player'; pinned?: boolean
  /** a person or a faction: what they are to the player's character, and how much they weigh (null clears it when saving, so the relation decides again) */
  relation?: WorldRelation | ''
  weight?: 0 | 1 | 2 | null
  /** a person: the lorebook entry this is (a link, not a copy) */
  link?: { book: string; uid: number; title: string }
  /** a person: "bring back automatically" is switched off */
  noReturn?: boolean
  /** a person: the lorebook entry that is them, found by name (a link, not a copy); the bench's `link` is the other way to get one */
  swapWith?: { book: string; uid: number; title: string }
  /** a person: 'on' = this record speaks for that entry and the entry is skipped in this chat; 'off' = the player gave the entry back; absent = not yet */
  swap?: 'on' | 'off'
  /** a retired record: what leaving took with it (#428): event cards dropped, cast deck cards dropped, groups left */
  gone?: { events: number; cards: string[]; groups: string[] }
  /** a person: why they may come back now, as the DM wrote it (what they were doing, what they want); the next return uses it once */
  hook?: { text: string; at: number }
  /** a group or a place: the people who belong (names, up to 30, each up to 80 characters); [] clears it when saving. A fact told to the group is known to each of them */
  members?: string[]
  /** a place: 'spot' = a room or corner of the place named by `inside`; absent = a whole place */
  size?: 'spot' | ''
  inside?: string
  /** a thing: why it is in the book ('' clears it when saving) */
  why?: WorldWhy | ''
  /** a thing: held by a person or lying in a place, never both (names) */
  holder?: string
  place?: string
  /** a place: how many times the story came to it */
  visits?: number
  /** a place: the id of a picture in the Backgrounds library, shown when the story is here ('' clears it when saving) */
  background?: string
  /** what the player asks of the lorebook scan for this record (#569); `{}` clears it when saving */
  lore?: RecordLore
}

/** A record's conditions and timing, in the lorebook entry's own field names (#569). */
export interface RecordLore {
  secondaryKeys?: string[]
  selectiveLogic?: EntryLogic
  moreKeys?: LoreKeyBlock[]
  sceneFilter?: LoreSceneFilter
  latch?: boolean
  sticky?: number
  order?: number
  ignoreBudget?: boolean
  folder?: string
}

/** The lorebook the records make, as the scan reads it (nothing saved), for the Try it box. */
export async function loadWorldBook(key: string): Promise<EngineLorebook> {
  return (await j<{ book: EngineLorebook }>(`/world/book?${refQuery(key)}`)).book
}

/** What a character wears and carries now (kept by the DM). */
export interface WorldCarry { wearing: string[]; carried: { what: string; where?: string }[]; nearby: string[]; /** the sensor's `holding` text (a carry that comes from the sensor) */ hands?: string; at: number }

/** GET /world/here: the Dashboard's "Here" and "Outfit and things". Records are the same shape as peek's, text and ids included. */
export interface WorldHere {
  /** false while the chat's DM is off */
  on: boolean
  /** the place as the Dashboard sensor wrote it (free text) */
  scenePlace: string
  place: WorldRecord | null
  parent: WorldRecord | null
  spots: WorldRecord[]
  /** things lying in this place, its parent or its spots */
  things: WorldRecord[]
  /** things held by a person in the scene (`who` = the holder) */
  held: (WorldRecord & { who: string })[]
  /** things elsewhere: in other places or held by people who are not in the scene */
  asleep: WorldRecord[]
  /** by character name, from the chat's carry source */
  carry: Record<string, WorldCarry>
  carrySource: WorldCarrySource
  /** what the Dashboard sensor says each character wears and holds, whatever the source (to compare with the DM's lists) */
  sensor: Record<string, WorldCarry>
  present: string[]
  /** what the last DM run changed: record ids and the characters whose carry moved */
  changed: { at: number; ids: string[]; carry: string[] }
  /** the picture bound to the scene's place (a spot without one takes its place's), or null */
  background: string | null
}

export async function loadWorldHere(chatId: string): Promise<WorldHere | null> {
  try {
    return await j<WorldHere>(`/world/here?chatId=${encodeURIComponent(chatId)}`)
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

export type WorldRecordOp = 'add' | 'update' | 'retire' | 'restore' | 'delete'

/** Edit the world book by hand; returns the records as peek does. 409 = the name is taken. */
export async function editWorldRecord(target: string | WorldRef, op: WorldRecordOp, record: Partial<WorldRecord>): Promise<WorldRecord[]> {
  return (await j<{ records: WorldRecord[] }>('/world/records', { method: 'PUT', body: JSON.stringify({ ...refBody(target), op, record }) })).records
}

/** The walking time in minutes between two places, estimated by the DM's build model (one call, started by the player). */
export async function askTravelTime(chatId: string, p: { from: string; to: string; distance: number; mode: 'foot' | 'ride'; scale?: 'town' | 'region' | 'world' }): Promise<number> {
  const r = await j<{ ok: boolean; minutes?: number; error?: string }>('/world/travel/time', { method: 'POST', body: JSON.stringify({ chatId, ...p }) })
  if (!r.ok || !r.minutes) throw new Error(r.error ?? 'no answer')
  return r.minutes
}

/** One small road event the DM's build model made up from the book's people, things and places (one call, started by the player). */
export async function askRoadEvent(chatId: string, p: { from: string; to: string; via?: string; mode?: string }): Promise<string> {
  const r = await j<{ ok: boolean; event?: string; error?: string }>('/world/travel/event', { method: 'POST', body: JSON.stringify({ chatId, ...p }) })
  if (!r.ok || !r.event) throw new Error(r.error ?? 'no answer')
  return r.event
}

/** The name a journey's reply gave the road ('' when it named none): one call on the DM's build model. */
export async function askRoadName(chatId: string, p: { from: string; to: string; reply: string }): Promise<string> {
  const r = await j<{ ok: boolean; name?: string; error?: string }>('/world/travel/road', { method: 'POST', body: JSON.stringify({ chatId, ...p }) })
  if (!r.ok) throw new Error(r.error ?? 'no answer')
  return r.name ?? ''
}

/** The build model writes keys for the living records that have none (one call); changed = records given keys. */
export async function fillWorldKeys(chatId: string): Promise<{ ok: boolean; changed?: number; error?: string; code?: WorldErrorCode }> {
  const r = await j<{ ok: boolean; changed?: number; error?: string; code?: WorldErrorCode }>('/world/records/keys', { method: 'POST', body: JSON.stringify({ chatId }) })
  void loadWorld(chatId).catch(() => {})
  return r
}

export type WorldBlockKey = 'keeper' | 'level' | 'shared' | 'event' | 'life'
export interface WorldProfileBlock { key: WorldBlockKey; text: string; default: string; changed: boolean }
export interface WorldProfileDefaults { everyN: number; stagnation: number; onTransition: boolean; insert: boolean }
/** clocks: who ticks the fronts' clocks ('code' = every clockEvery replies read); eventByClock: news worded by the clock's stage */
/** deck: events come only from the chat's events deck (built at start; "New deck" when used up) */
/** dice: code rolls 2d6 + one Dashboard number before a reply ('flavour' = a nudge the model may soften, 'strict' = binding); diceStat: which number; diceChance: percent of replies that get a roll */
export type WorldDiceMode = 'off' | 'flavour' | 'strict'
/** how kind the dice are: the limits between miss / no but / yes but / full success move by one */
export const WORLD_DICE_TILTS = ['kind', 'even', 'harsh'] as const
export type WorldDiceTilt = (typeof WORLD_DICE_TILTS)[number]
export const WORLD_DICE_STATS = ['trust', 'comfort', 'attraction', 'respect', 'affection'] as const
/** when code rolls for an action by itself: only when the player asks, in tense scenes, in any scene but a still one */
export const WORLD_DICE_WHENS = ['ask', 'tense', 'any'] as const
export type WorldDiceWhen = (typeof WORLD_DICE_WHENS)[number]
/** 'auto' = the model takes the stat the attempted action leans on */
export const WORLD_DICE_STAT_CHOICES = ['auto', ...WORLD_DICE_STATS] as const
export type WorldDiceStat = (typeof WORLD_DICE_STAT_CHOICES)[number]
export interface WorldProfileOptions { clocks: 'model' | 'code'; clockEvery: number; eventByClock: boolean; deck: boolean; dice: WorldDiceMode; diceStat: WorldDiceStat; diceChance: number; diceTilt: WorldDiceTilt; diceLife: number; dicePace: number; diceWhen?: WorldDiceWhen; diceFit?: boolean; diceGuard?: boolean; /** the pause after a big event, in replies (0 = none) */ breather: number; /** a new chat on this profile sets a hard event up one reply ahead (#606) */ leadUp?: boolean; cast: WorldCastFreq; /** a new chat on this profile draws new people from the cast deck */ castDeck: boolean }
/** A DM profile: built-in = one of the levels (name and description come from i18n by id); own = on a base level. */
export interface WorldProfile {
  id: string
  builtIn: boolean
  base: Exclude<WorldLevel, 'off'>
  name: string
  description: string
  defaults: WorldProfileDefaults
  options: WorldProfileOptions
  blocks: WorldProfileBlock[]
  /** the locked reply format, read-only */
  output: string
  changed: boolean
  /** chats on this profile */
  chats: number
  /** the profile a new chat starts with (the chronicler when none was chosen) */
  default: boolean
}

export async function listWorldProfiles(): Promise<WorldProfile[]> {
  return (await j<{ profiles: WorldProfile[] }>('/world/profiles')).profiles
}

/** Change a profile (blocks: a string replaces, null resets to the default) or make one (no id, with base). */
export async function saveWorldProfile(patch: { id?: string; name?: string; description?: string; base?: WorldProfile['base']; blocks?: Partial<Record<WorldBlockKey, string | null>>; defaults?: Partial<WorldProfileDefaults>; options?: Partial<WorldProfileOptions> }): Promise<{ id: string; profiles: WorldProfile[] }> {
  return j('/world/profiles', { method: 'PUT', body: JSON.stringify(patch) })
}

export async function deleteWorldProfile(id: string): Promise<WorldProfile[]> {
  return (await j<{ profiles: WorldProfile[] }>(`/world/profiles?id=${encodeURIComponent(id)}`, { method: 'DELETE' })).profiles
}

/** A chat's world, or a saved (library) world: a bare string is a chat id. */
export const refBody = (target: string | WorldRef): WorldRef => (typeof target === 'string' ? { chatId: target } : target)

/** The world book's records, for the player who asked to look (fronts and events are not sent). */
export async function peekWorld(target: string | WorldRef): Promise<WorldRecord[]> {
  const ref = refBody(target)
  const q = 'worldId' in ref ? `worldId=${encodeURIComponent(ref.worldId)}` : `chatId=${encodeURIComponent(ref.chatId)}`
  return (await j<{ records: WorldRecord[] }>(`/world/peek?${q}`)).records
}

/** All chats: the play model (runs after replies) and the build model (makes worlds); empty = the fallback in `play`/`build`. */
/** imageModel: the backgrounds' image model ('' = the app's, Settings > Images); autoBackground: new chats in a world switch backgrounds by scene */
export interface WorldConfig { model: string; buildModel: string; maxTokens: number; imageModel: string; autoBackground: boolean; /** the profile new chats start with: '' = the chronicler */ defaultProfile: string; play: WorldModelPick; build: WorldModelPick }

const chatQuery = (chatId?: string) => (chatId ? `?chatId=${encodeURIComponent(chatId)}` : '')

export async function loadWorldConfig(chatId?: string): Promise<WorldConfig> {
  return j(`/world/config${chatQuery(chatId)}`)
}

export async function saveWorldConfig(patch: { model?: string; buildModel?: string; maxTokens?: number; imageModel?: string; autoBackground?: boolean; defaultProfile?: string }, chatId?: string): Promise<WorldConfig> {
  const saved = await j<WorldConfig>(`/world/config${chatQuery(chatId)}`, { method: 'PUT', body: JSON.stringify(patch) })
  // whoever shows the config (the Make a set line, a dialog) re-reads it
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<WorldConfig>(WORLD_CONFIG_EVENT, { detail: saved }))
  return saved
}
export const WORLD_CONFIG_EVENT = 'world-config-saved'

/** A row of the World section's list. */
export interface WorldChat {
  chatId: string
  title: string
  characterId: string | null
  groupId: string | null
  cards: string[]
  level: WorldLevel
  lastRunAt: number | null
  error: WorldErrorCode | null
  /** when that error happened (epoch ms); null when there is none */
  errorAt?: number | null
  records: number
  fronts: number
  usage: WorldUsage & { runs: number }
}

export async function listWorldChats(): Promise<WorldChat[] | null> {
  try {
    return (await j<{ chats: WorldChat[] }>('/world/chats')).chats
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

export async function loadWorldRuns(chatId: string): Promise<{ runs: WorldRun[]; usage: WorldUsage & { runs: number }; lastError: WorldError | null }> {
  return j(`/world/runs?chatId=${encodeURIComponent(chatId)}`)
}

export interface WorldTest { ok: boolean; which: 'play' | 'build'; model: string; from: WorldModelFrom; ms: number; limit?: WorldLimit; thinks?: boolean; code?: WorldErrorCode; message?: string; details?: string }

/** "Test the model": one tiny call to the play (or build) model, for this chat when given. */
export async function testWorldModel(which: 'play' | 'build', chatId?: string): Promise<WorldTest> {
  return j('/world/test', { method: 'POST', body: JSON.stringify({ which, ...(chatId ? { chatId } : {}) }) })
}

const inFlight = new Set<string>()

/**
 * One DM run. `auto` = after a reply: the plugin runs only when every-N says so. Without it
 * ("World turn") it always runs. Returns the plugin's answer, or null when there is no plugin
 * or a run for this chat is already going.
 */
export async function runWorld(chatId: string, auto: boolean): Promise<WorldReply | null> {
  if (inFlight.has(chatId)) return null
  inFlight.add(chatId)
  setRunning(chatId, true)
  try {
    const r = await j<WorldReply>('/world/update', { method: 'POST', body: JSON.stringify({ chatId, auto }) })
    if (r?.settings) keepView(chatId, r)
    else if (r?.ok === false || r?.skipped !== 'off') void loadWorld(chatId).catch(() => {})
    return r
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    return { ok: false, error: String((e as Error)?.message ?? e) }
  } finally {
    inFlight.delete(chatId)
    setRunning(chatId, false)
  }
}

const rolling = new Map<string, Promise<void>>()

/**
 * A reply was deleted, another swipe is showing, or a reply is about to be written again (`drop` = its id): the DM puts its world
 * back to match (#75). Calls for one chat go one at a time. Never throws; an app without the plugin answers 404 and stays silent.
 */
export function rollbackWorld(chatId: string, drop?: string): Promise<void> {
  const run = (rolling.get(chatId) ?? Promise.resolve()).then(async () => {
    try {
      const r = await j<{ undone?: number; event?: boolean }>('/world/rollback', { method: 'POST', body: JSON.stringify({ chatId, ...(drop ? { drop } : {}) }) })
      if (r?.undone || r?.event) void loadWorld(chatId).catch(() => {})
    } catch { /* no World DM, or no world in this chat */ }
  })
  rolling.set(chatId, run)
  void run.then(() => { if (rolling.get(chatId) === run) rolling.delete(chatId) })
  return run
}

/** The rollback still going for this chat, if any: a new reply waits for it, so the lorebook it reads is already back. */
export function worldSettling(chatId: string): Promise<void> | undefined {
  return rolling.get(chatId)
}

/**
 * "Read the whole chat": runs one after another until nothing is left unread, an error, or `stop()`.
 * Each run reads the oldest unread part and sends no event. Returns how many runs went.
 */
export async function readWholeChat(chatId: string, onRun: (left: number, done: number) => void, stop: () => boolean): Promise<{ runs: number; error?: string }> {
  let done = 0
  for (let i = 0; i < 200; i++) {
    if (stop()) break
    const r = await runWorld(chatId, false)
    if (!r) break
    if (r.ok === false) return { runs: done, error: r.error }
    if (r.skipped) break
    done++
    const left = r.behind?.messages ?? 0
    onRun(left, done)
    if (!left) break
  }
  return { runs: done }
}

const reading = new Map<string, Promise<{ ok: boolean; skipped?: string; error?: string }>>()

/**
 * The DM reads the card and the opening once: what kind of story it is, what it is about, how it is told. The plugin says if there is
 * anything to read; `again` = the player's button, which always reads. One call per chat at a time.
 */
export function readStory(chatId: string, lang?: string, again = false): Promise<{ ok: boolean; skipped?: string; error?: string }> {
  const going = reading.get(chatId)
  if (going) return going
  const run = (async () => {
    try {
      const r = await j<{ ok: boolean; skipped?: string; error?: string }>('/world/read', { method: 'POST', body: JSON.stringify({ chatId, ...(lang ? { lang } : {}), ...(again ? { again } : {}) }) })
      if (!r?.skipped) await loadWorld(chatId).catch(() => {})
      return r
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return { ok: true, skipped: 'no world' }
      return { ok: false, error: String((e as Error)?.message ?? e) }
    }
  })().finally(() => reading.delete(chatId))
  reading.set(chatId, run)
  return run
}

/** After a reply (once the dashboard has read it): a DM run if this chat's DM is due. `busy` = the next reply is already being written. */
export async function triggerWorldUpdate(chatId: string, busy: () => boolean, lang?: string): Promise<void> {
  if (busy()) return
  // the player wrote before the DM had read the card (or that call failed): it reads now, then plays
  if (reading.has(chatId) || useWorldLive.getState().views[chatId]?.fit?.readDue) await readStory(chatId, lang)
  if (busy()) return
  const r = await runWorld(chatId, true)
  // the cast deck is below its floor: one background call fills it (merge, never replace)
  if (r && r.ok !== false && r.castRefill) void refillWorldCast(chatId)
}

const refilling = new Set<string>()
/** A refill of the cast deck (one build call, resumes a pending call like the deck does). `force` = the button in the sheet: no rule, only the room. One at a time per chat. */
export async function refillWorldCast(chatId: string, force = false, lang?: string): Promise<{ ok: boolean; added?: number; left?: number; none?: boolean; skipped?: string; error?: string; code?: WorldErrorCode | 'no-factions' }> {
  if (refilling.has(chatId)) return { ok: true, skipped: 'busy' }
  refilling.add(chatId)
  try {
    const r = await j<{ ok: boolean; added?: number; left?: number; none?: boolean; skipped?: string; error?: string; code?: WorldErrorCode | 'no-factions' }>('/world/cast/refill', { method: 'POST', body: JSON.stringify({ ...refOf(chatId), ...(force ? { force } : {}), ...(lang ? { lang } : {}) }) })
    void loadWorld(chatId).catch(() => {})
    return r
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return { ok: true, skipped: 'no world' }
    return { ok: false, error: String((e as Error)?.message ?? e) }
  } finally {
    refilling.delete(chatId)
  }
}

// ---------- Start (P3 stage 3): recipes, the draft, the deck, the library, carry, the chat's own opening ----------
export interface WorldRecipeQuestion { id: string; text: string; options?: string[]; default?: string }
export interface WorldRecipe {
  id: string
  name: string
  description: string
  questions: WorldRecipeQuestion[]
  sections: { id: string; kinds: WorldKind[]; max: number; prompt: string }[]
  fronts: { count: number; prompt: string }
  /** the cast deck: how many factions a Start writes new people for, how many each, the recipe's own words */
  cast: { factions: number; per: number; prompt: string }
  builtin: boolean
}
export interface WorldDraftFront { id: string; name: string; goal: string; clock: number; size: number }
/** A Start's result before the player accepts it: done of total build calls; error = the last step failed (call again) */
export interface WorldDraft {
  recipe: string
  cardIds: string[]
  lang: string
  total: number
  done: number
  entities: WorldRecord[]
  fronts: WorldDraftFront[]
  deck: { id: string; text: string }[]
  /** cards of new people the Start wrote (#424, step 4), and the numbers it asked for (null = the cast deck was off) */
  cast: WorldCastCard[]
  castOpts: { factions: number; per: number; len: WorldCastLen } | null
  at: number
  error: WorldError | null
}
/** A card of the cast deck: a person the story has not met, tied to someone who exists (empty tie = loose), belonging to a faction. */
export interface WorldCastCard { id: string; name: string; aliases: string[]; faction: string; tie: string; want: string; text: string; relation?: WorldRelation }
/** What a Start asks of the cast deck. `on: false` plans no call. */
export interface WorldCastAsk { on: boolean; factions?: number; per?: number; len?: WorldCastLen }
export type WorldOrigin =
  | { kind: 'cards' | 'recipe'; recipe: string; cardIds: string[]; at: number }
  | { kind: 'library'; worldId: string; name: string; at: number }
  | { kind: 'chat'; chatId: string; title: string; at: number }

export async function listWorldRecipes(): Promise<WorldRecipe[]> {
  return (await j<{ recipes: WorldRecipe[] }>('/world/recipes')).recipes
}

interface DraftReply { ok?: boolean; error?: string; code?: WorldErrorCode | 'no-text'; draft: WorldDraft }

/** Begin a draft. 409 code 'no-text' = the chosen cards have nothing to learn from. */
export async function beginWorldStart(chatId: string, o: { recipe: string; cardIds?: string[]; answers?: Record<string, string>; fromCards?: boolean; lang?: string; deck?: boolean; bench?: boolean; cast?: WorldCastAsk }): Promise<WorldDraft> {
  return (await j<DraftReply>('/world/start', { method: 'POST', body: JSON.stringify({ chatId, begin: true, ...o }) })).draft
}

/**
 * Run the draft's build calls one after another until done, a failed step (it stays; calling
 * again retries it) or `stop()`. onStep gets the draft after each call.
 */
export async function buildWorldDraft(chatId: string, onStep: (d: WorldDraft) => void, stop: () => boolean): Promise<{ draft: WorldDraft | null; error?: string; code?: string }> {
  let draft: WorldDraft | null = null
  setRunning(chatId, true)
  try {
    for (let i = 0; i < 80; i++) {
      if (stop()) break
      const r = await j<DraftReply>('/world/start', { method: 'POST', body: JSON.stringify({ chatId }) })
      draft = r.draft
      onStep(draft)
      if (r.ok === false) return { draft, error: r.error, code: r.code }
      if (draft.done >= draft.total) break
    }
    return { draft }
  } catch (e) {
    return { draft, error: String((e as Error)?.message ?? e) }
  } finally {
    setRunning(chatId, false)
    void loadWorld(chatId).catch(() => {})
  }
}

/** Accept the draft into the world, minus the ids the player removed; or throw it away. */
export async function finishWorldDraft(chatId: string, op: 'accept' | 'discard', drop?: { entities?: string[]; fronts?: string[]; deck?: string[]; cast?: string[] }): Promise<void> {
  const r = await j<Partial<WorldView>>('/world/draft', { method: 'PUT', body: JSON.stringify({ chatId, op, ...(drop ? { drop } : {}) }) })
  if (r?.settings) keepView(chatId, r)
  else void loadWorld(chatId).catch(() => {})
}

/** A new events deck for the chat (one build call). */
export async function newWorldDeck(chatId: string, lang?: string): Promise<{ ok: boolean; deck?: number; short?: boolean; min?: number; error?: string; code?: WorldErrorCode }> {
  const r = await j<{ ok: boolean; deck?: number; short?: boolean; min?: number; error?: string; code?: WorldErrorCode }>('/world/deck', { method: 'POST', body: JSON.stringify({ ...refOf(chatId), ...(lang ? { lang } : {}) }) })
  void loadWorld(chatId).catch(() => {})
  return r
}

/** A world being built without a chat (its draft not yet accepted): Worlds lists it to resume or discard. */
export interface BuildingWorld { id: string; name: string; at: number; level: WorldLevel; done: number; total: number; error: WorldError | null }

/** Begin a new world without a chat (user, 2026-10-19): from cards or an interview. Returns its id and draft. */
export async function beginNewWorld(o: { name: string; description?: string; level?: WorldLevel; profile?: string; recipe: string; cardIds?: string[]; answers?: Record<string, string>; fromCards?: boolean; lang?: string; deck?: boolean; bench?: boolean; cast?: WorldCastAsk }): Promise<{ worldId: string; draft: WorldDraft }> {
  const r = await j<DraftReply & { worldId: string }>('/world/start', { method: 'POST', body: JSON.stringify({ begin: true, newWorld: true, ...o }) })
  return { worldId: r.worldId, draft: r.draft }
}

/** Add to a saved world (#569): a draft over it from cards or an interview; the build calls and the accept are the new world's own (buildNewWorld, finishNewWorld). */
export async function beginExtendWorld(worldId: string, o: { recipe: string; cardIds?: string[]; answers?: Record<string, string>; fromCards?: boolean; lang?: string; deck?: boolean; bench?: boolean; cast?: WorldCastAsk }): Promise<WorldDraft> {
  return (await j<DraftReply>('/world/start', { method: 'POST', body: JSON.stringify({ worldId, begin: true, extend: true, ...o }) })).draft
}

/** Run a new world's build calls, as buildWorldDraft does for a chat. */
export async function buildNewWorld(worldId: string, onStep: (d: WorldDraft) => void, stop: () => boolean): Promise<{ draft: WorldDraft | null; error?: string; code?: string }> {
  let draft: WorldDraft | null = null
  try {
    for (let i = 0; i < 80; i++) {
      if (stop()) break
      const r = await j<DraftReply>('/world/start', { method: 'POST', body: JSON.stringify({ worldId }) })
      draft = r.draft
      onStep(draft)
      if (r.ok === false) return { draft, error: r.error, code: r.code }
      if (draft.done >= draft.total) break
    }
    return { draft }
  } catch (e) {
    return { draft, error: String((e as Error)?.message ?? e) }
  }
}

/** Accept a new world's draft into the library (minus what the player dropped), or discard it. 409 code "empty" = nothing left to keep. */
export async function finishNewWorld(worldId: string, op: 'accept' | 'discard', drop?: { entities?: string[]; fronts?: string[]; deck?: string[]; cast?: string[] }): Promise<{ worlds: SavedWorld[]; building: BuildingWorld[] }> {
  return j('/world/draft', { method: 'PUT', body: JSON.stringify({ worldId, op, ...(drop ? { drop } : {}) }) })
}

/** A new world's draft as it stands, without a build call (null = no draft: accepted or discarded elsewhere). */
export async function peekNewWorld(worldId: string): Promise<WorldDraft | null> {
  return (await j<{ draft: WorldDraft | null }>('/world/start', { method: 'POST', body: JSON.stringify({ worldId, peek: true }) })).draft
}

/** The library in one read: saved worlds and worlds being built (an older plugin has no building). null = no World plugin. */
export async function listLibrary(): Promise<{ worlds: SavedWorld[]; building: BuildingWorld[] } | null> {
  try {
    const r = await j<{ worlds: SavedWorld[]; building?: BuildingWorld[] }>('/world/library')
    return { worlds: r.worlds, building: r.building ?? [] }
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

/** A saved world of the library (records, fronts, deck, settings), as the list shows it. */
export interface SavedWorld { id: string; name: string; description: string; at: number; from: { chatId: string; title: string } | null; backgroundFolderId: string | null; level: WorldLevel; records: number; fronts: number; deck: number; /** lorebooks whose general lore a new chat in this world gets (a lorebook import) */ lorebookIds?: string[]; /** the world has its own start (a world package): the opening dialog offers it */ opening?: boolean }

export async function listSavedWorlds(): Promise<SavedWorld[] | null> {
  try {
    return (await j<{ worlds: SavedWorld[] }>('/world/library')).worlds
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}
/** Save the chat's world as it stands. 409 = the world is empty or the library full. */
export async function saveWorldToLibrary(chatId: string, name?: string, description?: string): Promise<{ id: string; worlds: SavedWorld[] }> {
  return j('/world/library', { method: 'POST', body: JSON.stringify({ chatId, name, description }) })
}
export async function renameSavedWorld(id: string, patch: { name?: string; description?: string }): Promise<SavedWorld[]> {
  return (await j<{ worlds: SavedWorld[] }>('/world/library', { method: 'PUT', body: JSON.stringify({ id, ...patch }) })).worlds
}
/** Keep only these of the world's lorebooks (the player takes one away in Details). */
export async function setWorldLorebooks(id: string, lorebookIds: string[]): Promise<SavedWorld[]> {
  return (await j<{ worlds: SavedWorld[] }>('/world/library', { method: 'PUT', body: JSON.stringify({ id, lorebookIds }) })).worlds
}

/** What an entry of a lorebook becomes in a world made by hand: a record of a kind, or general lore that stays in the book. */
export type LoreImportKind = 'person' | 'place' | 'group' | 'thing' | 'lore'
export const LORE_IMPORT_KINDS: LoreImportKind[] = ['person', 'place', 'group', 'thing', 'lore']

/** An entry as the import lists it: `made` = the world has a record from it, `taken` = a record of the world has its name. */
export interface LoreImportEntry { uid: number; title: string; keys: string[]; text: string; size: number; constant?: boolean; secret?: boolean; made?: boolean; taken?: boolean }

export async function loreImportPreview(book: string, worldId?: string): Promise<{ book: { id: string; name: string }; textMax: number; entries: LoreImportEntry[] }> {
  const q = new URLSearchParams({ book, ...(worldId ? { worldId } : {}) })
  return j(`/world/import?${q}`)
}

/** The build model suggests kinds for some entries (one call, at most 60). */
export async function loreImportKinds(book: string, uids: number[]): Promise<{ ok: boolean; kinds?: Record<string, LoreImportKind>; error?: string; code?: WorldErrorCode }> {
  return j('/world/import/kinds', { method: 'POST', body: JSON.stringify({ book, uids }) })
}

/** A saved world made by hand: an empty one, or records from a lorebook (worldId: added to that world). 409 = the library is full. */
export async function makeWorld(o: { worldId?: string; name?: string; description?: string; level?: WorldLevel; profile?: string; book?: string; items?: { uid: number; kind: LoreImportKind }[] }): Promise<{ ok: boolean; worldId: string; added: string[]; skipped: string[]; kept: number; worlds: SavedWorld[] }> {
  return j('/world/import', { method: 'POST', body: JSON.stringify(o) })
}

export async function deleteSavedWorld(id: string): Promise<SavedWorld[]> {
  return (await j<{ worlds: SavedWorld[] }>(`/world/library?id=${encodeURIComponent(id)}`, { method: 'DELETE' })).worlds
}

/** A saved world's own start (a world package): what the opening dialog offers in place of a drafted one. */
export interface WorldOpeningPreset { scenario: string; firstMessage: string }
/** A world into a chat, from the library or another chat. 409 code 'has-world' unless replace. `opening`: the saved world's own start, when it has one (carried from the library only). */
export async function carryWorld(toChatId: string, from: { worldId: string } | { fromChatId: string }, replace = false): Promise<WorldView & { opening?: WorldOpeningPreset }> {
  const v = await j<WorldView & { opening?: WorldOpeningPreset }>('/world/carry', { method: 'POST', body: JSON.stringify({ toChatId, ...from, ...(replace ? { replace } : {}) }) })
  keepView(toChatId, v)
  return v
}

export interface WorldOpeningDraft { ok: boolean; scenario?: string; opening?: string; model?: string; error?: string; code?: WorldErrorCode }
/** The build model drafts the chat's scenario and first message from its world (or a library world). */
export async function draftWorldOpening(chatId: string, o: { worldId?: string; wish?: string; lang?: string } = {}): Promise<WorldOpeningDraft> {
  return j('/world/opening', { method: 'POST', body: JSON.stringify({ chatId, ...o }) })
}

export interface WorldScenario { text: string; mode: 'replace' | 'append' }
/**
 * The chat's own scenario (null = the card's again) and, before the player's first message, its first
 * message (the greeting's new first swipe). 409 code 'started' = the player has written already.
 */
export async function setWorldOverride(chatId: string, o: { scenario?: WorldScenario | null; opening?: string }): Promise<{ scenario: WorldScenario | null; opening: boolean }> {
  return j('/world/override', { method: 'PUT', body: JSON.stringify({ chatId, ...o }) })
}

/** The chat's own scenario (null = the card's) and whether the player has written in it yet. */
export async function loadWorldScenario(chatId: string): Promise<{ scenario: WorldScenario | null; started: boolean }> {
  // no messages: the answer says whether the player has written (an older plugin sends every message, and that says it too)
  const r = await j<{ meta?: { worldScenario?: WorldScenario }; messages?: { role?: string }[]; hasUser?: boolean }>(`/chats/${encodeURIComponent(chatId)}?tail=0`)
  const sc = r.meta?.worldScenario
  return { scenario: sc && typeof sc.text === 'string' && sc.text ? sc : null, started: typeof r.hasUser === 'boolean' ? r.hasUser : (r.messages ?? []).some((m) => m.role === 'user') }
}

// ---------- backgrounds: a set per world, named images, picked by scene ----------
export type WorldRef = { chatId: string } | { worldId: string }
/** A saved world's id (`w-...`): the key the live views and the settings calls use for it where a chat's id goes (#569, the World builder). A chat's id is a UUID and never looks like this. */
export const isWorldKey = (id: string): boolean => /^w-[a-z0-9]{4,40}$/.test(id)
/** The body fields that name the chat or the saved world a key stands for. */
export const refOf = (key: string): WorldRef => (isWorldKey(key) ? { worldId: key } : { chatId: key })
/** The same as a query string. */
export const refQuery = (key: string): string => (isWorldKey(key) ? `worldId=${encodeURIComponent(key)}` : `chatId=${encodeURIComponent(key)}`)
export interface WorldPlace { name: string; text: string; aliases?: string[]; inside?: string; background?: string }
/** One planned image: the place it shows, its English file name (the background's name), tags and the image prompt */
export interface PlannedBackground { place: string; file: string; tags: string[]; prompt: string }

/** The world's place records and its folder. */
/** A lorebook entry of the chat's cards, offered as a place to tick (not every entry is a place). */
export interface BookPlace { name: string; text: string; book: string }
export async function loadWorldBackgrounds(ref: WorldRef): Promise<{ places: WorldPlace[]; fromBooks?: BookPlace[]; folderId: string | null }> {
  const q = 'chatId' in ref ? `chatId=${encodeURIComponent(ref.chatId)}` : `worldId=${encodeURIComponent(ref.worldId)}`
  return j(`/world/backgrounds?${q}`)
}
/** The build model plans the set: file names, tags and prompts (taken = names already in the folder). */
export async function planWorldBackgrounds(ref: WorldRef, o: { places: (WorldPlace | string)[]; direction?: string; variants?: number; taken?: string[]; lang?: string }): Promise<{ ok: boolean; images?: PlannedBackground[]; imageModel?: string; error?: string; code?: WorldErrorCode }> {
  return j('/world/backgrounds', { method: 'POST', body: JSON.stringify({ ...ref, ...o }) })
}
/** The build model lists the places the cards and the world's records name (one call). */
export async function findWorldPlaces(ref: WorldRef): Promise<{ ok: boolean; places?: WorldPlace[]; error?: string; code?: WorldErrorCode | 'no-text' }> {
  return j('/world/backgrounds/places', { method: 'POST', body: JSON.stringify(ref) })
}
/** Link the world (a chat's or a saved one) to a folder of the Backgrounds library; null unlinks. */
export async function linkWorldBackgrounds(ref: WorldRef, folderId: string | null): Promise<void> {
  await j('/world/backgrounds', { method: 'PUT', body: JSON.stringify({ ...ref, folderId }) })
  if ('chatId' in ref) void loadWorld(ref.chatId).catch(() => {})
}
/** A vision model names one image (no model = the engine's Vision model). */
export async function nameBackgroundImage(image: { data: string; mimeType: string }, o: { model?: string; hint?: string } = {}): Promise<{ ok: boolean; file?: string; tags?: string[]; error?: string; message?: string; code?: WorldErrorCode }> {
  return j('/world/backgrounds/name', { method: 'POST', body: JSON.stringify({ image, ...o }) })
}

/** One entry of the chat's roll log (`GET /world/dice`): a quiet roll has gated false and no dice. */
export interface WorldDiceRoll {
  at: number
  /** 'life' = the world-intervenes roll (tier says how big); 'pace' = the pacing check (readiness in `value`); 'cast' = a person came back (#424); otherwise the action's roll */
  kind?: 'life' | 'pace' | 'cast' | 'secret' | 'event'
  /** event: the reply set it up, or brought it */
  stage?: 'seed' | 'land'
  /** cast: who, which record, how big (small, medium, big), why (the silence, or the Life die), the silence so far and the one that made them due, the weight, what came of it */
  id?: string
  band?: 'small' | 'medium' | 'big'
  via?: 'silence' | 'life'
  silence?: number
  threshold?: number
  weight?: number
  d?: [number, number]
  retried?: boolean
  result?: 'came' | 'mentioned' | 'again' | 'missed'
  /** cast: a person of the cast deck (a new one): its faction, who it ties to (loose = nobody), and why this card (the tie is in the scene, its front is hot, its faction belongs to the place, or chance) */
  src?: 'deck'
  faction?: string
  tie?: string
  loose?: boolean
  pick?: 'tie' | 'front' | 'place' | 'random'
  /** cast: replies since she was last named, only when that differs from the silence on stage; floor = the die's band was raised to medium */
  seen?: number
  floor?: boolean
  tier?: 'minor' | 'notable' | 'major'
  /** life and cast: how big it was before the scene made it smaller (a tier for life, a band for cast), and the scene's kind */
  was?: string
  scene?: string
  /** where in the chat the roll was made: messages so far, the key of the last one (id#swipe) and its swipe count */
  n?: number
  last?: string
  lastSwipes?: number
  op: string
  mode: WorldDiceMode
  stat: WorldDiceStat
  tilt?: WorldDiceTilt
  who: string
  value: number | null
  chance: number
  gated: boolean
  gate: number
  d1?: number
  d2?: number
  mod?: number
  total?: number
  outcome?: 'miss' | 'no_but' | 'yes_but' | 'full'
  /** the action's roll was held back: a quiet scene, the player's [[direction]] or a big event decides, the player asked for none */
  mute?: 'scene' | 'directed' | 'event' | 'player'
  /** the player asked for this roll, and with which chances */
  from?: 'player'
  odds?: 'even' | 'good' | 'bad'
  /** the most a failure may cost here, and what set the limit */
  price?: 'small' | 'medium' | 'big'
  priceWhy?: 'scene' | 'story' | 'pause'
  /** how many failures in a row came before it (then it got +1; `floor` = it was raised to "yes, but") */
  run?: number
  plus?: number
  /** auto only: the outcome for each present character and stat */
  by?: Record<string, Record<string, string>>
  inserted: boolean
}

/** The action check of a chat where it is on: how often code rolls by itself, and what it does in the scene as it stands. */
export interface WorldDiceCheck { chance: number; when: WorldDiceWhen; here: { kind: string; mute: string; price?: 'small' | 'medium' | 'big'; why?: string } | null }
export interface WorldDiceView { rolls: WorldDiceRoll[]; show: boolean; lifeShow: boolean; castShow: boolean; secretShow: boolean; leadShow: boolean; check: WorldDiceCheck | null }

/** The player's word on the next reply's roll. */
export type DicePick = { pick: 'roll'; odds: 'even' | 'good' | 'bad' } | { pick: 'none' }
export const DICE_PICK_CHOICES: readonly DicePick[] = [{ pick: 'roll', odds: 'even' }, { pick: 'roll', odds: 'good' }, { pick: 'roll', odds: 'bad' }, { pick: 'none' }]
export const dicePickKey = (p: DicePick): string => (p.pick === 'none' ? 'none' : p.odds)
/** What the player picked for the next message of each chat: it waits here until the message is sent. */
export const useDicePick = create<{ chats: Record<string, DicePick | undefined> }>(() => ({ chats: {} }))
export function setDicePick(chatId: string, pick: DicePick | null): void {
  useDicePick.setState((s) => ({ chats: { ...s.chats, [chatId]: pick ?? undefined } }))
}
/** Hand the word to the World DM, for the reply asked for right after. */
/** `swipe`: the word is only for the reply being rewritten, never for a message sent meanwhile. */
export async function postDicePick(chatId: string, pick: DicePick, swipe = false): Promise<void> {
  await j('/world/dice', { method: 'POST', body: JSON.stringify({ chatId, ...pick, ...(swipe ? { swipe } : {}) }) })
}

/** The chat's last rolls, oldest first, and whether the chat shows them under the replies (dice, and the cast's own switch). */
export async function loadWorldDice(chatId: string): Promise<WorldDiceView> {
  // a saved world (#569) has no rolls: nothing was played
  if (isWorldKey(chatId)) return { rolls: [], show: false, lifeShow: false, castShow: false, secretShow: false, leadShow: false, check: null }
  const r = await j<{ rolls: WorldDiceRoll[] } & Partial<WorldDiceView>>(`/world/dice?chatId=${encodeURIComponent(chatId)}`)
  return { rolls: r.rolls, show: r.show === true, lifeShow: r.lifeShow === true, castShow: r.castShow === true, secretShow: r.secretShow === true, leadShow: r.leadShow === true, check: r.check ?? null }
}

/** One person of the bench as GET /world/cast reads them. */
export interface WorldCastPerson { id: string; name: string; silence: number; /** replies since last named or on stage */ named: number; threshold: number; weight: number; relation?: WorldRelation; linked: boolean; byId: boolean; off: boolean; due: boolean }
/** One line of the refill log: when, at which reply, how many cards came, for which factions, an error code, whether the player asked. */
export interface WorldCastLogLine { at: number; n: number; added: number; factions: string[]; error?: string; forced?: boolean }
export interface WorldCastDeck {
  on: boolean
  switch: boolean
  left: number
  factions: { name: string; n: number }[]
  /** cards with no tie */
  loose: number
  per: number
  len: WorldCastLen
  /** replies since the last entrance of any kind, and the silence that starts the next new person */
  silence: number
  threshold: number
  wait: number
  refill: boolean
  refillAgo: number | null
  log: WorldCastLogLine[]
}
/** GET /world/cast: the cast as the chat stands (for the panel and for testing). */
export interface WorldCast {
  freq: WorldCastFreq
  replies: number
  /** replies still to wait before the next return can start */
  wait: number
  /** the scene-boundary wait (#496): the switch, the most replies it waits, whether someone is held back now, and the replies left (an older plugin leaves it out) */
  boundary?: { on: boolean; wait: number; holding: boolean; left: number }
  entrance: { src?: 'deck'; faction?: string; tie?: string; pick?: 'tie' | 'front' | 'place' | 'random'; id: string; name: string; band: 'small' | 'medium' | 'big'; silence: number; via: 'silence' | 'life'; sent: number; retried: boolean; roll?: number; d?: [number, number]; mod?: number; weight?: number; threshold?: number; tier?: string } | null
  last: { id: string; n: number; band: string; ok: boolean; res?: 'came' | 'mentioned' | 'missed'; src?: 'deck' } | null
  people: WorldCastPerson[]
  /** the cast deck of new people: how many cards are left (never who), when the next can start, the refill log */
  deck: WorldCastDeck
  /** lorebook entries of the chat's cards the bench could be adopted from */
  lorePeople: number
  /** the chat's cards whose own text (description, scenario) the adopt also reads (#430 point 3); absent from an older plugin */
  loreCards?: number
}
export async function loadWorldCast(chatId: string): Promise<WorldCast> {
  return j<WorldCast>(`/world/cast?${refQuery(chatId)}`)
}

/** The cards of the cast deck (GET /world/cast/cards), for the book's Cast deck chip. */
export async function loadCastCards(chatId: string): Promise<WorldCastCard[]> {
  return (await j<{ cards: WorldCastCard[] }>(`/world/cast/cards?${refQuery(chatId)}`)).cards
}
/** Change one card: name, aliases, tie, want, text. A name another card or a record has answers 409 (code 'clash'); a tie nobody goes by 409 (code 'tie'). */
export async function editCastCard(chatId: string, id: string, patch: Partial<Pick<WorldCastCard, 'name' | 'aliases' | 'tie' | 'want' | 'text'>>): Promise<WorldCastCard[]> {
  const r = await j<{ cards: WorldCastCard[] }>('/world/cast/cards', { method: 'POST', body: JSON.stringify({ ...refOf(chatId), op: 'edit', id, ...patch }) })
  void loadWorld(chatId).catch(() => {})
  return r.cards
}
export async function deleteCastCard(chatId: string, id: string): Promise<WorldCastCard[]> {
  const r = await j<{ cards: WorldCastCard[] }>('/world/cast/cards', { method: 'POST', body: JSON.stringify({ ...refOf(chatId), op: 'delete', id }) })
  void loadWorld(chatId).catch(() => {})
  return r.cards
}

/** A front (a faction, a threat, a power) with a clock, as GET /world/plans shows it (#569). A full clock means its goal comes true. */
export interface WorldFront { id: string; name: string; goal: string; clock: number; size: number; status: 'active' | 'past'; stirred?: boolean; by?: 'player' }
/** One card of the events deck. */
export interface WorldDeckCard { id: string; text: string }
export interface WorldPlans { fronts: WorldFront[]; deck: WorldDeckCard[]; sizes: number[]; frontsMax: number; deckMax: number }
/** The fronts and the events deck of a chat or a saved world (the DM's plans: the app asks first in a chat). */
export async function loadWorldPlans(key: string): Promise<WorldPlans> {
  return j<WorldPlans>(`/world/plans?${refQuery(key)}`)
}
export type WorldFrontOp = 'add' | 'update' | 'retire' | 'restore' | 'delete'
/** The player edits a front by hand. A name another active front has answers 409 (code 'clash'), too many 400 (code 'full'). */
export async function editWorldFront(key: string, op: WorldFrontOp, front: Partial<Pick<WorldFront, 'id' | 'name' | 'goal' | 'size' | 'clock'>>): Promise<WorldFront[]> {
  const r = await j<{ fronts: WorldFront[] }>('/world/fronts', { method: 'PUT', body: JSON.stringify({ ...refOf(key), op, front }) })
  void loadWorld(key).catch(() => {})
  return r.fronts
}
/** The player writes the events deck by hand. */
export async function editDeckCard(key: string, op: 'add' | 'edit' | 'delete', o: { id?: string; text?: string }): Promise<WorldDeckCard[]> {
  const r = await j<{ deck: WorldDeckCard[] }>('/world/deck/cards', { method: 'PUT', body: JSON.stringify({ ...refOf(key), op, ...o }) })
  void loadWorld(key).catch(() => {})
  return r.deck
}

/** One line of the tidy-up log: a thing put to rest or woken, and the count that decided it. */
export interface WorldTidyLine { at: number; n: number; id: string; name: string; act: 'archive' | 'wake'; count: number; via: 'code' | 'dm'; why?: WorldWhy }
/** GET /world/tidy: the switch, how many replies to the next pass, the counts and the log (newest first). */
export interface WorldTidy { on: boolean; every: number; replies: number; next: number; first: boolean; active: number; asleep: number; log: WorldTidyLine[] }
export async function loadWorldTidy(chatId: string): Promise<WorldTidy> {
  return j<WorldTidy>(`/world/tidy?chatId=${encodeURIComponent(chatId)}`)
}
/** A pass now ("Tidy now"): answers with the new status and the names archived and woken. */
export async function runWorldTidy(chatId: string): Promise<WorldTidy & { archived: string[]; woken: string[] }> {
  return j('/world/tidy', { method: 'POST', body: JSON.stringify({ chatId }) })
}

/** Adopt the people of the cards' lorebooks (one build call); the cast is switched on if it was off. Resumes a pending call like the deck does. */
export async function adoptWorldBench(chatId: string, lang?: string): Promise<{ ok: boolean; added?: string[]; linked?: string[]; none?: boolean; error?: string; code?: WorldErrorCode }> {
  return j('/world/bench', { method: 'POST', body: JSON.stringify({ chatId, ...(lang ? { lang } : {}) }) })
}

interface DiceLiveState { chats: Record<string, WorldDiceView> }
/** The newest read of each chat's rolls, for the marks under the replies. */
export const useDiceLive = create<DiceLiveState>(() => ({ chats: {} }))

/** Read the chat's rolls into the live store; a chat that neither shows them nor checks actions is not read again until it is opened. */
export async function refreshDice(chatId: string, force = false): Promise<void> {
  const known = useDiceLive.getState().chats[chatId]
  if (known && !known.check && !known.show && !known.lifeShow && !known.castShow && !known.secretShow && !known.leadShow && !force) return
  try {
    const r = await loadWorldDice(chatId)
    useDiceLive.setState((s) => ({ chats: { ...s.chats, [chatId]: r } }))
  } catch {
    // an app with no World DM has no rolls
  }
}

// ---------- the DM's memory (#425) ----------

/** The settings a rule can move: the exact levers. */
export type LearnKey = 'things' | 'textMax' | 'cast'
/** What a proposal, a rule or a log line is about: a lever, or a rule in words. */
export type LearnAbout = LearnKey | 'words'
export interface LearnEvidence { n: number; total: number; share: number; min: number; thr: number; days: number; names: string[]; /** a kind of record, or `event`: events the player swiped away (#428) */ kind?: WorldKind | 'event'; len?: number; /** asked for by hand ("Suggest a rule"), no threshold */ manual?: boolean }
/** A proposal moves a lever (`lever`), or is a rule in words (`key: 'words'`): `text` is written by a small model call, `state` says how far it is. */
export interface LearnProposal { id: string; key: LearnAbout; lever?: { key: LearnKey; from?: string | number; to: string | number }; text?: string; state?: 'pending' | 'ready' | 'error'; err?: string; ev: LearnEvidence; at: number }
export interface LearnRule { id: string; scope: 'chat' | 'all'; /** a rule that sets a lever */ lever?: { key: LearnKey; to: string | number }; /** a rule in words */ text?: string; /** a rule in words about the story (#428): the DM keeps to it when it picks events, and the reply model reads it too */ about?: 'story'; /** a rule in words: it fits in the block the DM reads (10 rules, 600 characters) */ inPrompt?: boolean; was?: string | number; source: 'proposal' | 'player'; ev?: LearnEvidence; at: number; /** this chat holds the rule (a chat rule always; an all-chats rule when the chat took it) */ here: boolean }
export interface LearnLine { at: number; act: 'raise' | 'answer' | 'remove' | 'edit' | 'add' | 'reset' | 'phrase' | 'reject'; key: LearnAbout; to?: string | number; text?: string; result?: 'ok' | 'none' | 'error'; answer?: 'all' | 'chat' | 'no' | 'removed'; scope?: 'all' | 'chat'; ev?: LearnEvidence }
export interface LearnWaiting { chatId: string; id: string; key: LearnAbout; at: number }
/** GET /world/learned: the memory of a chat (with a chatId) or the rules for all chats and who waits (without). */
export interface WorldLearned {
  chatId: string
  on: boolean
  settings: { things: WorldThings; textMax: number; cast: WorldCastFreq }
  rules: LearnRule[]
  proposals: LearnProposal[]
  /** newest first */
  log: LearnLine[]
  /** names the player removed, newest first */
  remembered: string[]
  /** records the player keeps on purpose (pinned, written, brought back), newest first: the DM's examples (#428) */
  kept?: { id: string; kind: WorldKind; name: string }[]
  /** rules about the story also reach the reply model */
  writer?: boolean
  /** proposals waiting in any chat */
  waiting: LearnWaiting[]
  /** the words the levers add to the DM's input */
  note: string
  thresholds: { things: { min: number; share: number }; text: { min: number; share: number; cut: number }; cast: { min: number; share: number }; words: { min: number; share: number } }
  days: number
  /** the block of rules in words the DM reads: how many rules, how many characters of rule text; and the longest rule */
  limits: { rules: number; chars: number; text: number }
}
export async function loadLearned(chatId?: string): Promise<WorldLearned> {
  return j<WorldLearned>(`/world/learned${chatId ? `?chatId=${encodeURIComponent(chatId)}` : ''}`)
}
/** Bumped after every answer, so the open views read the memory again. */
export const useLearnedLive = create<{ stamp: number; /** the view an answer returned, shown at once while the next read is on its way */ last: WorldLearned | null }>(() => ({ stamp: 0, last: null }))
async function learnedPost(sub: string, body: Record<string, unknown>): Promise<WorldLearned> {
  const r = await j<WorldLearned>(`/world/learned/${sub}`, { method: 'POST', body: JSON.stringify(body) })
  useLearnedLive.setState({ stamp: Date.now(), last: r })
  return r
}
export const answerLearned = (chatId: string, id: string, answer: 'all' | 'chat' | 'no', confirm = false) => learnedPost('answer', { chatId, id, answer, ...(confirm ? { confirm: true } : {}) })
export const addLearnedRule = (chatId: string, scope: 'all' | 'chat', key: LearnAbout, to: string | number, confirm = false, about?: 'story') => learnedPost('rule', { chatId, scope, key, to, ...(confirm ? { confirm: true } : {}), ...(about ? { about } : {}) })
/** The small call that writes a rule in words (the build model): for a proposal waiting for its text, or `manual` for "Suggest a rule". The answer is the new view, or says why not. */
export async function phraseLearned(chatId: string, opts: { manual?: boolean; retry?: boolean } = {}): Promise<Partial<WorldLearned> & { phraseError?: string; phraseNone?: boolean; skipped?: string }> {
  const r = await j<Partial<WorldLearned> & { phraseError?: string; phraseNone?: boolean; skipped?: string }>('/world/learned/phrase', { method: 'POST', body: JSON.stringify({ chatId, ...opts }) })
  if (Array.isArray(r.rules)) useLearnedLive.setState({ stamp: Date.now(), last: r as WorldLearned })
  return r
}
export const removeLearnedRule = (chatId: string, id: string) => learnedPost('remove', { chatId, id })
export const editLearnedRule = (chatId: string, id: string, to: string | number) => learnedPost('edit', { chatId, id, to })
export const clearLearnedNames = (chatId: string) => learnedPost('clear', { chatId })
export const resetLearned = (chatId: string) => learnedPost('reset', { chatId })
