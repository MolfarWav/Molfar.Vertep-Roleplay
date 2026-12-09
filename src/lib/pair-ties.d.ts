export type PairTieType = 'spouse' | 'parent' | 'child' | 'sibling' | 'relative' | 'colleague' | 'boss' | 'subordinate' | 'rival' | 'other' | 'crush' | 'dating' | 'partner' | 'ex'
export interface PairTie { type: PairTieType; label?: string }
export const PAIR_RUNGS: readonly ['stranger', 'slight', 'acquaintance', 'penfriend', 'friend', 'close', 'confidant']
export const PAIR_TIE_TYPES: Readonly<Record<PairTieType, { inverse?: PairTieType; romance?: true }>>
export const PAIR_TIES_MAX: 4
export const PAIR_TIE_LABEL_CHARS: 40
export function pairIsRomance(type: string): boolean
export function pairCleanTies(raw: unknown): PairTie[]
export function pairMirrorTies(mine: unknown): PairTie[]
export function pairRungIndex(value: unknown): number
export function pairMirrorOnto(current: unknown, mine: unknown): PairTie[]
export const PAIR_RUNG_FEEL: readonly number[]
export const PAIR_COLD_FEEL: -10
export type PairFeelWord = 'cold' | 'cool' | 'neutral' | 'warm' | 'close'
export const PAIR_FEELS: readonly { id: PairFeelWord; feel: number }[]
export function pairFeelWord(feel: unknown): PairFeelWord | ''
export function pairStartState(rung: unknown, feel: unknown): { rung?: number; feel?: number; note: '' | 'cold' | 'floor' }
