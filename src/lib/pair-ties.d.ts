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
