// Types and fetchers for a long memory: a card's habits (the Litopys plugin's /litopys/card-memory route) and the stories of a
// persona or a saved world (/litopys/memory*). A card keeps no stories since #492.
import { j } from '@/lib/engine'

export interface MemFact { text: string; subject: string }
export interface MemNote { who: string; how: string; text: string }
export interface MemSaid { who: string; text: string; kind: string }

/** One imported story: a copy of what the user chose to keep from a chat. A card's old stories stay in its file and are never sent or shown. */
export interface MemSource {
  id: string
  chatId: string
  title: string
  importedAt: number
  on: boolean
  canon: 'main' | 'separate'
  /** The summary of the story ('' when it was not taken). */
  arc: string
  facts: MemFact[]
  notes: MemNote[]
  said: MemSaid[]
}

/** One habit of a card: a short rule for how the character acts. A proposal is not used until the user accepts it. */
export interface MemHabit {
  id: string
  name: string
  /** 1 to 6 lines joined by a newline. */
  rule: string
  /** One optional line: when this applies. */
  when: string
  on: boolean
  origin: 'user' | 'molfar' | 'story'
  state: 'accepted' | 'proposed'
  from?: { chatId: string; title: string; at: number }
}

/** The fields a habit call may carry; no id creates one. */
export interface MemHabitPatch { id?: string; name?: string; rule?: string; when?: string; on?: boolean; state?: 'accepted' }

export interface MemChat {
  id: string
  title: string
  updatedAt: number
  /** The id of the source this chat was imported as, null when it is not in memory. */
  imported: string | null
}

export interface CardMemoryView {
  cardId: string
  memory: {
    v: number
    next: number
    sources: MemSource[]
    inject: { enabled: boolean; maxTokens: number; habitsMaxTokens: number }
    habits: MemHabit[]
  }
  /** What the habits cost in a prompt now, and the room they are given. */
  habitsTokens: number
  habitsBudget: number
}

export interface MemPreviewLine { id: string; text: string; dup: 'memory' | null; checked: boolean }
export interface MemSummary {
  /** The record has a chapter to write it from. */
  can: boolean
  state: 'idle' | 'working' | 'done' | 'failed'
  text: string
  tokens: number
  /** The record changed after the text was written. */
  stale: boolean
  error: string
  at: number
}
export interface MemPreview {
  chat: { id: string; title: string }
  /** The id of the source when this chat was imported already. */
  already: string | null
  arc: { text: string; tokens: number } | null
  /** The model-written summary of this chat (#113); null = the chat has no record. */
  summary: MemSummary | null
  facts: (MemPreviewLine & { subject: string; weight: string })[]
}

const q = (s: string) => encodeURIComponent(s)

export const fetchCardMemory = (cardId: string) => j<CardMemoryView>(`/litopys/card-memory?cardId=${q(cardId)}`)

/** One line of a story: edit by index (text), remove by index, or add. 'arc' has no index: text replaces, remove clears. */
export interface MemLinePatch { list: 'arc' | 'facts'; index?: number; text?: string; remove?: boolean; add?: boolean; subject?: string }

/** A card's habits and the room they take. */
export const putCardMemory = (cardId: string, patch: { habit?: MemHabitPatch; inject?: { habitsMaxTokens?: number } }) =>
  j<CardMemoryView>('/litopys/card-memory', { method: 'PUT', body: JSON.stringify({ cardId, ...patch }) })

export const deleteCardMemoryHabit = (cardId: string, habitId: string) =>
  j<CardMemoryView>(`/litopys/card-memory?cardId=${q(cardId)}&habitId=${q(habitId)}`, { method: 'DELETE' })

export const summarizeChat = (chatId: string, op: 'start' | 'cancel') =>
  j<{ summary: MemSummary }>('/litopys/story-summary', { method: 'POST', body: JSON.stringify({ chatId, op }) })

export const MEM_MIN_TOKENS = 100
export const MEM_MAX_TOKENS = 1500
export const HABITS_MIN_TOKENS = 50
export const HABITS_MAX_TOKENS = 800

// ---- any owner of a long memory: a card (habits only, #492), a persona or a saved World DM world (#99)

export type MemoryKind = 'card' | 'persona' | 'world'
/** Whose memory it is. The card keeps its own route (`/litopys/card-memory`); the others use `/litopys/memory*`. */
export interface MemoryOwner { kind: MemoryKind; id: string; name: string }

/** The answer for any owner. A card's view has habits and no stories; a persona's or world's view has stories and no habits. */
export interface MemoryView extends Omit<CardMemoryView, 'cardId' | 'habitsTokens' | 'habitsBudget'> {
  kind?: MemoryKind
  cardId?: string
  ownerId?: string
  name?: string
  habitsTokens?: number
  habitsBudget?: number
  /** A persona's or world's: the chats a story can still be taken from, newest first. A source whose chatId is not here lost its chat. */
  chats?: MemChat[]
  /** A persona's or world's: what the memory costs in a prompt now, and the room it is given. */
  tokens?: number
  budget?: number
}

/** The patch a persona's or world's memory takes: stories with arc and facts lines, and the room. */
export type MemoryPatch = { source?: { id: string; on?: boolean; line?: MemLinePatch }; inject?: { enabled?: boolean; maxTokens?: number } }

const sharedBody = (o: MemoryOwner, rest: object) => JSON.stringify({ kind: o.kind, id: o.id, ...rest })

export const fetchMemory = (o: MemoryOwner): Promise<MemoryView> =>
  o.kind === 'card' ? fetchCardMemory(o.id) : j<MemoryView>(`/litopys/memory?kind=${q(o.kind)}&id=${q(o.id)}`)

export const putMemory = (o: MemoryOwner, patch: MemoryPatch | Parameters<typeof putCardMemory>[1]): Promise<MemoryView> =>
  o.kind === 'card' ? putCardMemory(o.id, patch as Parameters<typeof putCardMemory>[1]) : j<MemoryView>('/litopys/memory', { method: 'PUT', body: sharedBody(o, patch) })

/** The stories of a persona or a world (a card keeps none: the route refuses it). */
export const deleteMemorySource = (o: MemoryOwner, sourceId: string): Promise<MemoryView> =>
  j<MemoryView>(`/litopys/memory?kind=${q(o.kind)}&id=${q(o.id)}&sourceId=${q(sourceId)}`, { method: 'DELETE' })

export const previewMemory = (o: MemoryOwner, chatId: string): Promise<MemPreview> =>
  j<MemPreview>('/litopys/memory/preview', { method: 'POST', body: sharedBody(o, { chatId }) })

export const importMemory = (o: MemoryOwner, body: { chatId: string; arc: boolean; arcText?: string; facts: string[] }): Promise<MemoryView> =>
  j<MemoryView>('/litopys/memory/import', { method: 'POST', body: sharedBody(o, body) })

// ---- how a character changed (#396): the living portrait, characters/<id>/growth.json, served by the agents plugin (/agents/growth)

export type GrowthSection = 'background' | 'relationships' | 'personality' | 'cognition' | 'behaviors' | 'goals' | 'trauma' | 'closeness' | 'sexuality' | 'other'
export type GrowthKind = 'changed' | 'except' | 'added'

/** One block of the portrait, written like the card's own text. An agent proposes; nothing is used until the user accepts. */
export interface GrowthEntry {
  id: string
  section: GrowthSection
  /** changed = updates what the card says; except = holds only with one person (`toward`), the card stays true with everyone else; added = something new. */
  kind: GrowthKind
  /** An exception: the person it is about. */
  toward?: string
  title?: string
  text: string
  /** A few words: what in the card this replaces (when the card does not say them word for word). */
  basis?: string
  /** The card's own sentences this block replaces; they are left out of the prompt unless `cut` is false. */
  quote?: string
  /** The quote is items of a list line of the Profile ("Flaws: a, b"): the line's label. Only those items are left out. */
  list?: string
  cut?: false
  /** Sentences it quoted before the card's text changed; one of them counts again when the card says it again. */
  former?: { quote: string; list?: string }[]
  /** The id of a block that also acts in other chats and says the same sentence: where this one acts, that one is not sent. */
  over?: string
  /** A card that voices several characters keeps a portrait of each: the one this block is about. None = the card as a whole (#450). */
  of?: string
  /** Older texts of this block, newest first (up to 3). */
  prev?: string[]
  /** A proposal that revises this accepted block: accepting it merges into that block. */
  revises?: string
  /** A proposal the user put beside the others: it replaces no block. */
  beside?: true
  on: boolean
  state: 'proposed' | 'accepted'
  origin: 'agent' | 'user'
  agent?: string
  from?: { chatId: string; title: string; at: number }
  /** Where the block acts (#450): 'story' = the chat it came from, the chats that continue it and the ones in `chats`; none = every chat of the card. */
  scope?: 'story'
  /** A story block: chats the user added to it. */
  chats?: string[]
  /** Chats where the block is switched off, whatever its scope. */
  skip?: string[]
  /** A story block: the chats that continue the chat it came from (the server reads the chat links). */
  continues?: string[]
  at: number
}

/** Why a block acts in a chat, or not (#450). */
export type GrowthReach = 'card' | 'source' | 'continues' | 'chosen' | 'skipped' | 'none'

/** Where the card says what a block quotes: the field, the words around it on the same line, and what the quote costs. */
export interface GrowthCite { field: 'description' | 'personality' | 'scenario'; before: string; quote: string; after: string; tokens: number; /** the sentence is one of the Summary the card sends: the block takes its place there (#678) */ summary?: true }

/** The Summary as a chat gets it (#678): per character with a changed sentence, the text in pieces; `was` is what a piece replaced and `ids` whose text it is. */
export interface GrowthSummary { people: { name: string; pieces: { text: string; was?: string; ids?: string[] }[] }[]; count: number; /** what the changes add (or save) in tokens */ tokens: number }

export interface GrowthView {
  /** What each block takes of the room, by block id. */
  cost?: Record<string, number>
  /** Accepted blocks that are on but do not fit the room. */
  left?: string[]
  /** The card around each block's quote; a block with a quote and none here: the card no longer says it. */
  cites?: Record<string, GrowthCite>
  /** Only on a card that sends a Summary: its text as the asked chat gets it. */
  summary?: GrowthSummary
  /** Blocks that stand in that text; they take nothing of the room. */
  placed?: string[]
  /** Blocks not sent because another block of this story says their sentence anew. */
  anew?: string[]
  growth: { v: 2; next: number; entries: GrowthEntry[]; inject: { enabled: boolean; maxTokens: number; remind?: boolean } }
  /** The section names in the order the portrait shows them. */
  sections: GrowthSection[]
  /** The characters this card voices (its souls), when it voices several; absent for a card that is one character (#450). */
  cast?: string[]
  /** What the portrait costs in a prompt now: tokens used of the room, blocks sent / left out for lack of room / live (accepted and on). */
  tokens: { used: number; room: number; sent: number; omitted: number; live: number }
  /** The part exactly as the prompt gets it ('' when nothing would be sent). With a chat asked for: as that chat gets it. */
  text?: string
  /** Only when a chat was asked for: why each block acts there or not, by block id (#450). */
  reach?: Record<string, GrowthReach>
}

/** The fields of a block the user writes or edits. */
export interface GrowthFields { section: GrowthSection; kind: GrowthKind; title?: string; text: string; basis?: string; of?: string; toward?: string }

export type GrowthPatch =
  /** `scope: 'story'` with `chatId` writes the block for that chat's story only (#542); without it, every chat */
  | ({ op: 'add'; scope?: 'story'; chatId?: string } & GrowthFields)
  | { op: 'accept'; id: string }
  /** which accepted block a proposal takes the place of; no `target` = none, it goes beside them */
  | { op: 'replace'; id: string; target?: string }
  | ({ op: 'edit'; id: string } & Partial<GrowthFields>)
  | { op: 'on'; id: string; on: boolean }
  | { op: 'delete'; id: string }
  | { op: 'revert'; id: string }
  | { op: 'cut'; id: string; cut: boolean }
  | { op: 'scope'; id: string; scope: 'card' | 'story' }
  | { op: 'chat'; id: string; chatId: string; apply: boolean }
  | { op: 'inject'; enabled?: boolean; maxTokens?: number; remind?: boolean }

export const GROWTH_TEXT_MAX = 1200
export const GROWTH_TITLE_MAX = 80
export const GROWTH_BASIS_MAX = 500
export const GROWTH_TOWARD_MAX = 60
export const GROWTH_MIN_TOKENS = 100
export const GROWTH_MAX_TOKENS = 8000

/** The portrait of a card; with a chat, the numbers and `text` are what THAT chat is sent and `reach` says why (#450). */
export const loadGrowth = (cardId: string, chatId?: string) => j<GrowthView>(`/agents/growth?cardId=${q(cardId)}${chatId ? `&chatId=${q(chatId)}` : ''}`)

export const putGrowth = (cardId: string, patch: GrowthPatch, forChat?: string) =>
  j<GrowthView>('/agents/growth', { method: 'PUT', body: JSON.stringify({ cardId, ...(forChat ? { forChat } : {}), ...patch }) })

/** Why a block acts in a chat, from the block alone (the server's `continues` list stands for the chat links). Mirrors the plugin's `growthReach`. */
export function growthReach(e: Pick<GrowthEntry, 'scope' | 'from' | 'chats' | 'skip' | 'continues'>, chatId: string): GrowthReach {
  if (e.skip?.includes(chatId)) return 'skipped'
  if (e.scope !== 'story' || !e.from?.chatId) return 'card'
  if (e.from.chatId === chatId) return 'source'
  if (e.continues?.includes(chatId)) return 'continues'
  if (e.chats?.includes(chatId)) return 'chosen'
  return 'none'
}
export const growthActs = (r: GrowthReach) => r !== 'skipped' && r !== 'none'

/** One model call: which sentence of the card the block replaces. `found` false when the card says no such thing. */
export const locateGrowth = (cardId: string, id: string, forChat?: string) =>
  j<GrowthView & { found: boolean }>('/agents/growth/locate', { method: 'POST', body: JSON.stringify({ cardId, id, ...(forChat ? { forChat } : {}) }) })

/** One model call for every block whose sentence the card no longer says: `found` of `asked` have a new one. */
export const locateAllGrowth = (cardId: string, forChat?: string) =>
  j<GrowthView & { found: number; asked: number }>('/agents/growth/locate', { method: 'POST', body: JSON.stringify({ cardId, all: true, ...(forChat ? { forChat } : {}) }) })

/** The hand button: one bigger look at a chat of this card; up to 4 blocks come back as proposals. `added` is how many were stored. */
export const updateGrowthFromStory = (cardId: string, chatId: string) =>
  j<GrowthView & { added: number; refused: string[] }>('/agents/growth/update', { method: 'POST', body: JSON.stringify({ cardId, chatId }) })
