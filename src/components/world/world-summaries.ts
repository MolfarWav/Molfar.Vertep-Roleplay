// The strings of the World DM panel that say what is set: the value chips of the task cards and the summaries of the
// folds. Pure: the caller passes `t` (the app's, or a bound one in tests) and plain values.

import type { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import type { WorldDiceMode, WorldDiceStat, WorldDiceTilt, WorldDiceWhen } from '@/lib/world'

export type T = ReturnType<typeof useT>

/** "every 3 replies" and "next in 2" or "due now": the schedule card's chips. */
export function scheduleChips(t: T, v: { everyN: number; dueIn: number }): string[] {
  return [t('world.chip.every', { n: v.everyN }), v.dueIn > 0 ? t('world.chip.next', { n: v.dueIn }) : t('world.chip.dueNow')]
}

/** "records every 5" (0 = together with the run) and "800 characters": the writes card's chips. */
export function writesChips(t: T, v: { recordsEveryN: number; textMax: number }): string[] {
  return [
    v.recordsEveryN > 0 ? t('world.chip.recEvery', { n: v.recordsEveryN }) : t('world.chip.recWithRun'),
    t('world.chip.chars', { n: v.textMax }),
  ]
}

/** The line about an event that waits: it stood back for a [[stage direction]], or the next reply sets it up, brings it, or just carries it. */
export function eventLineKey(v: { eventStage?: 'seed' | 'land'; eventWaited?: boolean }): MsgKey {
  return v.eventWaited ? 'world.eventWaited' : v.eventStage === 'seed' ? 'world.eventSeed' : v.eventStage === 'land' ? 'world.eventLand' : 'world.eventWaiting'
}

/** "events on" or "events off", then "dice: Hint" when the dice are known: the adds-to-the-story card's chips. */
export function addsChips(t: T, v: { insert: boolean; dice?: WorldDiceMode; pause?: number; life?: number }): string[] {
  const out = [v.insert ? t('world.chip.eventsOn') : t('world.chip.eventsOff')]
  if (v.pause && v.pause > 0) out.push(t('world.chip.pause', { n: v.pause }))
  if (v.life && v.life > 0) out.push(t('world.chip.life', { n: v.life }))
  if (v.dice) out.push(t('world.chip.dice', { mode: t(`world.opt.dice.${v.dice}` as MsgKey) }))
  return out
}

/** The Limits fold, closed: "800 characters · 8 changes per run". */
export function limitsSummary(t: T, v: { textMax: number; changesMax: number }): string {
  return t('world.fold.limitsSum', { chars: v.textMax, n: v.changesMax })
}

/** The action check's tile: "Off", or "Hint · in tense scenes". */
export function checkSummary(t: T, v: { mode: WorldDiceMode; when?: WorldDiceWhen }): string {
  const mode = t(`world.opt.dice.${v.mode}` as MsgKey)
  return v.mode === 'off' || !v.when ? mode : `${mode} · ${t(`world.opt.diceWhen.${v.when}` as MsgKey)}`
}

/** The Dice details fold, closed: "By the action · Even · 30% of replies · closeness 10%". */
export function diceSummary(t: T, v: { stat: WorldDiceStat; tilt: WorldDiceTilt; chance: number; pace: number }): string {
  return t('world.fold.diceSum', {
    stat: t(`world.opt.diceStat.${v.stat}` as MsgKey),
    tilt: t(`world.opt.diceTilt.${v.tilt}` as MsgKey),
    chance: v.chance,
    pace: v.pace,
  })
}

/** The Recent rolls fold, closed: "Last: 9, clean · 10 shown", or "No rolls yet" with no roll. */
export function rollsSummary(t: T, v: { last: string | null; n: number }): string {
  if (!v.last) return t('world.fold.rollsNone')
  return t('world.fold.rollsSum', { last: v.last, n: v.n })
}
