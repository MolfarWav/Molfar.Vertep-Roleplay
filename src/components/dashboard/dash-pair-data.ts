import type { DashView, Edge } from '@/lib/dashboard'
import type { MsgKey } from '@/lib/i18n'
import type { Mark } from './dash-common'
import { PAIR_RUNGS, PAIR_TIES_MAX, PAIR_TIE_TYPES, pairCleanTies, pairMirrorTies, pairRungIndex, type PairTie } from '@/lib/pair-ties.js'

export interface DashPair {
  id: string
  a: string
  b: string
  forward?: Edge
  reverse?: Edge
}

export function pairId(a: string, b: string): string {
  return JSON.stringify(a < b ? [a, b] : [b, a])
}

/** Everyone a pair may name: the Dashboard's people, then the World's named people who are not in the scene (#574). */
export function pairPeople(view: DashView): string[] {
  const known = new Set(view.order)
  return [...view.order, ...(view.world ?? []).filter((name) => !known.has(name))].filter((name) => name.trim().toLowerCase() !== 'user')
}

/** The ring of the map, 12 at most: people in the scene, then people who already have a pair, then the rest. */
export function mapPeople(people: readonly string[], present: readonly string[], pairs: readonly DashPair[] = []): string[] {
  const here = new Set(present)
  const tied = new Set(pairs.flatMap((pair) => [pair.a, pair.b]))
  const rank = (name: string) => (here.has(name) ? 0 : tied.has(name) ? 1 : 2)
  return [0, 1, 2].flatMap((level) => people.filter((name) => rank(name) === level)).slice(0, 12)
}

/** Group ordered edges into one pair and keep the words on their original side. */
export function dashPairs(people: readonly string[], edges: readonly Edge[]): DashPair[] {
  const known = new Set(people)
  const pairs = new Map<string, DashPair>()
  for (const edge of edges) {
    const { from, to } = edge
    if (from === to || !known.has(from) || !known.has(to)) continue
    const id = pairId(from, to)
    const pair = pairs.get(id) ?? { id, a: from, b: to }
    if (pair.a === from) pair.forward = edge
    else pair.reverse = edge
    pairs.set(id, pair)
  }
  return [...pairs.values()]
}

export function facePair(pair: DashPair, first: string): DashPair {
  return pair.b === first
    ? { id: pair.id, a: pair.b, b: pair.a, forward: pair.reverse, reverse: pair.forward }
    : pair
}

export const involves = (pair: DashPair, name: string) => pair.a === name || pair.b === name

export function rungKey(value: unknown): MsgKey {
  const rung = pairRungIndex(value)
  return rung < 0 ? 'dash.pair.levelPending' : `dash.pair.rung.${PAIR_RUNGS[rung]}`
}

export type PairWarmth = 'warm' | 'cold' | 'neutral' | 'mixed' | 'unknown'

/** A feeling this far from zero is warm or cold (the engine holds a pair under "acquaintance" from -10); between them it is neutral, so a pair that has only just met is not "warm". */
export const WARMTH_FROM = 10

export function edgeWarmth(edge?: Edge): PairWarmth {
  if (typeof edge?.feel !== 'number') return 'unknown'
  if (edge.feel <= -WARMTH_FROM) return 'cold'
  if (edge.feel >= WARMTH_FROM) return 'warm'
  return 'neutral'
}

export function pairWarmth(forward?: Edge, reverse?: Edge): PairWarmth {
  const first = edgeWarmth(forward)
  const second = edgeWarmth(reverse)
  if (first === 'cold' || second === 'cold') return first === 'warm' || second === 'warm' ? 'mixed' : 'cold'
  if (first === 'warm' || second === 'warm') return 'warm'
  return first === 'neutral' || second === 'neutral' ? 'neutral' : 'unknown'
}

/** The chip colour of one side's feeling: the same hues as the map lines (warm amber, cold sky, split pink). */
export const WARMTH_TONE: Record<PairWarmth, Mark> = { warm: 'warn', cold: 'info', mixed: 'body', neutral: 'neutral', unknown: 'neutral' }

/** The chip colour of a tie: family green, work blue, power orange, rivalry red, romance pink; an ex or a free label stays quiet. */
export const TIE_TONE: Record<string, Mark> = {
  spouse: 'good', parent: 'good', child: 'good', sibling: 'good', relative: 'good',
  colleague: 'info', boss: 'power', subordinate: 'power', rival: 'bad',
  crush: 'body', dating: 'body', partner: 'body', ex: 'neutral', other: 'neutral',
}

export function tieKey(tie: PairTie): MsgKey {
  return `dash.pair.tie.${tie.type}`
}

/**
 * What saving `ties` on one side does to the opposite side: a two-sided tie is one fact held on both sides (a parent here is a child there),
 * so the opposite side gets the mirrored ones and loses the two-sided ones this side no longer has. One-sided ties are left alone.
 * Returns the tie types as they would read on the opposite side.
 */
export function mirrorChange(ties: readonly PairTie[], opposite: readonly PairTie[] | undefined): { add: PairTie[]; remove: PairTie[] } {
  const want = pairMirrorTies(ties)
  const has = pairCleanTies(opposite).filter((tie) => PAIR_TIE_TYPES[tie.type].inverse)
  return {
    add: want.filter((tie) => !has.some((h) => h.type === tie.type)),
    remove: has.filter((tie) => !want.some((w) => w.type === tie.type)),
  }
}

/** Would saving `ties` overfill the opposite side? Its own one-sided ties and the mirrored ones must fit in four (the server refuses it otherwise). */
export function mirrorBlocked(ties: readonly PairTie[], opposite: readonly PairTie[] | undefined): boolean {
  const own = pairCleanTies(opposite).filter((tie) => !PAIR_TIE_TYPES[tie.type].inverse).length
  return pairMirrorTies(ties).length + own > PAIR_TIES_MAX
}
