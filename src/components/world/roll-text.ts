// A roll in words. Three kinds of code dice touch a reply, and each has its own name and icon everywhere (the mark under the
// reply, the tumbling dice, the log): the check of what the player's character did, the check of a step toward closeness, and
// the world breaking in by itself. `rollLine` is the short line, `rollFacts` says who rolled, why, what fell and what set its limits.
import type { MsgKey } from '@/lib/i18n'
import type { WorldDiceRoll } from '@/lib/world'
import { castLine } from './world-cast'
import type { T } from './world-summaries'

const BETTER = ['full', 'yes_but', 'no_but', 'miss']
const outcomeOf = (t: T, o: string | undefined) => (o ? t(`world.dice.out.${o}` as MsgKey) : '')
const statOf = (t: T, s: string) => t(`world.opt.diceStat.${s}` as MsgKey)
const kindOf = (t: T, kind: string | undefined) => (kind ? t(`world.kind.${kind}` as MsgKey) : '')

/** "By the action" leaves the stat to the model: where another stat gives another outcome, the best such outcome and its stats. */
export function otherOutcome(r: WorldDiceRoll): { outcome: string; stats: string[] } | null {
  const groups: Record<string, Set<string>> = {}
  for (const row of Object.values(r.by ?? {})) for (const [stat, o] of Object.entries(row)) if (o !== r.outcome) (groups[o] ??= new Set()).add(stat)
  const best = BETTER.find((o) => groups[o])
  return best ? { outcome: best, stats: [...groups[best]!] } : null
}

/** One roll as a short line: whose it is and what came of it. */
export function rollLine(t: T, r: WorldDiceRoll): string {
  if (r.kind === 'cast') return castLine(t, r)
  if (r.kind === 'secret') return t('world.secret.mark')
  if (r.kind === 'event') return t(r.stage === 'seed' ? 'world.lead.mark.seed' : 'world.lead.mark.land')
  if (r.kind === 'pace') return r.gated ? t('world.dice.pace', { outcome: t(`world.dice.pace.out.${r.outcome}` as MsgKey) }) : t('world.dice.pace.quiet')
  if (r.kind === 'life') {
    if (!r.gated) return t('world.dice.life.quiet')
    const line = t('world.dice.life', { tier: t(`world.dice.tier.${r.tier}` as MsgKey) })
    return r.was ? `${line} · ${t('world.dice.smaller', { was: t(`world.dice.tier.${r.was}` as MsgKey) })}` : line
  }
  if (r.mute) return t('world.dice.act', { what: t(`world.dice.mute.${r.mute}` as MsgKey) })
  if (!r.gated) return t('world.dice.act', { what: t('world.dice.quiet') })
  const other = r.stat === 'auto' ? otherOutcome(r) : null
  return [
    t('world.dice.act', { what: outcomeOf(t, r.outcome) }),
    other ? t('world.dice.other', { stats: other.stats.map((s) => statOf(t, s)).join(', '), outcome: outcomeOf(t, other.outcome) }) : '',
    r.price && r.outcome !== 'full' ? t(`world.dice.price.${r.price}` as MsgKey) : '',
  ].filter(Boolean).join(' · ')
}

/** The facts behind a roll, each a short sentence, in the order: who rolled, what fell, what it leaned on, what set its limits. */
export function rollFacts(t: T, r: WorldDiceRoll): string[] {
  if (r.kind === 'cast' || r.kind === 'secret' || r.kind === 'event') return []
  const kind = kindOf(t, r.scene)
  if (r.kind === 'life') {
    if (!r.gated) return []
    return [t('world.dice.why.life', { chance: r.chance }), typeof (r.d as unknown) === 'number' ? t('world.dice.why.d6', { n: r.d as unknown as number }) : ''].filter(Boolean)
  }
  const sum = () => {
    const rest = (r.total ?? 0) - (r.d1 ?? 0) - (r.d2 ?? 0)
    return t('world.dice.why.sum', { sum: `${r.d1} + ${r.d2}${rest ? ` ${rest > 0 ? '+' : '−'} ${Math.abs(rest)}` : ''} = ${r.total}` })
  }
  if (r.kind === 'pace') {
    if (!r.gated) return []
    return [t('world.dice.why.pace', { chance: r.chance }), sum(), r.who ? t('world.dice.why.ready', { who: r.who, n: r.value ?? 0 }) : ''].filter(Boolean)
  }
  if (r.mute) return kind ? [t('world.dice.why.scene', { kind })] : []
  if (!r.gated) return [t('world.dice.why.gate', { chance: r.chance })]
  return [
    r.from === 'player' ? t('world.dice.why.player', { odds: t(`world.pick.odds.${r.odds ?? 'even'}` as MsgKey) }) : t('world.dice.why.code', { chance: r.chance }),
    sum(),
    r.stat !== 'auto' ? t('world.dice.why.stat', { stat: statOf(t, r.stat), who: r.who || '…' }) : otherOutcome(r) ? t('world.dice.why.auto') : '',
    r.price ? t(`world.dice.why.price.${r.priceWhy ?? 'scene'}` as MsgKey, { price: t(`world.dice.price.${r.price}` as MsgKey), kind: kind || t('world.dice.why.noKind') }) : kind ? t('world.dice.why.scene', { kind }) : '',
    r.floor ? t('world.dice.why.floor') : r.run ? t('world.dice.why.run', { n: r.run }) : '',
  ].filter(Boolean)
}
