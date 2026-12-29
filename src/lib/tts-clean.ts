// What TTS reads. Kept apart from tts.ts (which pulls the engine bridge and the
// browser's `location`) so a test can run it as plain code.
import type { AppSettings } from './types'

/** The text TTS actually reads: the message minus what the switches skip,
 *  and minus markup. HTML tags come out BEFORE the quote pass: a tag's
 *  attribute values are quoted (style="color:#CC79A7") and would otherwise be
 *  narrated as dialogue by "only narrate quotes" (Molfar.Vertep#441). */
export function cleanedText(text: string, tts: AppSettings['tts']): string {
  let out = text
  if (tts.skipCodeblocks) out = out.replace(/```[\s\S]*?```/g, ' ')
  // comments and style/script blocks carry no speech at all, not even their body
  out = out.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
  // a tag must start with a letter or "</", so "5 < 6" and "i <3 you" stay
  out = out.replace(/<\/?[a-zA-Z][^>]*>/g, ' ')
  if (tts.skipAsterisks) out = out.replace(/\*[^*]*\*/g, ' ')
  if (tts.onlyQuotes) out = spokenLines(out) || out
  return out.trim()
}

// straight quotes, curly ones, the low-high pair of Ukrainian and German, and guillemets (Molfar.Vertep#759)
const QUOTE_RE = /"([^"]*)"|\u201C([^\u201D]*)\u201D|\u201E([^\u201C\u201D]*)[\u201C\u201D]|\u00AB([^\u00BB]*)\u00BB/g
const DASH_LEAD = /^\s*[\u2014\u2013]\s*/
const DASH_ASIDE = /\s[\u2014\u2013]\s/

/** What a character says aloud, in reading order: quoted speech in any of the usual quote marks, and dash dialogue
 *  (a line opening with an em or en dash: "— Hello, — he said. — Come in."), where every other piece between the
 *  dashes is the narrator's aside. A line that has quote marks is read by its quotes only. '' when there is no speech. */
export function spokenLines(text: string): string {
  const parts: { at: number; text: string }[] = []
  const quoted: [number, number][] = []
  for (const m of text.matchAll(QUOTE_RE)) {
    const at = m.index ?? 0
    parts.push({ at, text: m[1] ?? m[2] ?? m[3] ?? m[4] ?? '' })
    quoted.push([at, at + m[0].length])
  }
  let pos = 0
  for (const line of text.split('\n')) {
    const start = pos
    pos += line.length + 1
    const lead = DASH_LEAD.exec(line)
    if (!lead || quoted.some(([a, b]) => a < start + line.length && b > start)) continue
    const said = line.slice(lead[0].length).split(DASH_ASIDE).filter((_, i) => i % 2 === 0).map((x) => x.trim()).filter(Boolean)
    if (said.length) parts.push({ at: start, text: said.join(' ') })
  }
  return parts.sort((a, b) => a.at - b.at).map((p) => p.text).join('. ')
}
