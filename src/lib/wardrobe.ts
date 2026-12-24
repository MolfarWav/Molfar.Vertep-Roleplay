// Wardrobe slots (Block 2, pass 2A): what a character wears, as fixed slots instead of free text.
//
// The card holds the base (`studio.wardrobe`). A chat may keep its own start per character in its meta (`wardrobes`, keyed
// like `spriteOutfits`: "" = the chat's own card, "@<card id>" = a member of a group). In play the live copy is the Dashboard
// sensor's items in the chat's snapshots (each worn thing with its slot, Block 2B), so a swipe rolls clothes back with the turn.
// The card changes only when the user saves a chat's wardrobe back to it (saveWardrobeToCard).
//
// Pure: no React, no store. The engine keeps the same cleaning rules in plugins/engine/plugin.js
// (`cleanWardrobesMeta`); test/rp-wardrobe.test.ts checks that both agree.

import { autoShape } from '@/lib/garments'

/** Body slots, then worn slots, in the order the Dashboard shows them. */
export const BODY_SLOTS = ['hair', 'makeup', 'marks'] as const
export const WORN_SLOTS = [
  'head', 'face', 'outer', 'top', 'bottom', 'full', 'underTop', 'underBottom', 'legwear', 'feet', 'hands', 'accessories', 'held',
] as const
export const SLOTS = [...BODY_SLOTS, ...WORN_SLOTS] as const
export type SlotKey = (typeof SLOTS)[number]

/** How many items a slot holds. Every other slot holds one. */
export const SLOT_MAX: Record<SlotKey, number> = {
  hair: 1, makeup: 1, marks: 12, head: 1, face: 1, outer: 1, top: 1, bottom: 1, full: 1, underTop: 1, underBottom: 1,
  legwear: 1, feet: 1, hands: 1, accessories: 12, held: 2,
}
export const isMulti = (slot: SlotKey): boolean => SLOT_MAX[slot] > 1

export const ITEM_STATES = ['wet', 'torn', 'open'] as const
export type ItemState = (typeof ITEM_STATES)[number]

export const LABEL_MAX = 120
export const NEARBY_MAX = 20
const ID_RE = /^[A-Za-z0-9_-]{1,24}$/
const SHAPE_RE = /^[a-z]{2,12}$/
const PLACE_MAX = 80
const KEYS_MAX = 50
const KEY_MAX = 120

export interface WardrobeItem {
  /** `w1`, `w2` ... for items made here; a Dashboard thing keeps its registry id (`o3`) */
  id: string
  label: string
  /** wet, torn, open (unbuttoned); absent = as it should be */
  state?: ItemState[]
  /** the figure's drawing picked by hand (an id in lib/garments.ts); absent = the label's words pick it */
  shape?: string
}

/** A thing taken off: it stays in the scene, not deleted. */
export interface NearbyItem extends WardrobeItem {
  /** the slot it came from */
  from: SlotKey
  /** the scene's place id when it was put down, when known */
  place?: string
}

export interface Wardrobe {
  v: 1
  /** only filled slots are present; every slot is a list (a one-item slot has at most one) */
  slots: Partial<Record<SlotKey, WardrobeItem[]>>
  /** chat copies only; a card base never has one */
  nearby?: NearbyItem[]
}

export const emptyWardrobe = (): Wardrobe => ({ v: 1, slots: {} })

// ── cleaning (the engine's cleanWardrobesMeta keeps the same rules) ──

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isSlot = (v: unknown): v is SlotKey => typeof v === 'string' && (SLOTS as readonly string[]).includes(v)

function cleanItem(v: unknown): WardrobeItem | null {
  if (!isRecord(v)) return null
  const id = typeof v.id === 'string' ? v.id.trim() : ''
  const label = typeof v.label === 'string' ? v.label.trim().slice(0, LABEL_MAX) : ''
  if (!ID_RE.test(id) || !label) return null
  const state = Array.isArray(v.state) ? ITEM_STATES.filter((s) => (v.state as unknown[]).includes(s)) : []
  const shape = typeof v.shape === 'string' && SHAPE_RE.test(v.shape) ? v.shape : ''
  return { id, label, ...(state.length ? { state } : {}), ...(shape ? { shape } : {}) }
}

/**
 * A wardrobe as stored (empty is a real answer), or null when `v` is not one. Unknown slots and broken items drop; a slot keeps at most its
 * SLOT_MAX items; an id is in one place only (the first wins, slots before nearby). `base: true` (the card) drops nearby.
 */
export function cleanWardrobe(v: unknown, opts: { base?: boolean } = {}): Wardrobe | null {
  if (!isRecord(v)) return null
  const seen = new Set<string>()
  const slots: Wardrobe['slots'] = {}
  const raw = isRecord(v.slots) ? v.slots : {}
  for (const slot of SLOTS) {
    const list = Array.isArray(raw[slot]) ? raw[slot] as unknown[] : []
    const out: WardrobeItem[] = []
    for (const r of list) {
      const it = cleanItem(r)
      if (!it || seen.has(it.id)) continue
      if (out.length >= SLOT_MAX[slot]) break
      seen.add(it.id)
      out.push(it)
    }
    if (out.length) slots[slot] = out
  }
  const nearby: NearbyItem[] = []
  if (!opts.base && Array.isArray(v.nearby)) {
    for (const r of v.nearby) {
      const it = cleanItem(r)
      if (!it || seen.has(it.id) || !isRecord(r) || !isSlot(r.from)) continue
      if (nearby.length >= NEARBY_MAX) break
      seen.add(it.id)
      const place = typeof r.place === 'string' ? r.place.trim().slice(0, PLACE_MAX) : ''
      nearby.push({ ...it, from: r.from, ...(place ? { place } : {}) })
    }
  }
  // an empty wardrobe is kept: a chat where everything came off is not a chat that follows the card
  return { v: 1, slots, ...(nearby.length ? { nearby } : {}) }
}

/** A chat meta's `wardrobes`: { key: wardrobe }, at most 50 keys; null when no key is left. */
export function cleanWardrobes(v: unknown): Record<string, Wardrobe> | null {
  if (!isRecord(v)) return null
  const out: Record<string, Wardrobe> = {}
  for (const [k, w] of Object.entries(v)) {
    if (k.length > KEY_MAX) continue
    const c = cleanWardrobe(w)
    if (!c) continue
    out[k] = c
    if (Object.keys(out).length >= KEYS_MAX) break
  }
  return Object.keys(out).length ? out : null
}

// ── reading ──

const clone = (w: Wardrobe): Wardrobe => JSON.parse(JSON.stringify(w)) as Wardrobe

export const itemsIn = (w: Wardrobe | null | undefined, slot: SlotKey): WardrobeItem[] => w?.slots[slot] ?? []

/** Where an id is: its slot, 'nearby', or null. */
export function whereIs(w: Wardrobe, id: string): SlotKey | 'nearby' | null {
  for (const slot of SLOTS) if (w.slots[slot]?.some((i) => i.id === id)) return slot
  return w.nearby?.some((i) => i.id === id) ? 'nearby' : null
}

/** The next free `w#` id in this wardrobe. */
export function nextWardrobeId(w: Wardrobe): string {
  let n = 0
  const all = [...SLOTS.flatMap((s) => w.slots[s] ?? []), ...(w.nearby ?? [])]
  for (const i of all) {
    const m = /^w(\d+)$/.exec(i.id)
    if (m) n = Math.max(n, Number(m[1]))
  }
  return `w${n + 1}`
}

// ── changes (each returns a new wardrobe; the old one is not touched) ──

function takeOut(w: Wardrobe, id: string): void {
  for (const slot of SLOTS) {
    const list = w.slots[slot]
    if (!list) continue
    const rest = list.filter((i) => i.id !== id)
    if (rest.length) w.slots[slot] = rest
    else delete w.slots[slot]
  }
  if (w.nearby) {
    w.nearby = w.nearby.filter((i) => i.id !== id)
    if (!w.nearby.length) delete w.nearby
  }
}

function toNearby(w: Wardrobe, item: WardrobeItem, from: SlotKey, place?: string): void {
  const list = (w.nearby ?? []).filter((i) => i.id !== item.id)
  list.unshift({ ...item, from, ...(place ? { place } : {}) })
  w.nearby = list.slice(0, NEARBY_MAX)
}

/** Slots that putting something in `slot` empties: a full outfit and a top or bottom do not go together. */
const CLEARS: Partial<Record<SlotKey, SlotKey[]>> = { full: ['top', 'bottom'], top: ['full'], bottom: ['full'] }

/**
 * Put an item on. The item leaves wherever it was (another slot, nearby). A one-item slot sends its old item to
 * nearby; a full outfit sends top and bottom to nearby, and a top or bottom sends the full outfit; `held` keeps the
 * newest two (the oldest goes to nearby); a multi slot with the same label already in it updates that item.
 */
export function putItem(w: Wardrobe, slot: SlotKey, item: WardrobeItem, place?: string): Wardrobe {
  const next = clone(w)
  const label = item.label.trim().slice(0, LABEL_MAX)
  if (!label || !ID_RE.test(item.id)) return next
  const it: WardrobeItem = { id: item.id, label, ...(item.state?.length ? { state: ITEM_STATES.filter((s) => item.state!.includes(s)) } : {}), ...(item.shape ? { shape: item.shape } : {}) }
  takeOut(next, it.id)
  for (const other of CLEARS[slot] ?? []) {
    for (const old of next.slots[other] ?? []) toNearby(next, old, other, place)
    delete next.slots[other]
  }
  let list = [...(next.slots[slot] ?? [])]
  const max = SLOT_MAX[slot]
  if (max === 1) {
    for (const old of list) toNearby(next, old, slot, place)
    list = [it]
  } else {
    const same = list.findIndex((i) => i.label.toLowerCase() === label.toLowerCase())
    if (same >= 0) list[same] = { ...it, id: list[same]!.id }
    else list.push(it)
    while (list.length > max) toNearby(next, list.shift()!, slot, place)
  }
  next.slots[slot] = list
  return next
}

/** Take an item off: it goes to nearby (with `place` when given), never lost. Unknown id: no change. */
export function removeItem(w: Wardrobe, id: string, place?: string): Wardrobe {
  const where = whereIs(w, id)
  if (!where || where === 'nearby') return clone(w)
  const item = w.slots[where]!.find((i) => i.id === id)!
  const next = clone(w)
  takeOut(next, id)
  toNearby(next, item, where, place)
  return next
}

/** Empty a slot: its items go to nearby. */
export function clearSlot(w: Wardrobe, slot: SlotKey, place?: string): Wardrobe {
  const next = clone(w)
  for (const old of next.slots[slot] ?? []) toNearby(next, old, slot, place)
  delete next.slots[slot]
  return next
}

/** Set or take off a state flag (wet, torn, open) on an item that is worn or nearby. */
export function setItemState(w: Wardrobe, id: string, state: ItemState, on: boolean): Wardrobe {
  const next = clone(w)
  const lists = [...SLOTS.map((s) => next.slots[s] ?? []), next.nearby ?? []]
  for (const list of lists) {
    for (const i of list) {
      if (i.id !== id) continue
      const set = new Set(i.state ?? [])
      if (on) set.add(state)
      else set.delete(state)
      const flags = ITEM_STATES.filter((s) => set.has(s))
      if (flags.length) i.state = flags
      else delete i.state
    }
  }
  return next
}

/** Change one item in place (its name, its drawing). An empty name changes nothing; `shape: ''` gives the drawing back to the words. */
export function editItem(w: Wardrobe, id: string, patch: { label?: string; shape?: string }): Wardrobe {
  const next = clone(w)
  for (const slot of SLOTS) {
    const it = next.slots[slot]?.find((i) => i.id === id)
    if (!it) continue
    const label = patch.label?.trim().slice(0, LABEL_MAX)
    if (label) it.label = label
    if (patch.shape !== undefined) {
      if (SHAPE_RE.test(patch.shape)) it.shape = patch.shape
      else delete it.shape
    }
  }
  return next
}

/** Drawings picked by hand on the card, kept for things of the same name and slot ("save to card" brings plain items from the chat). */
export function keepShapes(next: Wardrobe, from: Wardrobe | null | undefined): Wardrobe {
  const out = clone(next)
  for (const slot of SLOTS) {
    for (const it of out.slots[slot] ?? []) {
      const old = from?.slots[slot]?.find((i) => i.label.toLowerCase() === it.label.toLowerCase())
      if (old?.shape && !it.shape) it.shape = old.shape
    }
  }
  return out
}

/** Forget a nearby item (it is gone for good). */
export function forgetNearby(w: Wardrobe, id: string): Wardrobe {
  const next = clone(w)
  if (next.nearby) {
    next.nearby = next.nearby.filter((i) => i.id !== id)
    if (!next.nearby.length) delete next.nearby
  }
  return next
}

/** The scene moved on: nearby things stay behind (all of them, or only those not put down at `keepPlace`). */
export function clearNearby(w: Wardrobe, keepPlace?: string): Wardrobe {
  const next = clone(w)
  if (next.nearby && keepPlace) next.nearby = next.nearby.filter((i) => i.place === keepPlace)
  else delete next.nearby
  if (next.nearby && !next.nearby.length) delete next.nearby
  return next
}

/** What a card stores from a chat copy ("save to card"): the slots, without nearby. */
export function baseOf(w: Wardrobe): Wardrobe {
  return cleanWardrobe({ v: 1, slots: w.slots }, { base: true }) ?? emptyWardrobe()
}

// ── migration from the free-text outfit ──

/** Word stems per slot (English, Ukrainian, Russian), checked in this order: the first slot with a match wins.
 *  The Dashboard sensor keeps the same table (plugins/relations/plugin.js WEAR_SLOT_WORDS; a test compares them). */
export const SLOT_WORDS: [SlotKey, string[]][] = [
  ['underTop', ['bra', 'bralette', 'бюстгальт', 'ліфчик', 'лифчик']],
  ['underBottom', ['panties', 'briefs', 'boxers', 'thong', 'knickers', 'underwear', 'lingerie', 'труси', 'трусик', 'трусы', 'стрінг', 'стринг', 'білизн', 'белье', 'бельё']],
  ['legwear', ['stocking', 'tights', 'pantyhose', 'sock', 'панчох', 'колгот', 'шкарпет', 'чулк', 'чулок', 'носк', 'носок']],
  ['full', ['dress', 'gown', 'sundress', 'robe', 'bathrobe', 'kimono', 'yukata', 'jumpsuit', 'overalls', 'armour', 'armor', 'uniform',
    'сукн', 'плаття', 'платт', 'платье', 'платья', 'халат', 'кімоно', 'кимоно', 'комбінезон', 'комбинезон', 'обладунк', 'броня', 'латы', 'уніформ', 'униформ']],
  ['outer', ['coat', 'jacket', 'blazer', 'parka', 'windbreaker', 'cloak', 'cape', 'cardigan', 'кардиган', 'mantle', 'raincoat', 'trench', 'vest', 'waistcoat', 'пальт', 'куртк', 'піджак', 'пиджак', 'плащ',
    'жакет', 'мантія', 'мантия', 'шуба', 'кожух', 'жилет', 'накидк', 'свита', 'свитк']],
  ['feet', ['shoe', 'sneaker', 'trainer', 'boot', 'heels', 'sandal', 'slipper', 'loafer', 'flats', 'взутт', 'обув', 'кросівк', 'кроссовк', 'черевик', 'ботин',
    'чобот', 'сапог', 'туфл', 'босоніж', 'сандал', 'капц', 'тапоч', 'тапк', 'кед']],
  ['hands', ['glove', 'mitten', 'gauntlet', 'рукавич', 'перчат', 'рукавиц']],
  ['head', ['hat', 'cap', 'beanie', 'hood', 'helmet', 'crown', 'tiara', 'headband', 'bandana', 'beret', 'капелюх', 'шапк', 'кепк', 'шолом', 'шлем', 'корон',
    'берет', 'капюшон', 'хустк', 'платок', 'wreath', 'circlet', 'вінок', 'вінк', 'венок', 'венк', 'каптур']],
  ['face', ['glasses', 'spectacles', 'sunglasses', 'mask', 'veil', 'goggles', 'monocle', 'окуляр', 'очки', 'маск', 'вуаль']],
  ['hair', ['hair', 'braid', 'ponytail', 'pigtail', 'волосс', 'волос', 'коса', 'коси', 'косичк', 'зачіск', 'прическ', 'каре']],
  ['makeup', ['makeup', 'lipstick', 'mascara', 'eyeliner', 'blush', 'макіяж', 'макияж', 'помад']],
  ['marks', ['tattoo', 'scar', 'piercing', 'birthmark', 'тату', 'шрам', 'пірсинг', 'пирсинг', 'рубец']],
  ['top', ['shirt', 'blouse', 'top', 'tee', 'tank', 'camisole', 'sweater', 'jumper', 'pullover', 'hoodie', 'sweatshirt', 'tunic', 'вишиванк',
    'сороч', 'блуз', 'футбол', 'майк', 'светр', 'свитер', 'худі', 'толстовк', 'кофт', 'топ', 'тунік', 'туник', 'водолазк', 'corset', 'bustier', 'корсет', 'джемпер']],
  ['bottom', ['skirt', 'pants', 'trousers', 'jeans', 'slacks', 'leggings', 'shorts', 'спідниц', 'юбк', 'штан', 'брюк', 'джинс', 'шорт', 'лосин', 'легінс', 'леггинс']],
]

export const STATE_WORDS: [ItemState, string[]][] = [
  ['wet', ['wet', 'soaked', 'damp', 'drenched', 'мокр', 'вологий', 'вологі', 'промок', 'влажн']],
  ['torn', ['torn', 'ripped', 'tattered', 'shredded', 'порван', 'рван', 'розірван', 'розідран', 'подран', 'драний']],
  ['open', ['open', 'unbuttoned', 'unzipped', 'undone', 'розстебн', 'расстегн', 'відкрит', 'открыт']],
]

const wordsOf = (s: string): string[] => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
/** A short stem (3 letters or fewer) allows one more letter (top, tops); a longer one up to four (сукн → сукня, сукнею). */
const stemHits = (word: string, stem: string): boolean =>
  word.startsWith(stem) && word.length - stem.length <= (stem.length <= 3 ? 1 : 4)
const hasStem = (words: string[], stems: string[]): boolean => words.some((w) => stems.some((s) => stemHits(w, s)))

/** The slot a garment's words point to, or null when none does. */
export function slotOf(label: string): SlotKey | null {
  const words = wordsOf(label)
  for (const [slot, stems] of SLOT_WORDS) if (hasStem(words, stems)) return slot
  return null
}

/** The state flags a label names (wet, torn, open). */
export function statesOf(label: string): ItemState[] {
  const words = wordsOf(label)
  return STATE_WORDS.filter(([, stems]) => hasStem(words, stems)).map(([s]) => s)
}

const NOTHING = /^(nothing|none|naked|nude|-|—|–|нічого|ничего|гола|голий|голая|голый)\.?$/i
const ARTICLE = /^(a|an|the)\s+/i

/** "black jeans and a white top; grey coat" -> ["black jeans", "white top", "grey coat"]; a part with no garment word joins the next ("black and white dress"). */
export function splitOutfit(text: string | null | undefined): string[] {
  const out: string[] = []
  for (const piece of (text ?? '').split(/[,;\n]+/)) {
    // split on "and" (keeping the word, so a part joined back reads as written)
    const bits = piece.split(/\s+(and|і|й|та|и)\s+/i)
    const clean = (p: string) => p.trim().replace(ARTICLE, '').replace(/\.$/, '').trim()
    let carry = ''
    for (let i = 0; i < bits.length; i += 2) {
      const p = clean(bits[i] ?? '')
      if (!p) continue
      const joined = carry ? `${carry} ${bits[i - 1]} ${p}` : p
      if (!slotOf(p) && i < bits.length - 2) { carry = joined; continue }
      carry = ''
      if (!NOTHING.test(joined) && !out.some((o) => o.toLowerCase() === joined.toLowerCase())) out.push(joined.slice(0, LABEL_MAX))
    }
  }
  return out
}

/** Sort labels into slots. A label no slot word matches goes to accessories, so nothing is lost; the user can move it. */
function sortInto(w: Wardrobe, labels: { id?: string; label: string; slot?: SlotKey; state?: ItemState[] }[]): Wardrobe {
  let next = w
  for (const l of labels) {
    const slot = l.slot ?? slotOf(l.label) ?? 'accessories'
    // migration keeps what it finds: a second item for a one-item slot goes to accessories instead of pushing the first out
    const target = SLOT_MAX[slot] === 1 && next.slots[slot]?.length ? 'accessories' : slot
    const state = l.state ?? statesOf(l.label)
    const id = l.id && ID_RE.test(l.id) && !whereIs(next, l.id) ? l.id : nextWardrobeId(next)
    if (target === 'held' && (next.slots.held?.length ?? 0) >= SLOT_MAX.held) continue
    next = putItem(next, target, { id, label: l.label, ...(state.length ? { state } : {}) })
  }
  return next
}

/**
 * The card editor's "describe the clothes" line: each named thing goes to its slot and takes the place of what was there. Two
 * things of one line never push each other out: the second goes to accessories. `odd`: names neither a slot word nor an
 * accessory's shape knows (now accessories);
 * `off`: what came off to make room.
 */
export function dressFromLine(w: Wardrobe, text: string): { wardrobe: Wardrobe; put: number; odd: string[]; off: string[] } {
  let next = baseOf(w)
  const taken = new Set<SlotKey>()
  const odd: string[] = []
  const labels = splitOutfit(text)
  for (const label of labels) {
    const known = slotOf(label)
    if (!known && !autoShape('accessories', label)) odd.push(label)
    let slot = known ?? 'accessories'
    if (SLOT_MAX[slot] === 1 && [slot, ...(CLEARS[slot] ?? [])].some((s) => taken.has(s))) slot = 'accessories'
    taken.add(slot)
    const state = statesOf(label)
    next = baseOf(putItem(next, slot, { id: nextWardrobeId(next), label, ...(state.length ? { state } : {}) }))
  }
  const left = new Set(SLOTS.flatMap((s) => itemsIn(next, s).map((i) => i.label.toLowerCase())))
  const off = SLOTS.flatMap((s) => itemsIn(w, s).map((i) => i.label)).filter((l) => !left.has(l.toLowerCase()))
  return { wardrobe: next, put: labels.length, odd, off }
}

/** A wardrobe from a free-text outfit ("Attire: black jeans, white top"). Null when the text names nothing. */
export function wardrobeFromText(text: string | null | undefined): Wardrobe | null {
  const labels = splitOutfit(text)
  return labels.length ? cleanWardrobe(sortInto(emptyWardrobe(), labels.map((label) => ({ label }))), { base: true }) : null
}

export type SensorItem = { id: string; kind: 'wear' | 'hold'; text: string; slot?: string; state?: string[] }

/**
 * A wardrobe from the Dashboard sensor's items of one character; ids are kept. A worn thing goes to the slot the sensor gave it
 * (Block 2B), else the one its words point to; held things: the newest two go to `held` (the sensor's holding also lists what is
 * carried, which the wardrobe does not show).
 */
export function wardrobeFromItems(items: SensorItem[] | null | undefined): Wardrobe | null {
  const list = (items ?? []).filter((i) => i.text?.trim())
  if (!list.length) return null
  const held = list.filter((i) => i.kind === 'hold').slice(-SLOT_MAX.held)
  const labels = [...list.filter((i) => i.kind === 'wear'), ...held].map((i) => {
    const slot = i.kind === 'hold' ? 'held' as const : isSlot(i.slot) && i.slot !== 'held' ? i.slot : undefined
    const state = Array.isArray(i.state) ? ITEM_STATES.filter((s) => i.state!.includes(s)) : undefined
    return { id: i.id, label: i.text.trim().slice(0, LABEL_MAX), ...(slot ? { slot } : {}), ...(state ? { state } : {}) }
  })
  return cleanWardrobe(sortInto(emptyWardrobe(), labels))
}

/** The card's `Attire:` line (and its translations; the Dashboard sensor reads the same labels in plugins/relations/plugin.js). */
const ATTIRE_LABEL = /^[ \t>*_-]*(?:attire|outfit|clothing|clothes|wardrobe|dress code|одяг|вбрання|одежда|наряд|гардероб|kleidung|tenue|vêtements|vestimenta|ropa|roupa|abbigliamento|ubiór|ubranie|kleding|kıyafet|服装|衣装|복장)[ \t*_]*:[ \t*_]*(.+)$/im

export function attireOf(description: string | null | undefined): string | null {
  const m = ATTIRE_LABEL.exec(description ?? '')
  const t = m?.[1]?.replace(/[*_]+/g, '').trim()
  return t ? t : null
}

// ── which wardrobe a chat shows ──

/** The card base: the stored one, else one read from the card's Attire line (not saved until the user saves it). */
export function cardWardrobe(card: { wardrobe?: Wardrobe; description?: string } | null | undefined): Wardrobe | null {
  if (!card) return null
  return card.wardrobe ?? wardrobeFromText(attireOf(card.description))
}

/** The chat-meta key of a card in a chat: "" for the chat's own card, "@<card id>" for a member of a group chat. */
export const wardrobeKey = (chatCardId: string, cardId: string, isGroup: boolean): string => (isGroup || chatCardId !== cardId ? `@${cardId}` : '')

/** The card a key stands for: "" = the chat's own card, "@<id>" = that card; a voice name has no card of its own (null). */
export const cardIdOfKey = (chatCardId: string, key: string): string | null => (key === '' ? chatCardId : key.startsWith('@') ? key.slice(1) || null : null)

/**
 * What this chat shows for a character now: once the Dashboard sensor has recorded their things, its items (the live copy: a swipe
 * or a regenerated reply rolls it back with the turn); before that, the chat's own start (`wardrobes` in the meta), else the card
 * base, else the card's Attire line. The sensor is given that start on its first turn, so the story picks it up (Block 2B).
 * Null: nothing is known.
 */
export function chatWardrobe(
  chat: { wardrobes?: Record<string, Wardrobe> } | null | undefined,
  key: string,
  card: { wardrobe?: Wardrobe; description?: string } | null | undefined,
  sensorItems?: SensorItem[] | null,
): Wardrobe | null {
  return wardrobeFromItems(sensorItems) ?? chat?.wardrobes?.[key] ?? cardWardrobe(card)
}

/** The chat's `wardrobes` with one key set (a copy, empty included) or removed (null: the chat goes back to the card base). */
export function withChatWardrobe(all: Record<string, Wardrobe> | undefined, key: string, w: Wardrobe | null): Record<string, Wardrobe> | undefined {
  const next = { ...(all ?? {}) }
  const clean = w ? cleanWardrobe(w) : null
  if (clean) next[key] = clean
  else delete next[key]
  return Object.keys(next).length ? next : undefined
}
