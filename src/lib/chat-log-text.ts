/**
 * A chat log kept as plain text (an old campaign, a transcript from another app) read into messages (Molfar.Vertep#291).
 *
 * The shape it understands is `Name: what they said`, one message from the label to the next label; a line without a label
 * continues the message above it. A label may carry a time before it (`[12:30] Ada: ...`, `12:30 - Ada: ...`, `(12:30) Ada:`)
 * and may be bold (`**Ada:** ...`). A line is taken for a label only when the name appears often enough to be a speaker
 * (at least twice, or it is one of two names the text has), so a sentence like "Note: bring a lamp" inside a message does not
 * start a new one.
 *
 * When no two labels come back, a second one is tried: the name on its own line and the words below it, up to the next name
 * (see `readByNameLines`). Nothing here talks to the engine: the lines it returns are the public chat-line shape the importer already reads.
 */

export interface LogMessage {
  speaker: string
  text: string
}
export interface LogSpeaker {
  name: string
  count: number
}
export interface ParsedLog {
  messages: LogMessage[]
  speakers: LogSpeaker[]
}

/** The most text read (characters) and messages kept: a guard for a paste, not a limit anyone meets by writing. */
export const LOG_MAX_CHARS = 4_000_000
export const LOG_MAX_MESSAGES = 20_000

const STAMP = /^\s*(?:\[[^\]\n]{1,40}\]|\([^)\n]{1,40}\)|\d{1,2}:\d{2}(?::\d{2})?(?:\s?[AaPp][Mm])?\s*[-–—]?)\s*/
const LABEL = /^\s*(?:\*\*|__|\*|_)?([^\s:：\[\]*_#>][^:：\n*_]{0,38}?)(?:\*\*|__|\*|_)?\s*[:：]\s*(?:\*\*|__)?\s*(.*)$/

/** The line without the times in front of it. */
function unstamped(line: string): string {
  let s = line
  // at most two stamps in front ("[2024-01-02] [12:30] Ada: hi")
  for (let i = 0; i < 2; i++) {
    const m = STAMP.exec(s)
    if (!m || m[0].length === 0) break
    // a bracket that is the whole label ("[Ada]: hi" is read below) stays; only stamps with a digit go
    if (!/\d/.test(m[0])) break
    s = s.slice(m[0].length)
  }
  return s
}

/** A label, as {name, rest}, from one line; null when the line does not start with one. */
function labelOf(line: string): { name: string; rest: string } | null {
  const m = LABEL.exec(unstamped(line))
  if (!m) return null
  const name = m[1].replace(/\s+/g, ' ').trim()
  if (!name || name.length > 40) return null
  if (/https?$/i.test(name) || /^https?\b/i.test(name)) return null
  // a sentence is no name: more than four words, or it ends like one
  if (name.split(' ').length > 4 || /[.!?,;]$/.test(name)) return null
  // a bare number or time is no name either
  if (/^[\d\s:.,/-]+$/.test(name)) return null
  return { name, rest: m[2] ?? '' }
}

const BARE = /^\s*(\*\*|__|\*|_|)(\S(?:.*\S)?)\1\s*$/
const NAME = /^[\p{Lu}\p{Lt}\p{Lo}][\p{L}\p{M}\p{N} .'’ʼ`_-]{0,39}$/u
/** Headings a document repeats for every person or part of it. One of them among the "speakers" means a document, not a chat. */
const SECTION = /^(?:appearance|personality|background|backstory|history|description|notes?|summary|overview|question|answer|chorus|verse|зовнішність|характер|особистість|передісторія|історія|опис|примітки|нотатки|підсумок|питання|відповідь|приспів|куплет)$/i
/** How many lines (a title, a date) may stand above the first name. */
const LEAD_LINES = 3

/** The name a line holds and nothing else; null when it holds anything more, or reads like a sentence. */
function nameLineOf(line: string): string | null {
  if (line.length > 120) return null
  const m = BARE.exec(unstamped(line))
  if (!m) return null
  const name = m[2]!.replace(/\s+/g, ' ')
  if (!NAME.test(name) || /\.$/.test(name) || name.split(' ').length > 4) return null
  return name
}

/** What both shapes end with: the messages, and who speaks how often. One speaker alone is no conversation: nobody would answer. */
function logOf(messages: LogMessage[]): ParsedLog {
  const counts = new Map<string, LogSpeaker>()
  for (const m of messages) {
    const e = counts.get(m.speaker)
    if (e) e.count++
    else counts.set(m.speaker, { name: m.speaker, count: 1 })
  }
  const speakers = [...counts.values()].sort((a, b) => b.count - a.count)
  return speakers.length < 2 ? { messages: [], speakers: [] } : { messages, speakers }
}
const tidy = (text: string) => text.replace(/\n{3,}/g, '\n\n').trim()

/**
 * The second shape: a line that holds a name only, then what that person said, blank lines and all, up to the next name.
 * Any short line can look like a name, so a text is a chat only when at least two names come back, the first of them stands at
 * the top, and they are no headings. `at` = the line of the first name. A line right under a name is that person's words ("Yes"),
 * not a name. A person who speaks once is not told apart from a one-word paragraph, and stays in the message above.
 */
function readByNameLines(lines: string[]): { log: ParsedLog; at: number } | null {
  const names = lines.map(nameLineOf)
  const seen = new Map<string, { name: string; count: number; at: number }>()
  let underName = false
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i]!.trim()) continue
    const name = names[i]
    if (!name || underName) {
      underName = false
      continue
    }
    underName = true
    const e = seen.get(name.toLowerCase())
    if (e) e.count++
    else seen.set(name.toLowerCase(), { name, count: 1, at: i })
  }
  const speakers = new Map([...seen].filter(([, e]) => e.count >= 2))
  if (speakers.size < 2 || [...speakers.keys()].some((k) => SECTION.test(k))) return null
  const at = Math.min(...[...speakers.values()].map((e) => e.at))
  // a story opens with sentences, a log with a name or a title
  const lead = lines.slice(0, at).map((l) => l.trim()).filter(Boolean)
  if (lead.length > LEAD_LINES || lead.some((l) => /[.!?…,;]["'”’»)]*$/.test(l))) return null
  // a document that repeats two headings has a title of its own over each round of them; a chat has few such lines for its length
  const second = [...speakers.values()].map((e) => e.count).sort((a, b) => b - a)[1]!
  const titles = [...seen.values()].filter((e) => e.count < 2 && e.at > at).length
  if (titles >= Math.max(1, second - 1)) return null

  const messages: LogMessage[] = []
  let cur: LogMessage | null = null
  const flush = () => {
    if (cur && tidy(cur.text)) messages.push({ speaker: cur.speaker, text: tidy(cur.text) })
    cur = null
  }
  for (let i = at; i < lines.length; i++) {
    const who = names[i] ? speakers.get(names[i]!.toLowerCase()) : undefined
    if (who) {
      flush()
      if (messages.length >= LOG_MAX_MESSAGES) break
      cur = { speaker: who.name, text: '' }
    } else if (cur) cur.text += lines[i] + '\n'
  }
  flush()
  return { log: logOf(messages), at }
}

/** Read a plain-text chat log. An empty result (no messages) means the text has neither shape. */
export function parseChatLog(input: string): ParsedLog {
  const text = String(input ?? '').slice(0, LOG_MAX_CHARS).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')
  const lines = text.split('\n')
  const labelled = readByLabels(lines)
  if (labelled.sure) return labelled.log
  // no two labels come back: "Note: bring a lamp" in a log of the other shape looks like this too. The other shape wins only when it
  // starts the text and finds more messages
  const named = readByNameLines(lines)
  const other = !!named && (!labelled.log.messages.length || (named.at < labelled.at && named.log.messages.length > labelled.log.messages.length))
  return other ? named.log : labelled.log
}

/** The first shape, `Name: text`. `sure`: two labels or more come back, so nothing else is tried; `at` = the line of the first label. */
function readByLabels(lines: string[]): { log: ParsedLog; sure: boolean; at: number } {
  // first pass: how often each label starts a line (compared without case)
  const seen = new Map<string, { name: string; count: number }>()
  const labels: Array<{ name: string; rest: string } | null> = lines.map((l) => labelOf(l))
  for (const l of labels) {
    if (!l) continue
    const k = l.name.toLowerCase()
    const e = seen.get(k)
    if (e) e.count++
    else seen.set(k, { name: l.name, count: 1 })
  }
  // a speaker is a label that comes at least twice. With fewer than two such labels the text is short or lopsided: when it has
  // three labels at most they all count (a short exchange), more than that and the rare ones are taken for text ("Note: ...")
  const all = [...seen.values()]
  const frequent = all.filter((e) => e.count >= 2)
  const accepted = new Set((frequent.length >= 2 ? frequent : all.length <= 3 ? all : frequent).map((e) => e.name.toLowerCase()))
  const at = labels.findIndex((l) => l && accepted.has(l.name.toLowerCase()))

  const messages: LogMessage[] = []
  let cur: LogMessage | null = null
  const flush = () => {
    if (cur) {
      cur.text = tidy(cur.text)
      if (cur.text) messages.push(cur)
    }
    cur = null
  }
  for (let i = 0; i < lines.length; i++) {
    const l = labels[i]
    if (l && accepted.has(l.name.toLowerCase())) {
      flush()
      if (messages.length >= LOG_MAX_MESSAGES) break
      cur = { speaker: seen.get(l.name.toLowerCase())!.name, text: l.rest }
    } else if (cur) {
      cur.text += '\n' + lines[i]
    }
    // text before the first label has no speaker and is dropped
  }
  flush()
  const log = logOf(messages)
  return { log, sure: frequent.length >= 2 && log.messages.length > 0, at }
}

/** The public chat-line shape the importer reads (`POST /import/batch` `chats[].lines`): `me` is the player's speaker. */
export function toChatLines(messages: LogMessage[], me: string, now = Date.now()): Array<{ name: string; is_user: boolean; mes: string; send_date: string }> {
  const start = now - messages.length * 1000
  return messages.map((m, i) => ({
    name: m.speaker,
    is_user: m.speaker.toLowerCase() === me.toLowerCase(),
    mes: m.text,
    send_date: new Date(start + i * 1000).toISOString(),
  }))
}

/**
 * How many model calls the memory rebuild of an imported log will make: Litopys writes one chapter per closed scene, and
 * a chat with no Dashboard data is cut every `maxMessages` messages (Litopys `findScenes`); the last stretch stays open until
 * the chat goes on. Never less than 0.
 */
export function sceneCalls(messageCount: number, maxMessages = 40): number {
  const max = Math.max(10, Math.min(200, Math.round(maxMessages) || 40))
  return Math.max(0, Math.floor(messageCount / max))
}
