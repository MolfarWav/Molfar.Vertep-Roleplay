// Meanwhile (plugins/meanwhile, #449) as the app sees it: the pass after a reply and the state the World DM sheet's card reads.
// An app without the plugin answers 404; everything here then stays silent.

import { useEffect } from 'react'
import { create } from 'zustand'
import { ApiError, j } from './engine'

export type MeanwhileSpoilers = 'none' | 'hints' | 'all'
export type MeanwhileModelFrom = 'meanwhile' | 'helper' | 'world' | 'sensor' | 'litopys' | 'chat' | 'default' | 'none'

export interface MeanwhileConfig {
  enabled: boolean
  model: string
  k: number
  clockHours: number
  minReplies: number
  spoilers: MeanwhileSpoilers
  offCards: string[]
  /** S3: people pass on what they heard (default on; missing from an older plugin) */
  rumours?: boolean
  /** a rumour may be told to a whole group or everybody at a place; missing from an older plugin */
  rumourCircles?: boolean
  /** #675: what an event changes is counted by the World DM and the Dashboard (default on; missing from an older plugin) */
  effects?: boolean
  /** #675: a pass may move one step of one absent person's own plan (default on; missing from an older plugin) */
  plans?: boolean
  /** #675: two absent people at one place may meet (default on; missing from an older plugin) */
  meetings?: boolean
  /** #675: agreements with a date are noticed and told by the Dashboard (default on; missing from an older plugin) */
  agreements?: boolean
  /** how often news from off screen may come into the scene (missing from an older plugin) */
  news?: MeanwhilePace
  /** news waits for the player's yes */
  newsAsk?: boolean
}

export type MeanwhilePace = 'never' | 'rare' | 'usual'
/** How a piece of news reaches the player: a witness here, somebody here who heard, a mark at the place, a message, talk around; `letter` is the World DM's. */
export type NewsWay = 'witness' | 'hearsay' | 'murmur' | 'trace' | 'word' | 'talk' | 'letter'
/** Where a piece of news stands: on its way, waits for a yes, told, a secret, not picked yet, or past its time. */
export type NewsStatus = 'way' | 'wait' | 'told' | 'secret' | 'draft' | 'gone'
export type NewsMark = 'pull' | 'fade' | 'yes'

/** The news fields an event and a rumour share. */
export interface MeanwhileNews {
  news?: NewsStatus
  /** what the player asked for by hand */
  mark?: NewsMark
  told?: { way: NewsWay; by: string }
}

export interface MeanwhileNewsItem {
  ref: string
  kind: 'event' | 'rumour'
  way: NewsWay
  by?: string
  about?: string[]
  text?: string
}

/** What the next reply would carry, or why it carries nothing. */
export interface MeanwhileComing {
  item?: MeanwhileNewsItem
  hold?: 'off' | 'part' | 'skip' | 'nothing' | 'scene' | 'ask' | 'gap' | 'roll'
  why?: 'pulled' | 'approved' | 'retry' | 'asked' | 'roll'
  try?: number
  got?: number
  need?: number
  /** replies left before the next piece */
  left?: number
  scene?: string
}

/** A reply that told a piece of news: `key` is `<message id>#<swipe>`. */
export interface MeanwhileReplyMark {
  key: string
  ref: string
  kind: 'event' | 'rumour'
  way: NewsWay
  by: string
  text: string
  when: string
  where: string
}

export interface MeanwhileNewsLog {
  at: number
  kind: 'offer' | 'held' | 'told' | 'no' | 'pull' | 'fade' | 'yes' | 'back' | 'drop' | 'restore'
  ref: string
  way?: NewsWay
  why?: string
  try?: number
  got?: number
  need?: number
  by?: string
  about?: string[]
}

/** What an event changed, with names. `done`: counted yet or not (absent when nothing counts it). */
export interface MeanwhileEffect {
  type: 'front_clock' | 'relation' | 'item_moved' | 'npc_moved' | 'injury_healed' | 'mood' | 'plan' | string
  who?: string
  a?: string
  b?: string
  change?: 'closer' | 'cooler' | 'break'
  to?: string
  item?: string
  front?: string
  outcome?: 'done' | 'snag'
  next?: string
  mood?: string
  done?: boolean
}

/** Whose own plan a pass moved and what the roll said. No name under "Nothing", the plan's words only under "Everything". */
export interface MeanwhilePlanLog {
  who?: string
  got: number
  need: number
  outcome: 'done' | 'snag' | 'wait'
  /** the model wrote the step (always true for "wait": there is nothing to write) */
  written: boolean
  text?: string
}

/** Two absent people at one place and what the roll said. No names under "Nothing". */
export interface MeanwhileMeetLog {
  a?: string
  b?: string
  place?: string
  got: number
  need: number
  met: boolean
  /** the model wrote the meeting (always true when they missed each other) */
  written: boolean
}

/** An event as the panel may see it: `none` has no names, `hints` no text, `all` everything. */
export interface MeanwhileEvent extends MeanwhileNews {
  id: string
  visibility: 'secret' | 'local' | 'public'
  status: string
  who?: string[]
  where?: string
  when?: string
  what?: string
  witnesses?: string[]
  effects?: MeanwhileEffect[]
  /** a chain of events: which step this is, of how many */
  step?: number
  steps?: number
}

export type RumourTruth = 'true' | 'twisted' | 'false'

/** One roll of a pass (S3): the dice and what they decided. `who` is a name and is absent under "Nothing". */
export interface RumourRoll {
  kind: 'spread' | 'circle' | 'twist' | 'birth' | 'truth' | string
  rumour?: string
  who?: string
  /** the group or place that is told; absent under "Nothing" */
  circle?: string
  need: number
  got: number
  hit: boolean
  none?: boolean
  truth?: RumourTruth
}

/** What a pass did to the rumours: every roll with its number, a birth, hops, and what was left out. */
export interface MeanwhileRumourLog {
  rolls: RumourRoll[]
  born?: string
  hops?: number
  notes?: string[]
}

export interface RumourCarrier {
  who: string
  from: string
  text: string
  truth: RumourTruth
  /** the group or place whose talk they heard it in */
  via?: string
}

/** A group or a place that talks of a rumour, under "Everything": who told it there, its version, who has heard it there. */
export interface RumourTalk {
  name: string
  from: string
  text: string
  truth: RumourTruth
  who: string[]
}

/** A rumour as the panel may see it: hints give who it is about and how many heard it, `all` also the words, the truth and the carriers. */
export interface MeanwhileRumour extends MeanwhileNews {
  id: string
  status: 'active' | 'faded'
  about: string
  aboutId: string
  heard: number
  text?: string
  truth?: RumourTruth
  source?: string
  carriers?: RumourCarrier[]
  /** the groups and places that talk of it, by name */
  circles?: string[]
  talk?: RumourTalk[]
}

export interface MeanwhileLogEntry {
  at: number
  reason: 'scene' | 'clock' | 'manual' | string
  model: string
  ms: number
  offered: number
  kept: number
  dropped: string[]
  /** People left out because their names look like the player's character. */
  doubles?: string[]
  /** the same people as registry ids, for "This is somebody else" */
  doubleIds?: string[]
  events?: { id: string; who?: string[]; visibility: string }[]
  usage?: { input: number; output: number; cost: number }
  retried?: boolean
  error?: string
  /** the reply the pass read was swiped or deleted: its events went, the line stays */
  undone?: boolean
  rumours?: MeanwhileRumourLog
  plan?: MeanwhilePlanLog
  meet?: MeanwhileMeetLog
}

export interface MeanwhileState {
  config: MeanwhileConfig
  model: { model: string; from: MeanwhileModelFrom }
  due: { due: boolean; reason: string; replies: number; spanMinutes: number }
  events: MeanwhileEvent[]
  /** how many groups and places a rumour can go round in this chat; missing while that is off */
  circles?: { groups: number; places: number }
  /** S3: [] under "Nothing"; missing from an older plugin */
  rumours?: MeanwhileRumour[]
  /** the Dashboard's Own plans are on: without them there is no plan to move */
  ownPlans?: boolean
  /** how many agreements wait for their time (the Dashboard keeps them) */
  agreements?: number
  log: MeanwhileLogEntry[]
  usage: { input: number; output: number; cost: number; runs: number }
  /** the queue of news; missing from an older plugin */
  coming?: MeanwhileComing
  marks?: MeanwhileReplyMark[]
  /** absent people and the place an event or a scene left them at */
  where?: { who: string; place: string }[]
  newsLog?: MeanwhileNewsLog[]
  /** events the player took out of the story: they can come back */
  removed?: { id: string; who?: string[] }[]
}

export interface MeanwhileRun {
  ok: boolean
  kept?: number
  offered?: number
  dropped?: number
  reason?: string
  message?: string
  error?: string
}

/** `stamp` goes up when a pass finished; `chats` holds the newest read of each chat (null: no plugin), shared by every place that shows it. */
export const useMeanwhileLive = create<{ stamp: number; chats: Record<string, MeanwhileState | null> }>(() => ({ stamp: 0, chats: {} }))

export async function loadMeanwhile(chatId: string): Promise<MeanwhileState | null> {
  try {
    return await j<MeanwhileState>(`/meanwhile/state?chatId=${encodeURIComponent(chatId)}`)
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

/** Show a changed setting at once; the read after the save has the last word. */
export function showMeanwhileConfig(chatId: string, patch: Partial<MeanwhileConfig>): void {
  useMeanwhileLive.setState((s) => {
    const state = s.chats[chatId]
    return state ? { chats: { ...s.chats, [chatId]: { ...state, config: { ...state.config, ...patch } } } } : s
  })
}

const reading = new Map<string, Promise<void>>()

/** Read a chat's state into the store. Several places asking at once share one read; `fresh` reads again after a change. */
export function refreshMeanwhile(chatId: string, fresh = false): Promise<void> {
  const known = reading.get(chatId)
  if (known && !fresh) return known
  const mine = loadMeanwhile(chatId)
    .catch(() => useMeanwhileLive.getState().chats[chatId] ?? null)
    .then((state) => {
      // a newer read is under way: it has the last word
      if (reading.get(chatId) !== mine) return
      reading.delete(chatId)
      useMeanwhileLive.setState((s) => ({ chats: { ...s.chats, [chatId]: state } }))
    })
  reading.set(chatId, mine)
  return mine
}

/** The chat's state for a component: undefined while it is read, null in an app without the plugin. */
export function useMeanwhile(chatId: string): MeanwhileState | null | undefined {
  useEffect(() => { if (chatId) void refreshMeanwhile(chatId) }, [chatId])
  return useMeanwhileLive((s) => s.chats[chatId])
}

/** A piece of news that is on its way into the scene, or waits for a yes. */
export function newsComing(state: MeanwhileState | null | undefined): MeanwhileNewsItem | null {
  const c = state?.config.enabled ? state.coming : undefined
  return c?.item && c.hold !== 'off' ? c.item : null
}

/** The part of it worth a mark: it goes into the next reply, or waits for the player. One that only stands in line has none. */
export const newsDue = (state: MeanwhileState | null | undefined): MeanwhileNewsItem | null => (!state?.coming?.hold || state.coming.hold === 'ask' ? newsComing(state) : null)

export type MeanwhileAct = NewsMark | 'back' | 'drop' | 'restore' | 'without' | 'apart'

/** The player's say about one piece of news; the state is read again after it. False when it is no longer there. */
export async function actMeanwhile(chatId: string, act: MeanwhileAct, what: { ref?: string; key?: string; id?: string }): Promise<boolean> {
  const r = await j<{ ok: boolean }>('/meanwhile/act', { method: 'POST', body: JSON.stringify({ chatId, do: act, ...what }) })
  await refreshMeanwhile(chatId, true)
  return r.ok
}

let enabledCache: { on: boolean; at: number } | null = null
const CACHE_MS = 10 * 60 * 1000

export async function saveMeanwhileConfig(patch: Partial<MeanwhileConfig>): Promise<MeanwhileConfig> {
  const r = await j<{ config: MeanwhileConfig }>('/meanwhile/config', { method: 'PUT', body: JSON.stringify(patch) })
  enabledCache = { on: r.config.enabled, at: Date.now() }
  return r.config
}

export async function runMeanwhile(chatId: string, force = false): Promise<MeanwhileRun> {
  try {
    const r = await j<MeanwhileRun>('/meanwhile/run', { method: 'POST', body: JSON.stringify({ chatId, ...(force ? { force } : {}) }) })
    if (r.ok) useMeanwhileLive.setState((s) => ({ stamp: s.stamp + 1 }))
    return r
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return { ok: false, reason: 'no-plugin' }
    return { ok: false, reason: 'error', message: String((e as Error)?.message ?? e) }
  }
}

const running = new Set<string>()

/** Whether Meanwhile is on, remembered ten minutes (and at once when the card changes it): a screen that would only read it asks here first. */
export async function meanwhileEnabled(): Promise<boolean> {
  if (!enabledCache || Date.now() - enabledCache.at > CACHE_MS) {
    try {
      const r = await j<{ config: MeanwhileConfig }>('/meanwhile/config')
      enabledCache = { on: r.config.enabled, at: Date.now() }
    } catch {
      enabledCache = { on: false, at: Date.now() }
    }
  }
  return enabledCache.on
}

const sameName = (a: string, b: string): boolean => {
  const x = a.trim().toLowerCase()
  const y = b.trim().toLowerCase()
  return !!x && !!y && (x === y || x.split(/\s+/)[0] === y.split(/\s+/)[0])
}

/**
 * The events that happened to one character, newest first, as the spoiler setting let them through. Under "Nothing" an event has no
 * names, so none can be given to a character.
 */
export function awayEvents(events: MeanwhileEvent[], name: string): MeanwhileEvent[] {
  return events.filter((e) => (e.who ?? []).some((w) => sameName(w, name)))
}

/**
 * The pass after a reply. The plugin costs a call even when it answers "off", so the switch is remembered here (ten minutes, and at
 * once when the card changes it) and a chat with the switch off makes no call at all. One pass at a time per chat.
 */
export async function triggerMeanwhile(chatId: string, busy: () => boolean): Promise<void> {
  if (busy() || running.has(chatId)) return
  // taken before the first await, or two replies in a row would both pass the check
  running.add(chatId)
  try {
    if (!(await meanwhileEnabled())) return
    await runMeanwhile(chatId)
    // also when no pass was due: the reply may have told the news
    await refreshMeanwhile(chatId, true)
  } finally {
    running.delete(chatId)
  }
}

/** For tests: forget the remembered switch. */
export function resetMeanwhileCache(): void {
  enabledCache = null
  running.clear()
  reading.clear()
}
