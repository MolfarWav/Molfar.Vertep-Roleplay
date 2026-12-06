// A speaker the chat's people list does not know. The registry only holds the names the Dashboard's sensor has reported, so
// a person who has just walked into the scene ("— Здесь пахнет железом, — говорит Эш") would speak in the base colour, the same
// as everyone else without a colour (Molfar.Vertep#477). Such a speaker is read off the line itself: a capitalised name right
// beside a speech verb. It gets a colour that depends on the name only (the same in every message and every session, nothing
// to store), kept apart from the colours the chat already uses.
import { voiceMatcher, type DialogueVoice } from './dialogue-voices'

// Speech verbs: Russian and Ukrainian by stem (the endings vary), English by form. Not a complete list on purpose: a verb
// that is missing only leaves the speaker uncoloured, as before; a wrong one would colour a stranger.
const STEMS = [
  // ru
  'говор', 'произнос', 'произнес', 'произнёс', 'сказ', 'скаж', 'отвеч', 'ответ', 'спрос', 'спраш', 'шепч', 'шепн', 'шепот', 'крикн', 'крича', 'кричи', 'воскли',
  'бормоч', 'пробормо', 'буркн', 'бросает', 'бросил', 'добавл', 'поясн', 'замеча', 'замет', 'заяв', 'объясн', 'уточн', 'предлож', 'прошипе', 'шипит', 'рычит',
  'проворч', 'фыркн', 'хмыкн', 'выдыха', 'вздыха', 'процеди', 'цедит', 'огрыза', 'огрызн', 'возраж', 'настаива', 'продолж', 'перебива', 'перебил', 'молвит', 'роняет', 'уронил',
  // uk
  'каже', 'кажу', 'мовив', 'мовит', 'мовила', 'відпов', 'запит', 'спита', 'пита', 'прошепо', 'шепоч', 'вигук', 'пробурм', 'кинув', 'кинула', 'додав', 'пояс', 'зауваж', 'запропон',
  'прошип', 'прогарч', 'фирк', 'хмик', 'видихн', 'зітхн', 'процід', 'огриз', 'заперечи', 'наполяг', 'перебив',
]
const EN = new Set([
  'said', 'says', 'asked', 'asks', 'replied', 'replies', 'whispered', 'whispers', 'muttered', 'mutters', 'shouted', 'shouts', 'called', 'calls', 'answered', 'answers',
  'murmured', 'murmurs', 'snapped', 'snaps', 'added', 'adds', 'continued', 'continues', 'hissed', 'hisses', 'growled', 'growls', 'sighed', 'sighs', 'cried', 'cries',
  'exclaimed', 'remarked', 'remarks', 'told', 'tells', 'breathed', 'drawled', 'offered', 'suggested', 'demanded', 'states', 'stated', 'speaks', 'spoke',
])
// capitalised words that are not names: pronouns, and what a sentence often opens with
const NOT_NAMES = new Set([
  'она', 'он', 'они', 'оно', 'вона', 'він', 'вони', 'воно', 'she', 'he', 'they', 'it', 'i', 'we', 'you', 'the', 'a', 'and', 'but', 'then', 'so', 'her', 'his',
  'тогда', 'затем', 'потом', 'вдруг', 'наконец', 'просто', 'пока', 'тут', 'там', 'здесь', 'так', 'и', 'но', 'а', 'же', 'ведь', 'потім', 'раптом', 'нарешті', 'тоді', 'тут', 'там', 'ось',
  'кто', 'что', 'это', 'эй', 'ну', 'вот', 'хм', 'ах', 'ох', 'мне', 'тебе', 'ему', 'ей', 'нам', 'вам', 'им', 'мені', 'тобі', 'йому', 'їй', 'нам', 'вам', 'їм',
])

const WORD = /\p{L}[\p{L}'’-]*/gu

export const isSpeechVerb = (w: string): boolean => {
  const l = w.toLowerCase()
  return EN.has(l) || STEMS.some((s) => l.startsWith(s))
}
const isCapital = (w: string): boolean => w[0] !== w[0]!.toLowerCase() && w[0] === w[0]!.toUpperCase() && w.length >= 2 && !NOT_NAMES.has(w.toLowerCase())

/** The name of the speaker a line's own words give: a capitalised name right after a speech verb ("говорит Эш", "said Bo")
 *  or right before one ("Эш говорит", "Bo said"); up to two capitalised words ("Каел Ворн"). null when there is none. */
export function speakerNameIn(text: string): string | null {
  const toks = [...text.matchAll(WORD)].map((m) => m[0])
  for (let i = 0; i < toks.length; i++) {
    if (!isSpeechVerb(toks[i]!)) continue
    // after the verb
    if (i + 1 < toks.length && isCapital(toks[i + 1]!)) {
      return i + 2 < toks.length && isCapital(toks[i + 2]!) && !isSpeechVerb(toks[i + 2]!) ? `${toks[i + 1]} ${toks[i + 2]}` : toks[i + 1]!
    }
    // before the verb
    if (i >= 1 && isCapital(toks[i - 1]!) && !isSpeechVerb(toks[i - 1]!)) {
      return i >= 2 && isCapital(toks[i - 2]!) && !isSpeechVerb(toks[i - 2]!) ? `${toks[i - 2]} ${toks[i - 1]}` : toks[i - 1]!
    }
  }
  return null
}

// After a speech verb these are not its subject: pronouns (the pronoun rule reads them), objects in the dative, small words,
// prepositions. "сказала, что": a comma between them already ends the look.
const NOT_SUBJECT = new Set([
  ...NOT_NAMES,
  'её', 'ее', 'его', 'их', 'ним', 'ней', 'нему', 'неё', 'нее', 'него', 'себе', 'сама', 'сам', 'сами', 'та', 'тот', 'те', 'то',
  'її', 'його', 'їх', 'собі', 'той', 'ті', 'це',
  'что', 'чтобы', 'как', 'уже', 'ещё', 'еще', 'снова', 'опять', 'вслух', 'вполголоса', 'шёпотом', 'шепотом', 'сквозь', 'через', 'про', 'для', 'при', 'над', 'под',
  'що', 'щоб', 'як', 'вже', 'ще', 'знову', 'вголос', 'пошепки', 'крізь', 'під',
  // adverbs that end like a noun
  'сейчас', 'тише', 'чуть', 'тоже', 'также', 'почти', 'теперь', 'сверху', 'снизу', 'едва', 'лишь', 'всё', 'все', 'будто', 'вдруг', 'зачем', 'хоть', 'даже', 'опять',
  'зараз', 'тихіше', 'трохи', 'теж', 'також', 'майже', 'тепер', 'ледь', 'лише', 'все', 'ніби', 'навіть', 'раптом',
  'имя', "ім'я",
])
// a subject in the nominative: a noun ending in a consonant, -а, -я or -ь (офицер, женщина, богиня, парень). Not an object or a
// manner word in another case (правду, водителю, своим, низким, одними), a verb (сорвался, сипеть) or an adjective (-ый, -ий, -ой)
const nominative = (l: string): boolean =>
  /[бвгджзклмнпрстфхцчшщаяь]$/u.test(l) && !/(?:ся|сь|ть|шь|ым|им|ом|ем|ам|ям|ами|ями|ыми|ими|ой|ей|ий|ый|ою|ею)$/u.test(l)
const ARTICLE = new Set(['the', 'a', 'an'])
// an adverb or a participle between the verb and its subject (тихо, негромко, улыбаясь, усміхаючись)
const isAdverb = (l: string): boolean => (/о$/u.test(l) && !/(?:ого|его)$/u.test(l)) || /(?:ясь|ась|вшись|учи|ючи)$/u.test(l)
// manner words that do not end like an adverb
const MANNER = new Set(['вслух', 'вполголоса', 'шёпотом', 'шепотом', 'вголос', 'пошепки', 'сухо', 'тихо'])

/** The common noun a line's speech verb has for its subject, when the speaker is someone with no name: "— Татибана-сенсей, —
 *  произносит женщина в очках, …", "says the woman", "сказав чоловік". Such a speaker is nobody on the voice list, so a name
 *  said further on in the narration ("…глядя на Нацуми") must not lend the quote its colour (Molfar.Vertep#477, cause 2).
 *  Only the word right after the verb counts (spaces between them, nothing else; one adverb may stand between in Russian and
 *  Ukrainian); a pronoun, a name, a preposition or an adverb is not such a subject. null when there is none. */
export function unnamedSpeakerIn(text: string): string | null {
  const toks = [...text.matchAll(WORD)].map((m) => ({ w: m[0], at: m.index ?? 0 }))
  const gapOk = (a: { w: string; at: number }, b: { w: string; at: number }) => /^\s+$/.test(text.slice(a.at + a.w.length, b.at))
  const low = (w: string) => /^\p{Ll}/u.test(w)
  // a word that may stand beside the verb: тихо, негромко, улыбаясь, шёпотом, вполголоса
  const manner = (w: string) => low(w) && (isAdverb(w.toLowerCase()) || MANNER.has(w.toLowerCase()))
  for (let i = 0; i < toks.length; i++) {
    // only an author's remark right after speech: "— …, — произносит женщина", "…» — сказала она", '"…," says the woman';
    // "Нацуми бросает взгляд" has a name before the verb, and "взгляд" is its object, not a speaker
    // (the remark's dash follows the speech's own punctuation or the line start, not a word: "о замке — просто бросила велосипед")
    if (!/(?:(?:^|[^\p{L}\p{N}\s])\s*[—–]|[»"”'’])[\s,]*$/u.test(text.slice(0, toks[i]!.at))) continue
    let v = i
    if (manner(toks[v]!.w) && v + 1 < toks.length && gapOk(toks[v]!, toks[v + 1]!)) v++
    const verb = toks[v]!.w
    // the verb of such a remark is lower case and finite ("Замечательная" and "уточнить" are not one)
    if (!low(verb) || !isSpeechVerb(verb) || MANNER.has(verb.toLowerCase()) || /(?:ть|ти|ться)$/u.test(verb) || v + 1 >= toks.length || !gapOk(toks[v]!, toks[v + 1]!)) continue
    let j = v + 1
    // English: "says the woman", "said a guard"
    if (ARTICLE.has(toks[j]!.w.toLowerCase())) {
      const n = toks[j + 1]
      if (n && gapOk(toks[j]!, n) && low(n.w) && !NOT_SUBJECT.has(n.w)) return n.w
      continue
    }
    // Russian and Ukrainian put the subject after the verb in such a remark; one adverb may stand between ("говорит тихо женщина")
    if (manner(toks[j]!.w) && j + 1 < toks.length && gapOk(toks[j]!, toks[j + 1]!)) j++
    const w = toks[j]!.w
    const l = w.toLowerCase()
    if (!low(w) || w.length < 3 || !/\p{Script=Cyrillic}/u.test(w) || NOT_SUBJECT.has(l) || isAdverb(l) || !nominative(l) || isSpeechVerb(w)) continue
    return w
  }
  return null
}

const hue = (hex: string): number => {
  const n = Number.parseInt(hex.slice(1), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  if (d === 0) return 0
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}

const fromHue = (h: number): string => {
  const s = 0.55
  const l = 0.66
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const m = (n + h / 30) % 12
    return Math.round(255 * (l - a * Math.max(-1, Math.min(m - 3, 9 - m, 1)))).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

/** A colour for a name: its own hue from the name's letters, moved on in steps until it is at least 28 degrees from every
 *  colour in use. The same name and the same neighbours always give the same colour. */
export function adhocColor(name: string, taken: string[]): string {
  let h = 0
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) % 360
  const used = taken.filter((c) => /^#[0-9a-f]{6}$/i.test(c)).map(hue)
  for (let step = 0; step < 24; step++) {
    const cand = (h + step * 29) % 360
    if (used.every((u) => Math.min(Math.abs(u - cand), 360 - Math.abs(u - cand)) >= 28)) return fromHue(cand)
  }
  return fromHue(h)
}

/** The voice of a speaker found in a line: matched by name like any other, coloured away from the voices already in use. */
export function adhocVoice(name: string, inUse: DialogueVoice[]): DialogueVoice | null {
  const match = voiceMatcher(name)
  if (!match) return null
  return { name, color: adhocColor(name, inUse.map((v) => v.color)), match }
}
