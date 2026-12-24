// Types and fetchers for the Library (Litopys plugin routes: GET /litopys/chats,
// GET /litopys/chat?chatId=, config, rebuild, and the M4a editing routes).
import { ApiError, j } from '@/lib/engine'

export interface LitWorker {
  lastRunAt: number
  ok: boolean
  /** The message ids of the last scene; the numbers are 1-based, 0 = no longer in the chat. */
  lastScene?: { from: string; to: string; fromNo?: number; toNo?: number }
  error?: string
  ms?: number
  /** After a failure: epoch ms before which the worker does not try this chat again. */
  retryAt?: number
  /** M4a+: closed scenes still waiting for a chapter (in the chat list: as of the last tick). */
  next?: number
  /**
   * working: a request is out (inFlight); retry: failed, waits for retryAt; idle: nothing left;
   * queued: work left, the worker is on another chat or the next tick is due; stalled: work left
   * and nothing moved for 3 minutes or more (the model or the engine may be down).
   */
  state?: LitWorkerState
  /** stalled only: ms since anything moved. */
  stalledFor?: number
  /** When the last chapter was written. */
  lastProgressAt?: number
  /** The request in flight: the scene's message ids and 1-based numbers, and since when (epoch ms). */
  inFlight?: { from: string; to: string; fromNo: number; toNo: number; since: number }
  /** true while this is the worker of a rebuild in progress. */
  rebuild?: boolean
  /** #691: closed scenes the model would not write after several tries; they wait for a Retry (numbers are 0 in the chat list). */
  refused?: { from: string; to: string; fromNo: number; toNo: number; tries: number; at: number; error: string }[]
}

export type LitWorkerState = 'working' | 'retry' | 'idle' | 'queued' | 'stalled'

export interface LitChatItem {
  id: string
  title: string
  /** The character's or the group's name; '' when unknown. */
  name: string
  /** The chat this one was forked from (M4c map), null when it is not a fork. */
  parentChatId: string | null
  /** 0.9.2: the earlier chat this one continues (a link the user set; it gets that story as backstory), null when none. */
  continues: string | null
  updatedAt: number
  hasData: boolean
  chapters: number
  /** Active facts only. */
  facts: number
  /** Pending proposals only. */
  proposals: number
  /** Pending proposals by the reason they wait (#184 P5); absent on an older plugin or when none has one. */
  why?: Record<string, number>
  worker: LitWorker | null
}

/** What one character remembers of a scene (#99): written by the chapter worker, or by hand. */
export interface LitView { who: string; text: string }

export interface LitChapter {
  id: string
  /** message ids of its range (M4d: "Open the messages") */
  from: string
  to: string
  label: string
  text: string
  kind: 'scene' | 'part' | 'merged'
  /** How many messages it covers. */
  count: number
  /** 1-based message numbers of the range; 0 when the messages are gone. */
  fromNo: number
  toNo: number
  place?: string
  at: number
  stale: boolean
  edited: boolean
  /** the reader set this scene apart by hand (Save as a scene) */
  marked?: boolean
  /** #99: what each character of the scene remembers (at most 8); missing when the worker wrote none */
  views?: LitView[]
}

/** M4d: neighbouring older chapters merged into one summary. The insert takes a fresh arc in place of its chapters. */
export interface LitArc {
  id: string
  /** member chapter ids, in story order */
  chapterIds: string[]
  label: string
  text: string
  /** 1-based message numbers from the first member's start to the last member's end; 0 = gone */
  fromNo: number
  toNo: number
  at: number
  /** a member changed since the merge: the insert uses the chapters until the worker merges it again */
  stale: boolean
  model?: string
}

/** 'ask': the Library offers a merge; 'auto': Litopys merges by itself; 'off': no new arcs. */
export type LitArcMode = 'ask' | 'auto' | 'off'

/** A run of chapters: ids and the 1-based message numbers it spans. */
export interface LitArcRun {
  chapterIds: string[]
  chapters: number
  fromNo: number
  toNo: number
}

export interface LitArcState {
  mode: LitArcMode
  /** newest chapters before the cut kept whole */
  keep: number
  /** tokens the older chapters may take before a merge is offered */
  threshold: number
  /** tokens the older chapters take now (an arc counted once, in place of its chapters) */
  tokens: number
  /** how many chapters before the cut are "older" (all but the newest keep) */
  older: number
  /** mode ask, over the threshold, not snoozed, nothing queued: the notice offers this run */
  suggested: (LitArcRun & { fromChapter: string; toChapter: string; tokens: number }) | null
  /** the merge the user asked for, waiting for the worker */
  queued: LitArcRun | null
  /** the arc request in flight */
  working: { chapters: number; fromNo: number; toNo: number; since: number; rewrite: boolean } | null
  /** the last arc request failed; the worker tries again after retryAt */
  error: { error: string; retryAt: number } | null
  /** "Not now" holds until the older part grows by another threshold */
  snoozed: boolean
}

/** A scene the user deleted and kept out of the record (1-based message numbers). */
export interface LitSkipped {
  fromNo: number
  toNo: number
}

export type LitFactType = 'event' | 'trait' | 'change' | 'relation' | 'world' | 'plan' | 'belief'
export type LitFactWeight = 'everyday' | 'important' | 'key'
export type LitFactStatus = 'active' | 'retired' | 'superseded'

/** Where a fact was told (#153): the scene's place among the chapters (1-based, `of` in all) and the Dashboard clock then. */
export interface LitAnchor {
  scene?: number
  of?: number
  chapter?: string
  day?: number
  date?: string
  time?: string
  approx?: boolean
}

export interface LitFact {
  id: string
  text: string
  subject: string
  knownBy: string[] | 'all'
  /** #416: names that only suspect the fact (never also in knownBy) */
  suspectedBy?: string[]
  /** #449: names that hold proof (a letter, a photo, a witness); each also knows the fact */
  provenBy?: string[]
  /** #416: those who know keep it from the others */
  secret?: boolean
  type: LitFactType
  weight: LitFactWeight
  pinned: boolean
  pinProposed?: boolean
  /** #694: true, but told to the model only when the scene speaks of it (never together with a pin) */
  quiet?: boolean
  /** #694: the question it answers when only one answer can hold ("home", "owner: silver key"); a newer answer takes its place */
  slot?: string
  /** #694: the earlier answer this one took the place of */
  replaces?: string
  status: LitFactStatus
  supersedes?: string
  /** The one earlier fact this one came from (#178); stays readable when that fact is retired or replaced. */
  because?: string
  /** chapter | user | dashboard | migrated | merge */
  origin?: string
  /** The user changed it: the worker only proposes changes to it. */
  edited?: boolean
  /** Retired by a merge into this fact. */
  mergedInto?: string
  /** A merged fact: the facts it replaced. */
  merges?: string[]
  /** #153, #275: a merged fact, where its parts were told (scene order, story clock) */
  whens?: LitAnchor[]
  /** Where it came from: message ids and the chapter id (null for user facts). */
  src?: { from: string | null; to: string | null; chapter?: string }
  /** #689: later messages its present words speak for (a merge's parts, the chapter that reworded it); it stands at the latest. */
  asOf?: string[]
  at: number
  updatedAt: number
}

export interface LitProposal {
  id: string
  op: 'merge' | 'retire' | 'rewrite' | 'pin' | 'add'
  targets: string[]
  text?: string
  /** #153, #275: a merge, where its parts were told */
  whens?: LitAnchor[]
  /** why it waits for the user (#184 P5): widens, protected, kind, change, belief or contradicts; absent when it simply waits */
  why?: string
  /** an `add` proposal: the facts it would add (drafts without ids) */
  facts?: { text: string; subject?: string; type?: string; holder?: string; knownBy?: string[] | 'all' }[]
  reason?: string
  status: LitProposalStatus
  /** The chapter whose writing produced it. */
  chapter?: string
  at?: number
  settledAt?: number
  /** quiet mode applied it by itself (status 'accepted'); an Undo may take it back */
  auto?: boolean
  /** the Undo was used (status 'rejected') */
  undone?: boolean
}

export type LitProposalStatus = 'pending' | 'accepted' | 'rejected' | 'expired'

export type LitActivityKind =
  | 'fact.add' | 'fact.edit' | 'fact.pin' | 'fact.unpin' | 'fact.quiet' | 'fact.unquiet' | 'fact.retire' | 'fact.restore' | 'fact.delete'
  | 'chapter.edit' | 'chapter.rewrite' | 'chapter.delete' | 'chapter.write' | 'chapter.gone' | 'scene.retry' | 'scene.leave'
  | 'proposal.accept' | 'proposal.reject' | 'proposal.auto' | 'proposal.undo'
  | 'worker.fail' | 'import' | 'notes.move' | 'belief.move' | 'belief.end' | 'rebuild.start' | 'rebuild.finish'
  | 'arc.ask' | 'arc.write' | 'arc.rewrite' | 'arc.delete' | 'arc.drop' | 'arc.fail'
  | 'consolidate.ask' | 'consolidate.done' | 'consolidate.fail'
  | 'summary.ask' | 'summary.done' | 'summary.fail'
  | 'habit.seen' | 'habit.earn' | 'habit.accept'
  | 'scene.mark' | 'scene.unmark' | 'chat.config'
  | 'turn.add' | 'turn.edit' | 'turn.remove' | 'turn.undo' | 'turn.stance' | 'turn.accept' | 'turn.dismiss'

/**
 * One line of the Activity tab (newest LAST in the array). text is an English sentence (fallback);
 * data holds the values for the UI's own words, by kind:
 * fact.*: { text } · chapter.edit / chapter.rewrite: { label } · chapter.delete: { label, keepGone } ·
 * chapter.write: { label, from, to, facts, proposals, rewrite } · proposal.*: { op, text } ·
 * worker.fail: { error } · import / notes.move: { n } · rebuild.finish: { chapters, facts } · rebuild.start: none ·
 * arc.ask: { chapters } · arc.write: { label, chapters, from, to, rewrite } · arc.rewrite / arc.delete / arc.drop: { label } ·
 * arc.fail: { error } · turn.*: { text } (turn.stance: { who, line }).
 */
export interface LitActivity {
  at: number
  by: 'user' | 'worker' | 'rebuild' | 'sweep' | 'notes'
  kind: LitActivityKind | string
  text: string
  ids: string[]
  data?: Record<string, string | number | boolean>
}

/**
 * A turning point (#288): an event the story turns on, kept almost word for word. `stances` is how the people it touched feel
 * about it (name -> one line, at most 6, 120 characters each). A later one may undo it (`overriddenBy`; it stays, marked).
 * `pending` is what the automatic worker wanted to change in one the user wrote or edited and did not apply: the user answers it.
 */
export type LitTurnPending =
  | { kind: 'override'; by: string; reason?: string; at: number }
  | { kind: 'stance'; who: string; line: string; reason?: string; at: number }

export interface LitTurn {
  id: string
  /** 2 to 4 sentences, at most 450 characters */
  text: string
  chapterId?: string | null
  cast?: string[]
  knownBy: string[] | 'all'
  stances: Record<string, string>
  /** chapter: found by the worker · mark: the user marked a chapter · user: written by the user */
  origin: 'chapter' | 'mark' | 'user'
  edited?: true
  /** it retells a lie told in the scene (#184 P4): `believers` take it as true, `liar` told it */
  untrue?: true
  liar?: string
  believers?: string[]
  /** the later turning point that undid this one */
  overriddenBy?: string
  overrides?: string
  pending?: LitTurnPending[]
  at: number
  updatedAt: number
}

/** A habit a character showed in this chat (#106): a candidate (proposed, seen once) or an earned habit (active, acts in this chat). */
export interface LitHabit {
  id: string
  /** the character it belongs to */
  who: string
  name: string
  /** 1 to 6 lines joined by a newline */
  rule: string
  when: string
  status: 'proposed' | 'active'
  on: boolean
  /** in how many different chapters it showed */
  seen: number
  chapters: string[]
  /** the last three sightings: a short quote and the chapter id */
  evidence: { text: string; chapter: string }[]
  origin: 'chapter'
  /** when it was earned (epoch ms) */
  earnedAt?: number
  /** copied to the character's card */
  kept?: { cardId: string; at: number }
  edited?: boolean
}

export interface LitChat {
  chatId: string
  title: string
  name: string
  /** Messages on the chat's active line. */
  messages: number
  hasData: boolean
  migrated: boolean
  chapters: LitChapter[]
  facts: LitFact[]
  /** #288 turning points; missing from a plugin before it */
  turns?: LitTurn[]
  proposals: LitProposal[]
  /** habits the characters showed (rejected ones left out); missing from an engine before #106 */
  habits?: LitHabit[]
  /** The scene in progress (never compressed); sceneFromNo is 1-based, 0 = unknown. */
  scene: { openFrom: string | null; label?: string }
  sceneFromNo: number
  worker: LitWorker & { facts?: { got: number; added: number; skipped: number } } | null
  cut: { count: number; upTo: string | null }
  /** arcs: M4d, missing in inserts made before arcs */
  lastInsert: { at: number; tokens: number; facts: number; chapters: number; arcs?: number; cut: number; full?: boolean } | null
  rebuildScenes: number
  rebuilding: { chapters: number; startedAt: number } | null
  /** M4a */
  activity: LitActivity[]
  skipped: LitSkipped[]
  /** scenes the reader set apart by hand (1-based message numbers); missing from an engine before #118 */
  marks?: { id: string; fromNo: number; toNo: number; title?: string }[]
  /** #122: what this chat sets for itself and what the Library settings give every other chat; missing from an engine before it */
  chatConfig?: LitChatConfig
  globalConfig?: Required<Pick<LitChatConfig, 'recentMessages' | 'pinLimit' | 'cutMode' | 'sceneKeep'>> & { scene: { minMessages: number; maxMessages: number } }
  pinLimit: number
  rev: number
  /** M4d */
  arcs: LitArc[]
  arcState: LitArcState
  /** #51; missing from an engine before it */
  consolidate?: LitConsolidate
  /** Suggest scenes: the messages in no scene, and the model's proposed scenes; missing from a plugin before it */
  sceneSuggest?: LitSceneSuggest
}

/** One scene the model proposed, by message number (from 1) and id. */
export interface LitSuggestedScene {
  id: string
  from: string
  to: string
  fromNo: number
  toNo: number
  title: string
  why: string
}

/** Suggest scenes: `free` counts messages no scene or chapter holds; `scenes` is filled when state is done. */
export interface LitSceneSuggest {
  free: number
  state: 'idle' | 'working' | 'done' | 'failed'
  scenes: LitSuggestedScene[]
  error: string
  at: number
  /** the worker asked by itself (the chat's switch), not the reader; absent from a plugin before #354 */
  auto?: boolean
}

/** #51 Consolidate facts: batches is the run's size, next the batch being read (0-based). */
export interface LitConsolidate {
  active: number
  min: number
  state: 'idle' | 'working' | 'done' | 'failed'
  batches: number
  next: number
  proposed: number
  error: string
  at: number
}

/** The texts the user can change and restore. */
export type LitPromptKey = 'chapter' | 'arc' | 'summary' | 'remembers' | 'continues'

/** The settings one chat may keep for itself (#122); a missing key follows the Library's Litopys settings. */
export interface LitChatConfig {
  scene?: { minMessages?: number; maxMessages?: number }
  recentMessages?: number
  pinLimit?: number
  cutMode?: 'fit' | 'scenes'
  sceneKeep?: number
  /** #354: the worker proposes scenes by itself (they wait in the Scenes card); off when absent */
  autoScenes?: boolean
}

export interface LitConfig {
  enabled: boolean
  model: string
  recentMessages: number
  /** #283: when above 0, the direct tail is the newest messages that fit this many tokens instead of `recentMessages` of them; missing from an older plugin */
  recentTokens?: number
  /** 'fit' (default): the model's window decides what leaves the prompt; 'scenes': whole scenes leave once a chapter holds them */
  cutMode?: 'fit' | 'scenes'
  /** direct messages kept after the cut scenes in 'scenes' mode, from 2 */
  sceneKeep?: number
  /** when the chat's request-size popup offers a new chat (#261): 'auto' = 60% of the model's window, 'tokens' = promptAlertTokens, 'off' = never */
  promptAlert?: 'auto' | 'tokens' | 'off'
  promptAlertTokens?: number
  /** #263: the earlier chat moves to the Archive when another chat continues it; default on, absent from an older plugin */
  archiveOnContinue?: boolean
  scene: { minMessages: number; maxMessages: number }
  pinLimit: number
  insert: boolean
  budget: number
  /** 'auto': the size is a share of the model's context window (wave 2); 'fixed' or absent: `budget` */
  budgetMode?: 'fixed' | 'auto'
  /** 0.9.2: the most a linked earlier chat's story may take as backstory, 0 = none */
  linkBudget: number
  /** #288: the far part's share of the backstory budget, percent (5 to 40) */
  farShare?: number
  /** #288: active turning points shown across a chain (3 to 30) */
  turnsShown?: number
  chapter: string
  /** M4d arcs; arcThreshold 0 = twice the budget */
  arcMode: LitArcMode
  /** #543: chapters ride while they fit; arcs only when they do not (default on) */
  arcsWhenNeeded?: boolean
  /** 'pending': the Library offers to switch arcs to automatic, once (an install that kept "ask") */
  arcNotice?: 'pending' | 'done'
  /** 'ask': every proposal waits for a click; 'risky': every one is applied by itself and can be undone except the risky ones; 'quiet': a pin or a rewrite is applied by itself and can be undone */
  proposals?: 'ask' | 'risky' | 'quiet'
  /** Consolidate facts by itself after 15 facts written since its last pass (#488); null/absent = on only while proposals are quiet */
  autoConsolidate?: boolean | null
  /** Consolidate may also fold small everyday facts into one (#488); off when absent */
  foldFacts?: boolean
  arcKeep: number
  arcThreshold: number
  arcSizeMin: number
  arcSizeMax: number
  arcWords: number
  arc: string
  /** #113: the prompt of the story summary for a persona's or a world's memory */
  summary?: string
  /** #113: the sentence each memory part opens with (a missing one is the plugin's default) */
  remembers?: string
  continues?: string
  /** #106: look for habits in scenes (default on), and in how many different scenes a habit becomes a habit (1 to 5, default 2); missing from an older plugin */
  habits?: boolean
  habitsEarnAfter?: number
  recollectBudget?: number
  /** the longest one person's recollection of a scene, in characters (150 to 1000, default 300); missing from an older plugin */
  recollectChars?: number
  /** #99: the chapter worker also writes what each character remembers of a scene (default on); missing from an older plugin */
  recollections?: boolean
  /** #184: missing vectors of chats and Data Bank files are asked for by themselves once embedding works (default on; a target over 300,000 tokens stays a button); missing from an older plugin */
  autoEmbed?: boolean
  /** #184: a "who knows what" brief for a reply that voices several characters (default on); missing from an older plugin */
  castKnowledge?: boolean
  /** #289: the recent messages a speaking character was not present for leave their prompt (default `groups`: a group's replies only); missing from an older plugin */
  presenceCut?: 'groups' | 'all' | 'off'
  /** #415: a short line after each player message of a scene with someone in touch from elsewhere (default on); missing from an older plugin */
  remoteNote?: boolean
  /** #416: the chapter worker also notes who only suspects a fact and which facts are kept secret (default on); missing from an older plugin */
  suspects?: boolean
  /** #184: the chapter worker also writes search words (`also`) for new facts and chapters (default on); missing from an older plugin */
  searchWords?: boolean
  /** #184: on top of the brief, the narrator writes a hidden plan first (default off); missing from an older plugin */
  hiddenPlan?: boolean
  /** #184: add one or two word-for-word passages of the earlier chats this chat continues (default on since 4.101.0); missing from an older plugin */
  verbatim?: boolean
  /** the most tokens those passages may take (150 to 1200, default 400); missing from an older plugin */
  verbatimBudget?: number
  /** #264 door B: the scene's vector may also open an old chapter (off by default) */
  verbatimMeaning?: boolean
  /** which prompts differ from the default (4.34; absent on an older plugin) */
  custom?: string[]
}

export const fetchLitChats = () => j<{ items: LitChatItem[]; total: number }>('/litopys/chats')
export const fetchLitChat = (chatId: string) => j<LitChat>(`/litopys/chat?chatId=${encodeURIComponent(chatId)}`)
export const fetchLitConfig = () => j<LitConfig>('/litopys/config')
/** Fired after the Litopys settings were saved, so a view that reads them (the chat's request-size button) can read them again. */
export const LIT_CONFIG_EVENT = 'rp-litopys-config'
export const putLitConfig = (patch: Record<string, unknown>) =>
  j<LitConfig>('/litopys/config', { method: 'PUT', body: JSON.stringify(patch) }).then((c) => {
    window.dispatchEvent(new CustomEvent(LIT_CONFIG_EVENT))
    return c
  })
/** Both prompts back to the default, or only `key`. */
export const deleteLitPrompts = (key?: LitPromptKey) =>
  j<LitConfig>(`/litopys/config/prompts${key ? `?key=${key}` : ''}`, { method: 'DELETE' })
export const rebuildLitChat = (chatId: string) => j<{ scenes: number }>('/litopys/rebuild', { method: 'POST', body: JSON.stringify({ chatId }) })

// ---------- M4a editing: every call answers the whole chat view ----------
const post = <T>(path: string, body: Record<string, unknown>) => j<T>(path, { method: 'POST', body: JSON.stringify(body) })

export interface LitFactFields {
  text?: string
  subject?: string
  knownBy?: string[] | 'all'
  suspectedBy?: string[]
  provenBy?: string[]
  secret?: boolean
  type?: LitFactType
  weight?: LitFactWeight
}

export const addLitFact = (chatId: string, fields: LitFactFields & { text: string }) => post<LitChat>('/litopys/facts', { chatId, op: 'add', ...fields })
export const editLitFact = (chatId: string, id: string, fields: LitFactFields) => post<LitChat>('/litopys/facts', { chatId, op: 'edit', id, ...fields })
/** replace: a pinned fact of the same subject to unpin in the same write (after the pin limit dialog). */
export const pinLitFact = (chatId: string, id: string, replace?: string) => post<LitChat>('/litopys/facts', { chatId, op: 'pin', id, ...(replace ? { replace } : {}) })
export const unpinLitFact = (chatId: string, id: string) => post<LitChat>('/litopys/facts', { chatId, op: 'unpin', id })
export const quietLitFact = (chatId: string, id: string, on: boolean) => post<LitChat>('/litopys/facts', { chatId, op: on ? 'quiet' : 'unquiet', id })
export const retireLitFact = (chatId: string, id: string) => post<LitChat>('/litopys/facts', { chatId, op: 'retire', id })
export const restoreLitFact = (chatId: string, id: string) => post<LitChat>('/litopys/facts', { chatId, op: 'restore', id })
export const deleteLitFact = (chatId: string, id: string) => post<LitChat>('/litopys/facts', { chatId, op: 'delete', id })

/** #288 turning points: every call answers the whole chat view. */
export interface LitTurnFields {
  text?: string
  knownBy?: string[] | 'all'
  stances?: Record<string, string>
  /** false: it was not a lie after all */
  untrue?: false
}
export const addLitTurn = (chatId: string, fields: LitTurnFields & { text: string }) => post<LitChat>('/litopys/turns', { chatId, op: 'add', ...fields })
/** 409 "already marked" when that chapter is already a turning point. */
export const markLitTurn = (chatId: string, chapterId: string) => post<LitChat>('/litopys/turns', { chatId, op: 'mark', chapterId })
export const editLitTurn = (chatId: string, id: string, fields: LitTurnFields) => post<LitChat>('/litopys/turns', { chatId, op: 'edit', id, ...fields })
/** What this one undid becomes active again. */
export const removeLitTurn = (chatId: string, id: string) => post<LitChat>('/litopys/turns', { chatId, op: 'remove', id })
/** `by` = the later turning point that undid `id`; without it the turning point is put back. */
export const undoLitTurn = (chatId: string, id: string, by?: string) => post<LitChat>('/litopys/turns', { chatId, op: 'undo', id, ...(by ? { by } : {}) })
/** Answer one waiting item: an override by the turning point `by`, or a stance change of `who`. accept false keeps the turning point as it is. */
export const resolveLitTurn = (chatId: string, id: string, item: { kind: 'override'; by: string } | { kind: 'stance'; who: string }, accept: boolean) =>
  post<LitChat>('/litopys/turns', { chatId, op: 'resolve', id, accept, ...item })
export const isAlreadyMarked = (e: unknown) => e instanceof ApiError && e.status === 409 && e.message === 'already marked'

export const editLitChapter = (chatId: string, id: string, fields: { label?: string; text?: string; views?: LitView[] }) => post<LitChat>('/litopys/chapters', { chatId, op: 'edit', id, ...fields })
export const rewriteLitChapter = (chatId: string, id: string) => post<LitChat>('/litopys/chapters', { chatId, op: 'rewrite', id })
/** keepGone: the worker never writes a chapter for these messages again; they still leave the prompt. */
/** Set messages apart as a scene of their own (message ids), or take that mark off. */
export const markLitScene = (chatId: string, from: string, to: string) => post<LitChat>('/litopys/scenes', { chatId, op: 'mark', from, to })
/** Set this chat's own settings, or `null` to go back to the Library's. */
export const setLitChatConfig = (chatId: string, config: LitChatConfig | null) => post<LitChat>('/litopys/chat-config', { chatId, config })
/** Save several scenes at once (the suggested ones the reader kept): all or none. */
export const markLitScenes = (chatId: string, ranges: { from: string; to: string; title?: string }[]) => post<LitChat>('/litopys/scenes', { chatId, op: 'mark-many', ranges })
export const suggestLitScenes = (chatId: string) => post<LitChat>('/litopys/scenes', { chatId, op: 'suggest' })
export const cancelSuggestLitScenes = (chatId: string) => post<LitChat>('/litopys/scenes', { chatId, op: 'suggest-cancel' })
export const clearSuggestLitScenes = (chatId: string) => post<LitChat>('/litopys/scenes', { chatId, op: 'suggest-clear' })
/** #691: ask again for a scene the model refused, or keep its messages out of the record. */
export const retryLitScene = (chatId: string, from: string, to: string) => post<LitChat>('/litopys/scenes', { chatId, op: 'retry', from, to })
export const leaveLitScene = (chatId: string, from: string, to: string) => post<LitChat>('/litopys/scenes', { chatId, op: 'leave', from, to })
export const unmarkLitScene = (chatId: string, id: string) => post<LitChat>('/litopys/scenes', { chatId, op: 'unmark', id })
export const deleteLitChapter = (chatId: string, id: string, keepGone: boolean) => post<LitChat>('/litopys/chapters', { chatId, op: 'delete', id, keepGone })

/** M4d arcs. merge: from/to = the first and last chapter ids of the run (a suggestion's fromChapter/toChapter). */
export const mergeLitArc = (chatId: string, from: string, to: string) => post<LitChat>('/litopys/arcs', { chatId, op: 'merge', from, to })
/** #51: start or stop a Consolidate facts run. */
export const startLitConsolidate = (chatId: string) => post<LitChat>('/litopys/consolidate', { chatId, op: 'start' })
export const cancelLitConsolidate = (chatId: string) => post<LitChat>('/litopys/consolidate', { chatId, op: 'cancel' })
/** Cancels a queued merge (also holds the offer like Not now). */
export const cancelLitArc = (chatId: string) => post<LitChat>('/litopys/arcs', { chatId, op: 'cancel' })
/** "Not now": the offer comes back when the older chapters grow by another threshold. */
export const snoozeLitArc = (chatId: string) => post<LitChat>('/litopys/arcs', { chatId, op: 'snooze' })
export const rewriteLitArc = (chatId: string, id: string) => post<LitChat>('/litopys/arcs', { chatId, op: 'rewrite', id })
/** The arc goes; its chapters stay and ride the insert again. */
export const deleteLitArc = (chatId: string, id: string) => post<LitChat>('/litopys/arcs', { chatId, op: 'delete', id })

export const acceptLitProposal = (chatId: string, id: string, replace?: string) => post<LitChat>('/litopys/proposals', { chatId, id, op: 'accept', ...(replace ? { replace } : {}) })
export const rejectLitProposal = (chatId: string, id: string) => post<LitChat>('/litopys/proposals', { chatId, id, op: 'reject' })
/** Takes back a proposal the plugin applied by itself (quiet mode). Refuses when the fact changed since. */
export const undoLitProposal = (chatId: string, id: string) => post<LitChat>('/litopys/proposals', { chatId, id, op: 'undo' })

/** #106 habits earned in a chat. keep copies an earned habit to the character's card (400 with a text when there is no card). */
export type LitHabitOp = { op: 'on'; on: boolean } | { op: 'accept' } | { op: 'reject' } | { op: 'keep' } | { op: 'edit'; name?: string; rule?: string; when?: string }
export const litHabitOp = (chatId: string, id: string, o: LitHabitOp) => post<LitChat>('/litopys/habits', { chatId, id, ...o })

// ---------- M4d: the original messages ----------
export interface LitMessage {
  id: string
  /** 1-based number on the chat's active line */
  no: number
  role: 'user' | 'char'
  name: string
  text: string
}
export interface LitSearchHit {
  id: string
  no: number
  name: string
  at: number
  /** the text around the match, with … where it was cut */
  snippet: string
  /** the chapter that holds this message, if any */
  chapter: { id: string; label: string; from: string; to: string } | null
}
/** The messages from..to (message ids, as in a chapter or a fact's src). more = the range was longer than shown. */
export const fetchLitMessages = (chatId: string, from: string, to?: string) =>
  j<{ items: LitMessage[]; more: boolean }>(`/litopys/messages?chatId=${encodeURIComponent(chatId)}&from=${encodeURIComponent(from)}${to ? `&to=${encodeURIComponent(to)}` : ''}`)
/** Plain search over the original messages (never the summaries), newest first, 20 hits. */
export const searchLitMessages = (chatId: string, q: string) =>
  j<{ hits: LitSearchHit[] }>(`/litopys/search?chatId=${encodeURIComponent(chatId)}&q=${encodeURIComponent(q)}`)

/** Portraits the user set, by lower-cased name (M4c): they win over a card or persona of the same name. */
export type LitPortraits = Record<string, { name: string; url: string }>
export const fetchLitPortraits = () => j<LitPortraits>('/litopys/portraits')
/** url: a data:image (png/jpeg/webp, small); null removes the user's portrait for that name. */
export const setLitPortrait = (name: string, url: string | null) => post<LitPortraits>('/litopys/portraits', { name, url })

/** The plugin answered 409 "pin limit": the UI opens the pin limit dialog (pinned facts of that subject are in the chat view). */
export const isPinLimit = (e: unknown) => e instanceof ApiError && e.status === 409 && e.message === 'pin limit'
/** 409 "rebuilding": chapters cannot change until the rebuild is done. */
export const isRebuilding = (e: unknown) => e instanceof ApiError && e.status === 409 && e.message === 'rebuilding'
/** Active pinned facts of a subject (case-insensitive), as the plugin counts them for the limit. */
export const pinnedOf = (facts: LitFact[], subject: string) =>
  facts.filter((f) => f.status === 'active' && f.pinned && f.subject.toLowerCase() === subject.toLowerCase())

/** 0.9.2: set the chat this one continues (from = null removes the link). Refused (400) for itself, a missing chat or a loop. */
export const setLitLink = (chatId: string, from: string | null) =>
  post<{ links: Record<string, { from: string; at: number }>; archived?: string[] }>('/litopys/links', { chatId, from })

/** The chat's character name, unless the title already says it (a new chat is titled with the name: "Dzvinka Dzvinka"). */
export const distinctName = (title: string, name: string): string => {
  const n = name.trim()
  return n && !title.toLowerCase().includes(n.toLowerCase()) ? n : ''
}

/** The backstory links the user set: chat id -> the earlier chat it continues. */
export const fetchLitLinks = () => j<{ links: Record<string, { from: string; at?: number }> }>('/litopys/links')
