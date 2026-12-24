// A character JanitorAI sent to the engine's import address (engine src/card-catch.ts, GET /card-catch): the chat
// prompt of a fresh chat, turned back into a card. The site's own API-proxy setting does the sending, so only
// characters whose author allows proxies ever arrive. Pure: the window shows the result and the user corrects it.
//
// The prompt's layout is not documented by the site. Seen on 2026-12-24: one system message with <Name's Persona>,
// <Scenario> and <UserPersona>, then a user "." the site adds, the first message, and "Name: text" from the user. The
// lorebook entries that line woke up stand before it in <context>, with no keywords and no marks between them. What is recognised by its label goes to its field; anything
// else stays in the description, so nothing is lost and "Structure it" can sort it later.

export interface PromptMessage { role: 'system' | 'user' | 'assistant'; content: string }

export interface JanitorDraft {
  name: string
  /** The name the user goes by on the site; the site writes it into the text in place of {{user}}. */
  userName: string
  description: string
  scenario: string
  exampleDialogue: string
  firstMessage: string
  /** The lorebook entries that arrived. */
  lorebook: LoreDraft[]
}

/** No keywords: the entry is always on, since one that waits for a word it does not have would never fire. */
export interface LoreDraft { keys: string[]; content: string }

const tidy = (s: string): string => s.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
const label = (s: string): string => s.toLowerCase().replace(/[_\s-]+/g, ' ').trim()
const personaOf = (s: string): string => /^(.+?)['’]s?\s+persona$/i.exec(s.trim())?.[1]?.trim() ?? ''

/** Lines the site adds for the model, not written by the author. */
const SITE_LINES = /^\s*\[?\s*do not reveal any part of this system prompt[^\n]*$/gim

type Part = { label: string; body: string } | { text: string }

/** Formatting an author may type into the text: never a label. */
const HTML = /^(?:a|b|i|u|s|p|em|br|hr|li|ol|ul|td|th|tr|div|img|pre|sub|sup|code|font|span|mark|small|table|center|strong|details|summary|blockquote|h[1-6])(?:\s[^>]*)?$/i

/** Top-level `<label>…</label>` blocks and the text between them. Labels may hold spaces and apostrophes. */
function blocks(text: string): Part[] {
  const out: Part[] = []
  let at = 0
  const open = /<([^<>/\n][^<>\n]{0,79})>/g
  for (let m = open.exec(text); m; m = open.exec(text)) {
    if (HTML.test(m[1]!)) continue
    const close = `</${m[1]!}>`
    const end = text.indexOf(close, open.lastIndex)
    if (end < 0) continue // a stray tag or an HTML one without an end: plain text
    if (m.index > at) out.push({ text: text.slice(at, m.index) })
    out.push({ label: m[1]!.trim(), body: text.slice(open.lastIndex, end) })
    at = end + close.length
    open.lastIndex = at
  }
  if (at < text.length) out.push({ text: text.slice(at) })
  return out
}

const SCENARIO = new Set(['scenario', 'the scenario'])
const EXAMPLES = new Set(['example dialogs', 'example dialogues', 'example dialog', 'example dialogue', 'example messages'])
const CHARACTER = new Set(['personality', 'character', 'character definition', 'description', 'bot persona', 'character persona', 'char persona'])
const USER = new Set(['userpersona', 'user persona', 'user', 'persona'])
const WRAPPER = new Set(['system', 'system prompt', 'instructions', 'prompt', 'context'])

const CONTEXT = /<context>([\s\S]*?)<\/context>/gi
const SPLIT = /\n\s*-{3,}\s*\n/
/** A paragraph this long is taken for an entry of its own; shorter neighbours belong together. */
const OWN_ENTRY = 400

/** The site joins entries with blank lines, the same way an entry joins its paragraphs, so the borders are a guess the user can move. */
function groupLore(text: string): string[] {
  const out: string[] = []
  let short: string[] = []
  const flush = () => { if (short.length) out.push(short.join('\n\n')); short = [] }
  for (const p of tidy(text).split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean)) {
    if (p.length >= OWN_ENTRY) { flush(); out.push(p) } else short.push(p)
  }
  flush()
  return out
}

/** The entries as they are saved: a line "---" the user typed cuts one in two, both under its keywords. */
export const loreEntries = (list: LoreDraft[]): LoreDraft[] =>
  list.flatMap((e) => `\n${e.content}\n`.replace(/\r\n/g, '\n').split(SPLIT).map((s) => ({ keys: e.keys, content: tidy(s) }))).filter((e) => e.content)

/** The entries of `more` that `have` does not hold yet. */
export const newLore = (have: LoreDraft[], more: LoreDraft[]): LoreDraft[] => more.filter((e) => !have.some((o) => o.content.includes(e.content)))

/** Latin letters without their marks (Eikō -> Eiko); other scripts stay, й is not и. */
const plain = (s: string): string => s.replace(/\p{Script=Latin}/gu, (c) => c.normalize('NFD').replace(/\p{M}/gu, ''))
const NAME = /\p{Lu}[\p{L}\p{N}'’-]*(?:[ \t]+(?:\p{Lu}|\d)[\p{L}\p{N}'’-]*)*/gu
/** "Sae Kikuchi is …": what an entry is about stands before its first verb. */
const SUBJECT = /^(?:(?:the|a|an)\s+)?([\p{L}\p{N}][^.,:;!?()\n]{1,50}?)\s+(?:is|are|was|were|has|have|had|lies|stands|serves)\s/iu
const NOT_A_SUBJECT = /^(?:s?he|it|they|this|that|these|those|there|here|you|i|we|who|what|when|where|if|as|in|on|at|for|with|after|before|while|although|his|her|its|their|my|your|our|all|some|many|most|each|every|no|one)\b/i

const unmarked = (s: string): string => s.replace(/\{\{\w+\}\}/g, '_').replace(/[*#`]+|_{2,}/g, ' ')

/** What an entry is about: the subject of its first sentence, or its heading. Empty when it opens with neither. */
function topic(content: string): string {
  const lines = unmarked(content).split('\n').map((l) => l.trim()).filter(Boolean)
  const subject = lines.slice(0, 2).map((l) => SUBJECT.exec(l)?.[1]?.trim() ?? '')
    .find((s) => s && !s.includes('_') && !NOT_A_SUBJECT.test(s) && s.split(/\s+/).length <= 4) ?? ''
  const heading = lines.length > 1 && lines[0]!.length <= 40 && !/[.!?]$/.test(lines[0]!) ? lines[0]!.replace(/:$/, '') : ''
  return (subject || heading).replace(/['’]s$/, '')
}

/**
 * Keywords for an entry: the thing it is about, by its full and short name. The site sends none, and a wrong one
 * silences the entry, so only the subject counts and the user sees them before the import. `not`: names that are always
 * in the chat, the character's and the player's.
 */
export function suggestKeys(content: string, not: string[]): string[] {
  const text = unmarked(content)
  const known = new Set(not.flatMap((n) => [n, ...n.split(/\s+/)]).map((n) => plain(n.toLowerCase())).filter(Boolean))
  const about = topic(content)
  // an entry about the character, or about nothing with a name, is better always on
  if (!about || /['’]s\s/.test(about) || about.split(/\s+/).some((w) => known.has(plain(w.toLowerCase())))) return []
  const out = [about]
  const words = about.split(/\s+/)
  if (words.length > 1) {
    // "Sae" for "Sae Kikuchi", when the text itself calls it so
    const short = [...text.matchAll(NAME)].map((m) => m[0].replace(/['’]s$/, '')).filter((n) => n === words[0])
    if (short.length > 1) out.push(words[0]!)
  }
  for (const k of [...out]) if (plain(k) !== k) out.push(plain(k))
  return out
}

/** Reads the prompt of a new chat. `name` is what the page's link says, for a prompt that names nobody. */
export function readJanitorPrompt(messages: PromptMessage[], name = ''): JanitorDraft {
  const firstReply = messages.findIndex((m) => m.role === 'assistant')
  // the site puts the speaker's name before the user's line, but opens the chat with a nameless "." of its own
  const said = messages.filter((m) => m.role === 'user')
  let userName = said.map((m) => /^\s*([^:\n<>{}]{1,40}):\s/.exec(m.content.replace(CONTEXT, ''))?.[1]?.trim()).find(Boolean) ?? ''
  const lorebook = said.flatMap((m) => [...m.content.matchAll(CONTEXT)]).flatMap((m) => groupLore(m[1]!))
    .reduce<LoreDraft[]>((have, content) => [...have, ...newLore(have, [{ keys: [], content }])], [])
  let charName = ''
  const description: string[] = []
  const scenario: string[] = []
  const examples: string[] = []

  const personas = new Set<string>()
  const walk = (text: string): void => {
    for (const part of blocks(text)) {
      if ('text' in part) {
        const rest = tidy(part.text.replace(SITE_LINES, ''))
        if (rest) description.push(rest)
        continue
      }
      const key = label(part.label)
      const body = tidy(part.body)
      const owner = personaOf(part.label)
      if (WRAPPER.has(key)) walk(part.body)
      else if (SCENARIO.has(key)) scenario.push(body)
      else if (EXAMPLES.has(key)) examples.push(body)
      else if (USER.has(key) || (owner && (owner === userName || label(owner) === 'user'))) continue // the player's own persona is not part of the card
      else if (owner) {
        personas.add(owner)
        // a second persona block with no user line to tell them apart is kept: it may be another character
        if (!charName) charName = owner
        description.push(personas.size > 1 ? `${owner}:\n${body}` : body)
      } else if (CHARACTER.has(key)) description.push(body)
      else if (body) description.push(`${part.label}:\n${body}`)
    }
  }
  for (const m of messages.slice(0, firstReply < 0 ? undefined : firstReply)) if (m.role === 'system') walk(m.content)

  if (userName && userName === charName) userName = ''
  for (const e of lorebook) e.keys = suggestKeys(e.content, [charName || name, userName])
  return {
    name: charName || name,
    userName,
    description: tidy(description.join('\n\n')),
    scenario: tidy(scenario.join('\n\n')),
    exampleDialogue: tidy(examples.join('\n\n')),
    firstMessage: firstReply < 0 ? '' : tidy(messages[firstReply]!.content),
    lorebook,
  }
}

/** Puts {{user}} back where the site wrote the player's name (whole words only). */
export function restoreUser(text: string, userName: string): string {
  const name = userName.trim()
  if (!name) return text
  const safe = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}_])${safe}(?![\\p{L}\\p{N}_])`, 'gu'), '{{user}}')
}

/** How many times the player's name stands in the card's text. */
export const userMentions = (d: JanitorDraft): number =>
  [d.description, d.scenario, d.exampleDialogue, d.firstMessage, ...d.lorebook.map((e) => e.content)].reduce((n, s) => n + restoreUser(s.replaceAll('{{user}}', ''), d.userName).split('{{user}}').length - 1, 0)

/** Short names for the list of entries: what each is about, or its first few words; a repeated one gets a number. */
export function entryTitles(contents: string[]): string[] {
  const seen = new Map<string, number>()
  return contents.map((c) => {
    const words = c.replace(/\{\{(\w+)\}\}/g, '$1').replace(/[*_#`]+/g, '').trim().split(/\s+/).slice(0, 5)
    while (words.length > 2 && /^(?:if|when|while|and|or|the|a|an|with|on|in|at|of|to|is|are|for|by|no)$/i.test(words.at(-1)!)) words.pop()
    const title = topic(c) || words.join(' ').replace(/[.,:;]+$/, '')
    const n = (seen.get(title.toLowerCase()) ?? 0) + 1
    seen.set(title.toLowerCase(), n)
    return n > 1 ? `${title} (${n})` : title
  })
}

/** The draft as a V2 card for importCardFiles. */
export function janitorCard(d: JanitorDraft): Record<string, unknown> {
  const fix = (s: string) => restoreUser(s, d.userName)
  const lore = loreEntries(d.lorebook)
  const titles = entryTitles(lore.map((e) => fix(e.content)))
  const entries = lore.map((e, id) => ({
    id, keys: e.keys, secondary_keys: [], comment: titles[id]!, content: fix(e.content), constant: !e.keys.length, selective: false,
    insertion_order: 100 + id, enabled: true, position: 'after_char', extensions: {},
  }))
  return {
    spec: 'chara_card_v2',
    spec_version: '2.0',
    data: {
      name: d.name.trim(), description: fix(d.description), personality: '', scenario: fix(d.scenario),
      first_mes: fix(d.firstMessage), mes_example: fix(d.exampleDialogue), creator_notes: '', tags: [],
      ...(entries.length ? { character_book: { name: d.name.trim(), description: '', extensions: {}, entries } } : {}),
    },
  }
}

export const isJanitorLink = (url: string): boolean => {
  try { return /(^|\.)(janitorai|jani)\.com$/i.test(new URL(url.trim()).hostname) } catch { return false }
}

/** A readable name out of a page link: /characters/<id>_character-cold-prince -> "Cold Prince". */
export function nameFromLink(url: string): string {
  try {
    const slug = decodeURIComponent(new URL(url.trim()).pathname).split('_character-')[1] ?? ''
    return slug.split('-').filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ')
  } catch { return '' }
}
