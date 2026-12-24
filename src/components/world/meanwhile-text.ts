// The words of "Meanwhile" (#449): an event, what it changed, a rumour, a pass of the log, and where a piece of news stands on its way
// into the scene. Pure functions, so the window, the Dashboard's block and the tests say the same.
// The events are what the story's people did; the player's character does not know them until the news is told. Under "Nothing" and
// "Hints" the text stays hidden.
import type { useT } from '@/hooks/use-t'
import type { MsgKey } from '@/lib/i18n'
import type { MeanwhileComing, MeanwhileEffect, MeanwhileEvent, MeanwhileLogEntry, MeanwhileMeetLog, MeanwhileNewsItem, MeanwhileNewsLog, MeanwhilePlanLog, MeanwhileRumour, MeanwhileRumourLog, MeanwhileSpoilers, MeanwhileState, NewsWay, RumourTalk } from '@/lib/meanwhile'

type T = ReturnType<typeof useT>

/** One event as the panel's spoiler setting allows: who, where and when always; the text only under "Everything". */
export function eventLine(t: T, e: MeanwhileEvent): string {
  const vis = t(`world.mw.vis.${e.visibility}` as MsgKey)
  if (e.what) return `${e.what} (${[...(e.who ?? []), e.where, e.when].filter(Boolean).join(', ')}) · ${vis}`
  if (!e.who) return t('world.mw.event.none', { vis })
  return t('world.mw.event.hint', { who: e.who.join(', '), where: [e.where, e.when].filter(Boolean).join(', ') || '…', vis })
}

/** One thing an event changed, in words, and whether it was counted already. "" for a kind this app does not know. */
export function effectLine(t: T, f: MeanwhileEffect): string {
  const said = f.type === 'front_clock' ? t('world.mw.fx.front', { front: f.front ?? '' })
    : f.type === 'relation' && f.change ? t(`world.mw.fx.${f.change}` as MsgKey, { a: f.a ?? '', b: f.b ?? '' })
    : f.type === 'npc_moved' ? t('world.mw.fx.moved', { who: f.who ?? '', to: f.to ?? '' })
    : f.type === 'injury_healed' ? t('world.mw.fx.healed', { who: f.who ?? '' })
    : f.type === 'mood' ? t('world.mw.fx.mood', { who: f.who ?? '', mood: f.mood ?? '' })
    : f.type === 'item_moved' ? t('world.mw.fx.item', { item: f.item ?? '', to: f.to ?? '' })
    : f.type === 'plan' ? t(f.outcome === 'snag' ? 'world.mw.fx.planSnag' : 'world.mw.fx.plan', { who: f.who ?? '' }) + (f.next ? ` ${t('world.mw.fx.next', { next: f.next })}` : '')
    : ''
  return said && f.done === false ? `${said} · ${t('world.mw.fx.waiting')}` : said
}

/** The own plan a pass picked: who, the roll and how it went. */
export function planLogLine(t: T, p: MeanwhilePlanLog): string {
  const how = t(`world.mw.pl.${p.outcome}` as MsgKey)
  const line = p.who ? t('world.mw.pl.line', { who: p.who, got: p.got, how }) : t('world.mw.pl.lineNoName', { got: p.got, how })
  return [line, p.text ? `(${p.text})` : '', p.written ? '' : t('world.mw.pl.missing')].filter(Boolean).join(' ')
}

/** Two absent people at one place: who, the roll and whether they met. */
export function meetLogLine(t: T, m: MeanwhileMeetLog): string {
  const how = t(m.met ? 'world.mw.meet.met' : 'world.mw.meet.missed', { need: m.need })
  const line = m.a && m.b ? t('world.mw.meet.line', { a: m.a, b: m.b, place: m.place ?? '', got: m.got, how }) : t('world.mw.meet.lineNoName', { got: m.got, how })
  return m.written ? line : `${line} ${t('world.mw.meet.missing')}`
}

/** The rolls of one pass as a short sentence: "Rumours: spread Ada 12/45 hit, twist 50/30 miss, born r1". Under "Everything" every roll and what was left out; else the first four. */
export function rumourLogLine(t: T, r: MeanwhileRumourLog, spoilers: MeanwhileSpoilers = 'hints'): string {
  const all = spoilers === 'all'
  const rolls = r.rolls.filter((o) => o.kind !== 'truth' || o.truth)
  const shown = all ? rolls : rolls.slice(0, 4)
  const parts = shown.map((o) => {
    const kind = t(`world.mw.rl.${o.kind}` as MsgKey)
    if (o.kind === 'truth') return t('world.mw.rl.truth', { word: t(`world.mw.rumour.truth.${o.truth}` as MsgKey), got: o.got })
    const base = `${kind}${o.who ? ` ${o.who}` : ''}${o.circle ? `${o.who ? ' →' : ''} ${o.circle}` : ''} ${o.got}/${o.need} ${t(o.hit ? 'world.mw.rl.hit' : 'world.mw.rl.miss')}`
    return o.none ? `${base} (${t('world.mw.rl.nobody')})` : base
  })
  if (shown.length < rolls.length) parts.push(t('world.mw.rl.more', { n: rolls.length - shown.length }))
  if (r.born) parts.push(t('world.mw.rl.born', { id: r.born }))
  if (!parts.length && !r.notes?.length) return ''
  const line = t('world.mw.rl.line', { rolls: parts.join(', ') })
  return all && r.notes?.length ? `${line} ${t('world.mw.rl.notes', { notes: r.notes.join('; ') })}` : line
}

/** One pass of the log: why it ran, how many events the model offered and the rules kept, why the rest went, or the error. With `spoilers` the rumour rolls follow. */
export function logLine(t: T, l: MeanwhileLogEntry, spoilers?: MeanwhileSpoilers): string {
  const why = t(`world.mw.reason.${l.reason}` as MsgKey)
  if (l.error) return t('world.mw.log.failed', { why, error: l.error })
  const base = t('world.mw.log.line', { why, kept: l.kept, offered: l.offered })
  const line = l.dropped.length ? `${base} ${t('world.mw.log.dropped', { reasons: l.dropped.join('; ') })}` : base
  const told = l.doubles?.length ? `${line} ${t('world.mw.log.doubles', { names: l.doubles.join(', ') })}` : line
  const undone = l.undone ? `${told} ${t('world.mw.log.undone')}` : told
  const rum = spoilers && l.rumours ? rumourLogLine(t, l.rumours, spoilers) : ''
  const own = spoilers && l.plan ? planLogLine(t, l.plan) : ''
  const met = spoilers && l.meet ? meetLogLine(t, l.meet) : ''
  return [undone, own, met, rum].filter(Boolean).join(' ')
}

/** The closed fold's summary: how many go round and how many heard, "None yet", or "Off" when the switch is off. */
export function rumoursSummary(t: T, rumours: MeanwhileRumour[], on: boolean): string {
  if (!on) return t('world.mw.rumours.off')
  const live = rumours.filter((r) => r.status === 'active')
  if (!live.length) return t('world.mw.rumours.none')
  return t('world.mw.rumours.summary', { n: live.length, m: live.reduce((a, r) => a + r.heard, 0) })
}

/** The first line of a rumour row: the words under "Everything", else who it is about and how many heard it. */
export function rumourLine(t: T, r: MeanwhileRumour): string {
  if (r.text) return r.text
  return r.about ? t('world.mw.rumour.hint', { about: r.about, n: r.heard }) : t('world.mw.rumour.hintNoName', { n: r.heard })
}

/** One carrier under "Everything": who told whom, and the version they heard. A version that is the words above is not said again. */
export function carrierLine(t: T, c: { who: string; from: string; text: string }, said?: string): string {
  if (c.text === said) return c.from ? t('world.mw.rumour.carrierSame', { from: c.from, who: c.who }) : c.who
  return c.from ? t('world.mw.rumour.carrier', { from: c.from, who: c.who, text: c.text }) : t('world.mw.rumour.carrier0', { who: c.who, text: c.text })
}

/** A group or a place that talks of it: who told it there, its version when it is another one, and who has heard it there. */
export function talkLine(t: T, x: RumourTalk, said?: string): string {
  const head = t('mw.talk.line', { from: x.from, name: x.name }) + (x.text === said ? '' : `: ${x.text}`)
  return x.who.length ? `${head} ${t('mw.talk.who', { who: x.who.join(', ') })}` : head
}

/** What the next pass waits for, in words. */
export function dueText(t: T, due: MeanwhileState['due'], hours: number): string {
  if (due.reason === 'clock') return t('world.mw.due.clock', { span: Math.max(1, Math.round(due.spanMinutes / 60)) })
  if (due.reason === 'few') return t('world.mw.due.few', { n: due.replies })
  if (due.reason === 'quiet') return t('world.mw.due.quiet', { h: hours })
  return t(`world.mw.due.${due.reason}` as MsgKey)
}

/** How a piece of news travels: "through a witness: Ada". */
export function wayText(t: T, x: { way: NewsWay; by?: string }): string {
  const way = t(`mw.way.${x.way}` as MsgKey)
  return x.by ? `${way}: ${x.by}` : way
}

/** What a piece of news is called: its words under "Everything", who it is about under "Hints", else only that there is one. */
export function newsTitle(t: T, x: MeanwhileNewsItem): string {
  if (x.text) return x.text
  if (x.about?.length) return t(x.kind === 'rumour' ? 'mw.news.rumour' : 'mw.news.about', { who: x.about.join(', ') })
  return t('mw.news.some')
}

/** What the next reply does with the news, or why it carries none. */
export function comingText(t: T, c: MeanwhileComing): string {
  const way = c.item ? wayText(t, c.item) : ''
  if (c.hold === 'ask') return t('mw.hold.ask', { way })
  if (c.hold === 'gap') return t('mw.hold.gap', { n: c.left ?? 1, way })
  if (c.hold === 'roll') return t('mw.hold.roll', { got: c.got ?? 0, need: c.need ?? 0 })
  if (c.hold === 'scene') return t(c.scene === 'combat' ? 'mw.hold.combat' : 'mw.hold.explicit')
  if (c.hold) return t(`mw.hold.${c.hold}` as MsgKey)
  if (c.why === 'pulled') return t('mw.next.pulled', { way })
  if (c.why === 'approved') return t('mw.next.approved', { way })
  return t('mw.next.way', { way, n: c.try ?? 1 })
}

/** One line of the queue in the log: what happened to a piece of news, why, how it went and the dice. */
export function newsLogLine(t: T, l: MeanwhileNewsLog): string {
  const head = t(`mw.log.${l.kind}` as MsgKey) + (l.about?.length ? `: ${l.about.join(', ')}` : '') + '.'
  const why = l.kind === 'held' ? t(l.why === 'combat' ? 'mw.log.why.combat' : l.why === 'explicit' ? 'mw.log.why.explicit' : 'mw.log.why.dice')
    : l.kind === 'offer' && l.why ? t(`mw.log.why.${l.why}` as MsgKey) : ''
  const way = l.way ? wayText(t, { way: l.way, by: l.by }) : ''
  return [
    head,
    why,
    way && way[0]!.toUpperCase() + way.slice(1) + '.',
    l.need ? t('mw.log.dice', { got: l.got ?? 0, need: l.need }) : '',
    l.kind === 'offer' && l.try ? t('mw.log.try', { n: l.try }) : '',
  ].filter(Boolean).join(' ')
}
