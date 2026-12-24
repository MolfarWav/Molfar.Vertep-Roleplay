// What the app checks itself in a written card (#629), without a model: the pinned facts (pins.ts) and the age. A model
// that is told the age twice still writes "not yet forty" about somebody of 41, and nobody rereads a card for that.

/** A place in a text that says how old somebody is: the words, and the ages they allow. */
export interface AgeClaim { quote: string; from: number; to: number }

const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  двадцять: 20, двадцяти: 20, тридцять: 30, тридцяти: 30, сорок: 40, сорока: 40, "п'ятдесят": 50, "п'ятдесяти": 50, шістдесят: 60, шістдесяти: 60, сімдесят: 70, сімдесяти: 70,
}
const TEN = Object.keys(TENS).sort((a, b) => b.length - a.length).join('|')
/** the end of a phrase: "nearly forty." is an age, "nearly forty men" is not */
const END = '(?=\\s*(?:[.,;:!?)"”»…—-]|$|and\\b|but\\b|years? old))'

const ONES: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, один: 1, два: 2, три: 3, чотири: 4, "п'ять": 5, шість: 6, сім: 7, вісім: 8, "дев'ять": 9 }
const ONE = Object.keys(ONES).sort((a, b) => b.length - a.length).join('|')
/** "forty", "forty-one", "сорок один" */
const inWords = (ten: string, one: string | undefined): [number, number] => { const n = TENS[ten.toLowerCase()]! + (one ? ONES[one.toLowerCase()]! : 0); return [n, n] }

const RULES: { re: RegExp; read: (m: RegExpExecArray) => [number, number] }[] = [
  { re: /\b(\d{1,3})[\s-]years?[\s-]olds?\b/gi, read: (m) => [Number(m[1]), Number(m[1])] },
  { re: /\baged?\s+(\d{1,3})\b/gi, read: (m) => [Number(m[1]), Number(m[1])] },
  { re: /(?<!\p{L})(\d{1,3})[\s-]*річн\p{L}+/giu, read: (m) => [Number(m[1]), Number(m[1])] },
  { re: /(?<!\p{L})(?:їй|йому|мені)\s+(\d{1,3})(?!\d|\s*(?:хвилин|годин|дн|гривень|грн))/giu, read: (m) => [Number(m[1]), Number(m[1])] },
  { re: new RegExp(`(?<!\\p{L})(${TEN})(?:[\\s-]+(${ONE}))?[\\s-]+years?[\\s-]olds?(?!\\p{L})`, 'giu'), read: (m) => inWords(m[1]!, m[2]) },
  { re: new RegExp(`(?<!\\p{L})(?:їй|йому|мені)\\s+(${TEN})(?:\\s+(${ONE}))?(?=\\s*(?:рік|роки|років|[.,;:!?)"”»…—-]|$))`, 'giu'), read: (m) => inWords(m[1]!, m[2]) },
  { re: new RegExp(`(?<!\\p{L})(?:not (?:yet|quite)|nearly|almost|ще (?:не|нема|немає)|майже)\\s+(${TEN})${END}`, 'giu'), read: (m) => { const n = TENS[m[1]!.toLowerCase()]!; return [n - 10, n - 1] } },
  { re: new RegExp(`(?<!\\p{L})(?:just past|well past|past|over|за|понад)\\s+(${TEN})${END}`, 'giu'), read: (m) => { const n = TENS[m[1]!.toLowerCase()]!; return [n, n + 15] } },
  { re: /\bin (?:her|his|their|my) (?:early |mid[- ]|late )?(twent|thirt|fort|fift|sixt|sevent|eight|ninet)ies\b/gi, read: (m) => { const n = TENS[`${m[1]!.toLowerCase()}y`]!; return [n, n + 9] } },
]

/** Every place in `text` that states an age, in order. */
export function ageClaims(text: string): AgeClaim[] {
  const clean = text.replace(/[’ʼ]/g, "'")
  const out: (AgeClaim & { at: number })[] = []
  for (const { re, read } of RULES) {
    re.lastIndex = 0
    for (let m = re.exec(clean); m; m = re.exec(clean)) {
      const [from, to] = read(m)
      out.push({ quote: text.slice(m.index, m.index + m[0].length), from, to, at: m.index })
    }
  }
  return out.sort((a, b) => a.at - b.at).map(({ at: _at, ...c }) => c)
}

/** The first place that does not fit the age the Profile states; null when there is none, or the Profile states no number. */
export function ageClash(age: string | undefined, text: string): AgeClaim | null {
  const m = /^\D{0,12}(\d{1,3})\D*$/.exec((age ?? '').trim())
  if (!m) return null
  const n = Number(m[1])
  return ageClaims(text).find((c) => n < c.from || n > c.to) ?? null
}
