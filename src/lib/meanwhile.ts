// Meanwhile (plugins/meanwhile, #449) as the app sees it: the pass after a reply and the state the World DM sheet's card reads.
// An app without the plugin answers 404; everything here then stays silent.

import { create } from 'zustand'
import { ApiError, j } from './engine'

export type MeanwhileSpoilers = 'none' | 'hints' | 'all'
export type MeanwhileModelFrom = 'meanwhile' | 'world' | 'sensor' | 'litopys' | 'chat' | 'default' | 'none'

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
  /** #675: what an event changes is counted by the World DM and the Dashboard (default on; missing from an older plugin) */
  effects?: boolean
  /** #675: a pass may move one step of one absent person's own plan (default on; missing from an older plugin) */
  plans?: boolean
  /** #675: two absent people at one place may meet (default on; missing from an older plugin) */
  meetings?: boolean
  /** #675: agreements with a date are noticed and told by the Dashboard (default on; missing from an older plugin) */
  agreements?: boolean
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
export interface MeanwhileEvent {
  id: string
  visibility: 'secret' | 'local' | 'public'
  status: string
  who?: string[]
  where?: string
  when?: string
  what?: string
  witnesses?: string[]
  effects?: MeanwhileEffect[]
}

export type RumourTruth = 'true' | 'twisted' | 'false'

/** One roll of a pass (S3): the dice and what they decided. `who` is a name and is absent under "Nothing". */
export interface RumourRoll {
  kind: 'spread' | 'twist' | 'birth' | 'truth' | string
  rumour?: string
  who?: string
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
}

/** A rumour as the panel may see it: hints give who it is about and how many heard it, `all` also the words, the truth and the carriers. */
export interface MeanwhileRumour {
  id: string
  status: 'active' | 'faded'
  about: string
  aboutId: string
  heard: number
  text?: string
  truth?: RumourTruth
  source?: string
  carriers?: RumourCarrier[]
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
  /** S3: [] under "Nothing"; missing from an older plugin */
  rumours?: MeanwhileRumour[]
  /** the Dashboard's Own plans are on: without them there is no plan to move */
  ownPlans?: boolean
  /** how many agreements wait for their time (the Dashboard keeps them) */
  agreements?: number
  log: MeanwhileLogEntry[]
  usage: { input: number; output: number; cost: number; runs: number }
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

/** Bumped when a pass finished: an open card reads again. */
export const useMeanwhileLive = create<{ stamp: number }>(() => ({ stamp: 0 }))

export async function loadMeanwhile(chatId: string): Promise<MeanwhileState | null> {
  try {
    return await j<MeanwhileState>(`/meanwhile/state?chatId=${encodeURIComponent(chatId)}`)
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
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
  } finally {
    running.delete(chatId)
  }
}

/** For tests: forget the remembered switch. */
export function resetMeanwhileCache(): void {
  enabledCache = null
  running.clear()
}
