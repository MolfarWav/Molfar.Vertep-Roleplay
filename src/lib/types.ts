// ─── Core domain types for the roleplay chat frontend (server-backed via lib/engine.ts) ───

import type { PlaceMapData } from './place-map'
import type { ScenarioPlace } from './scenario-place'
import type { Wardrobe } from './wardrobe'

export type ID = string

// ── Characters ──
export interface CharacterStat {
  id: ID
  name: string
  initial: number
  max: number
  color: string
}

export interface CharacterVersion {
  id: ID
  label: string
  savedAt: number
  snapshot: Partial<Character>
}

export interface AltVariant {
  id: ID
  label: string
  content: string
}

/** What a group sees of one member (all optional: absent = the card's own). */
export interface GroupMemberSettings {
  /** 0..1, wins over the card's talkativeness in this group */
  talkativeness?: number | null
  /** which opening the member brings: its group-only greetings (default), none, or that greeting of the card (0 = first message) */
  opening?: 'group' | 'none' | number
  /** dialogue colour in this group (CSS colour); empty = the card's */
  color?: string
  /** how this member sounds in the group: up to 2 speech habits and 5 sample lines */
  voice?: GroupVoice
}

/** A group's dial: off, "can" (allowed when it fits the scene) or "should" (expected). */
export type GroupDial = 'off' | 'can' | 'should'

/** A member's voice notes in a group (never in the card). */
export interface GroupVoice {
  quirks?: string[]
  lines?: string[]
}

/** groups/<id>.json. A group is not a card: it lists members and how they share a chat. */
export interface GroupConfig {
  id?: string
  name: string
  memberIds: string[]
  mode?: 'manual' | 'list' | 'natural'
  mutedIds?: string[]
  /** 'append' = all member cards join the prompt, 'swap' = speaker's only */
  generationMode?: 'swap' | 'append' | 'narrator'
  /** colour each member's dialogue in this group's chats (default on) */
  colorDialogue?: boolean
  allowSelfResponses?: boolean
  autoMode?: boolean
  autoDelaySec?: number
  openingMessage?: string
  favorite?: boolean
  /** how much the members cut in on each other: off (the default for older groups), "can" (when it fits) or "should" (expected) */
  banter?: GroupDial
  /** how much the members act on their own goals and may object or refuse: same values */
  pushback?: GroupDial
  /** quiet members get drawn back in: a bigger share of the picks, a line for a narrator group (default off for older groups) */
  spotlight?: boolean
  /** a member a reply speaks to by name answers at once, without waiting for the player: at most this many follow-up replies a turn (absent = 0) */
  answerBack?: 0 | 1 | 2
  /** the group's picture (a stored media URL or data URL); absent = the members' portraits */
  avatar?: string
  tags?: string[]
  /** a note for the user, never sent to the model */
  note?: string
  /** a standing note inside the history of this group's chats, beside the members' own depth prompts */
  depthPrompt?: Character['depthPrompt']
  /** shared scenario: replaces every member's own scenario in this group's chats */
  scenario?: string
  /** narrated openings for a new chat (the first shows, the rest are swipes) */
  openings?: string[]
  memberSettings?: Record<string, GroupMemberSettings>
  embeddedLorebookId?: string | null
  linkedLorebookIds?: string[]
  /** members' lorebooks in this group: all (default), only the current speaker's, or none */
  memberBooks?: 'all' | 'speaker' | 'off'
  /** Direction in this group's new chats: false = off (absent = on once a director model is picked; Molfar.Vertep#496) */
  direction?: boolean
  /** the genre (Direction rule set, e.g. "romcom") new chats of this group start with; absent or "" = none */
  directionSet?: string
}

/** A group chat's own turn settings (chat meta `turns`): each key set here
 *  overrides the group's default for this chat only; a missing key follows
 *  the group. `order` is the members' order in this chat. */
export interface ChatTurns {
  generationMode?: 'swap' | 'append' | 'narrator'
  mode?: 'manual' | 'list' | 'natural'
  allowSelfResponses?: boolean
  banter?: GroupDial
  pushback?: GroupDial
  spotlight?: boolean
  answerBack?: 0 | 1 | 2
  autoMode?: boolean
  autoDelaySec?: number
  mutedIds?: string[]
  order?: string[]
}

export interface Character {
  id: ID
  name: string
  avatar: string
  altAvatars: string[]
  description: string
  personality: string
  scenario: string
  firstMessage: string
  altGreetings: string[]
  /** Group-only greetings (card v3): when a group chat starts, a member
   *  carrying these opens with one of them instead of not greeting. */
  groupGreetings: string[]
  exampleDialogue: string
  systemPromptOverride: string
  postHistoryInstructions: string
  depthPrompt: { text: string; depth: number; role: 'system' | 'user' | 'assistant' }
  /** Where this card sends its scenario in a one-to-one chat (`studio.scenarioPlace`, src/lib/scenario-place.ts). Absent: the preset's Scenario section. */
  scenarioPlace?: ScenarioPlace
  creatorNotes: string
  /** Card v3 `creator_notes_multilingual`: the creator's notes by language code ("en", "ja"…), beside `creatorNotes`. */
  creatorNotesMultilingual?: Record<string, string>
  creator: string
  /** Card v3 `nickname`: what the chat calls the character; `{{char}}` reads it. Empty: the card name. */
  nickname?: string
  /** Card v3 `source`: where the card came from (links or ids). An import from a link adds that link. */
  source?: string[]
  version: string
  tags: string[]
  favorite: boolean
  folderId: ID | null
  createdAt: number
  lastChatAt: number
  embeddedLorebookId: ID | null
  linkedLorebookIds: ID[]
  colors: { name: string; dialogue: string; bubble: string }
  /** Whom a Narrator-type card speaks as: each gets a dialogue colour (empty colour = the palette's). */
  voices?: { name: string; color: string }[]
  stats: CharacterStat[]
  isGroup: boolean
  members?: ID[] // for groups
  /** for groups: the group file as the engine stores it (the group editor edits this) */
  group?: GroupConfig
  descVariants: AltVariant[]
  personalityVariants: AltVariant[]
  scenarioVariants: AltVariant[]
  versions: CharacterVersion[]
  voiceProvider: string
  voiceId: string
  /** Unknown card-spec fields preserved from import (v3 extras like
   *  nickname/assets/group_only_greetings, plus the spec extensions bag) —
   *  written back on save so round-trips never destroy card data. */
  cardExtras?: Record<string, unknown>
  gallery: { id: ID; url: string; type: 'image' | 'video'; caption: string }[]
  /** Sprites. `character` is the name of one of the card's `voices` (absent: the card itself, or sprites shared by all);
   *  `outfit` a set of clothes (absent: "default"); `view` 'portrait' | 'bust' | 'full' (absent: not said).
   *  A sprite is identified by (character, outfit, view, name), without case. */
  expressions: { name: string; url: string | null; character?: string; outfit?: string; view?: string }[]
  defaultExpression: string
  /** The outfit shown by default (`studio.outfit`); a chat's own choice (`Chat.spriteOutfits`) wins. Absent: "default". */
  outfit?: string
  /** The wardrobe base (`studio.wardrobe`, src/lib/wardrobe.ts): fixed slots. A chat keeps its own copy (`Chat.wardrobes`);
   *  only "save to card" writes back here. Absent: read from the card's Attire line until one is saved. */
  wardrobe?: Wardrobe
  characterRegexIds: ID[]
  /** Per-character CSS, applied only while one of this character's chats is open. */
  css: string
  /** A start-up summary, not the whole card: the texts, variants, versions, sprites, gallery,
   *  css and extra portraits are empty until `loadCharacter` brings the card. Never saved whole. */
  stub?: true
  /** Summary only: the first 300 characters of the description (list text and search). */
  blurb?: string
  /** Summary only: the engine's token estimate of the card's main texts. */
  tokens?: number
  /** Summary only: how many sprites (expressions with an image) the card has. */
  spriteCount?: number
  /** Summary only: the portrait is still to come (it lives inside the card as a data URL). */
  avatarLazy?: true
  /** The card file's size and change time when it was read ("size:mtime"); a whole card held in
   *  memory is fetched again only when the list brings a different one. */
  rev?: string
}

export interface Tag {
  id: ID
  name: string
  color: string
  textColor: string
  visible: boolean
  asFolder: boolean
  order: number
  /** 'persona' = a tag of the Personas section; absent = a character tag. The two lists never mix. */
  scope?: 'persona'
}

export interface Folder {
  id: ID
  name: string
  color: string
  scope: 'characters' | 'personas' | 'presets' | 'lorebooks' | 'chats' | 'backgrounds' | 'connections'
}

// ── Chats & messages ──
/** One interleaved generation segment in true arrival order: thinking, text,
 *  or a tool call with its result. Messages that used tools render these
 *  top-to-bottom, exactly as the model produced them. */
export type ToolPart =
  | { type: 'text'; text: string }
  | { type: 'thinking'; text: string; ms?: number }
  | { type: 'tool'; name: string; args: Record<string, unknown>; resultText: string; isError: boolean }

export interface Swipe {
  id: ID
  content: string
  reasoning?: string
  reasoningTime?: number
  model: string
  genTimeMs: number
  timestamp: number
  /** REAL usage from the engine for generated swipes (tokens + cost) */
  usage?: { input: number; output: number; cacheRead?: number; cacheWrite?: number; costTotal?: number }
  /** sampler snapshot taken at generation time (temperature, max_tokens, …) */
  params?: Record<string, unknown>
  /** tool calls the model made while generating this swipe */
  tools?: { name: string; args: Record<string, unknown>; resultText: string; isError: boolean }[]
  /** interleaved text/tool segments (set when tools were used mid-reply) */
  parts?: ToolPart[]
}

/** Why a group member got the turn: named by the player, spoken to ("direct") or named ("mentioned") in the reply before
 *  (`by` wrote it), answering it at once ("answer"), in the group's order, or a roll by talkativeness. `share`: its chance, percent. */
export interface TurnWhy { why: 'named' | 'direct' | 'mentioned' | 'answer' | 'order' | 'chance'; by?: string; share?: number }

export interface Message {
  id: ID
  role: 'user' | 'assistant' | 'system'
  /** a group reply: why this member spoke */
  turn?: TurnWhy
  characterId: ID | null // which member spoke (groups) or null for user/persona
  swipes: Swipe[]
  activeSwipe: number
  timestamp: number
  edited: boolean
  hidden: boolean // hide-from-AI ghost
  bookmarked: boolean
  bookmarkLabel?: string
  /** Inline translation shown under the original text. */
  translation?: string
  /** Author display name as stored on the engine message — user messages keep
   *  the persona name they were sent under (chats can mix personas). */
  authorName?: string
  /** The persona a user message was sent as; its avatar follows that persona
   *  even after the chat switches to another one. */
  personaId?: ID
  /** Legacy flag kept so old localStorage payloads and imports still parse. */
  isOOC?: boolean
  attachments?: { id: ID; name: string; type: string; url?: string }[]
  /** Stage directions the player wrote in [[double brackets]] (Molfar.Vertep#368): cut out of the words,
   *  sent to the model as an out-of-character instruction for the reply to this message only. */
  directions?: string[]
  showTranslation?: boolean
  /** A generated picture posted into the chat: its attachment name is the
   *  prompt that drew it, and it stays out of the model's prompt. */
  picture?: boolean
}

export interface ChatBranch {
  id: ID
  name: string
  parentMessageId: ID
  createdAt: number
  messageCount: number
}

/** What the engine reported for the chosen versions of some messages (the server's chatUseOf in src/lib/chat-store.js):
 *  how many had a usage, tokens in and out, tokens read from the cache, and the known cost of `costN` of them. */
export interface ChatUse { n: number; tin: number; tout: number; cached: number; cost: number; costN: number }

/** Where the last real prompt's history started (the messages before it were left out); `lost`: those of them no chapter holds, and the last such one. */
export interface PromptCut {
  count: number
  upTo: string | null
  lost?: { count: number; upTo: string | null }
}

export interface Chat {
  id: ID
  characterId: ID
  title: string
  messages: Message[]
  createdAt: number
  updatedAt: number
  branches: ChatBranch[]
  parentChatId: ID | null
  parentMessageId: ID | null
  personaId: ID | null
  presetId: ID | null
  /** 4.31: this chat's picks per preset, `{ [presetId]: { [variable]: choice ids | text } }`; absent = the preset's defaults. */
  presetVars?: Record<ID, Record<string, string | string[]>>
  /** 4.31: muted lines in the transcript, one per change of preset or picks (never sent to the model). */
  presetNotes?: PresetNote[]
  /** 0.9.2: this chat's model ("<provider>/<model>"); null = the one chosen last in the app. */
  model?: string | null
  authorNote: {
    text: string
    position: 'before-system' | 'after-system' | 'in-chat'
    depth: number
    role: 'system' | 'user' | 'assistant'
    frequency: number
    includeInWIScan: boolean
  }
  litopysCut?: { count: number; upTo: string | null }
  promptCut?: PromptCut | null
  /** Molfar.Vertep#537: a long chat loads by pages (lib/chat-page.ts). Where `messages[0]` stands in the whole chat;
   *  absent or 0 = `messages` starts at the chat's first message. */
  firstIndex?: number
  /** how many messages the whole chat had when the page last asked (absent: `messages` is all of it) */
  total?: number
  /** the usage totals of the messages before `firstIndex` (the header's cost and tokens count them too) */
  olderUse?: ChatUse
  temporary: boolean
  folderId: ID | null
  /** pinned to the top of the Chats page */
  pinned?: boolean
  /** #263: archived = a finished story. Read only (the engine refuses writes with 409), out of the main Chats list and Home; the file stays where it is. */
  archived?: boolean
  chatTags: string[]
  backgroundId: ID | 'none' | null
  /** switch the background by scene (Dashboard sensor) among this folder's images; absent = off */
  autoBackground?: { on: boolean; folderId: ID; draw?: boolean; style?: string } | null
  /** This chat's own CSS (Chat menu > Chat CSS), scoped to this chat's view; applied after the global Custom CSS and the character's CSS. */
  css?: string
  /** This chat's own colours, text sizes, font and the blocks put away in it (chat meta `look`, #630); absent = the app's look. */
  look?: import('./look/ops').ChatLook | null
  fieldVariantSelection: { desc?: ID; personality?: ID; scenario?: ID }
  /** From the chat list meta: what a chat shows BEFORE its transcript loads.
   *  `messages` is empty until the chat is opened, so lists read these two
   *  rather than the transcript. */
  preview?: string
  messageCount?: number
  /** did the user ever speak here? From the meta, so it is known without
   *  loading the transcript (the boot sweep and Home both need it). */
  hasUser?: boolean
  /** this chat's own turn settings; absent = the group's */
  turns?: ChatTurns
  /** the agent set this chat follows (`preset`) or its own copy of the agents (`own`, even empty); absent = it follows the default set. Read from the chat list, so a set's users can be counted without opening chats. */
  agents?: { preset?: string; own?: { agent: string }[] }
  /** the outfit each speaker's sprite wears in this chat (chat meta `spriteOutfits`): key = a voice's name, '' = the card itself */
  spriteOutfits?: Record<string, string>
  /** the view each speaker's sprite shows in this chat (chat meta `spriteViews`), same keys as `spriteOutfits`; `#avatar` and `#window` are the
   *  chat's choice for the portrait beside a reply and for the sprite windows */
  spriteViews?: Record<string, string>
  /** this chat's own wardrobe per character (chat meta `wardrobes`), keys like `spriteOutfits` ("" the chat's card, "@<card id>" a
   *  group member); a key that is absent reads the card base (src/lib/wardrobe.ts chatWardrobe) */
  wardrobes?: Record<string, Wardrobe>
  /** the places map of this chat (chat meta `placeMap`): node positions, routes, the map picture (src/lib/place-map.ts) */
  placeMap?: PlaceMapData
  /** how this group chat plays: the group's defaults with `turns` on top (derived, never saved) */
  groupSettings?: {
    activation: 'natural' | 'list' | 'manual'
    generationMode?: 'swap' | 'append' | 'narrator' // swap = individual character turns, append = merged card
    autoMode: boolean
    autoDelaySec: number
    allowSelfResponses: boolean
    banter: GroupDial
    pushback: GroupDial
    spotlight: boolean
    answerBack: 0 | 1 | 2
    muted: ID[]
    /** the members in this chat's order */
    order: ID[]
  }
}

// ── Personas ──
export interface Persona {
  id: ID
  name: string
  avatar: string
  title: string
  description: string
  pronouns: string
  lorebookIds: ID[]
  /** The one of `lorebookIds` that is this persona's own book: it travels inside the persona's file (src/lib/persona-book.ts). */
  ownLorebookId?: ID | null
  isDefault: boolean
  folderId: ID | null
  binding: 'default' | 'character' | 'chat'
  boundCharacterIds: ID[]
  autoLock: boolean
  createdAt: number
  /** The persona's structured fields (src/lib/profile.ts); `description` is compiled from it. */
  profile?: Record<string, unknown>
  /** Colour of this persona's dialogue in the chat (a hex colour); absent = the theme's quote colour. */
  dialogueColor?: string
  /** Tag names from the Personas section's own tags (`Tag.scope === 'persona'`); a tag marked `asFolder` is also a folder. */
  tags?: string[]
  /** Generated portraits (stored media urls, newest last); one of them can be the avatar. */
  gallery?: string[]
  /** The model this persona's Fill empty / Structure it run on (same shape as a card's `card-tasks.json`). */
  cardTasks?: import('./card-tasks').CardTasks
}

// ── Presets / prompt manager ──
export type SectionMarker =
  | 'main' | 'nsfw' | 'jailbreak' | 'charDescription' | 'personality' | 'scenario'
  | 'persona' | 'exampleDialogue' | 'chatHistory' | 'wiBefore' | 'wiAfter' | 'summary' | 'depthPrompt' | null

export interface PromptSection {
  id: ID
  name: string
  enabled: boolean
  role: 'system' | 'user' | 'assistant'
  marker: SectionMarker
  content: string
  position: 'relative' | 'in-chat'
  depth: number
  order: number
  injectionTriggers: string[] // normal|continue|impersonate|swipe|regenerate|quiet
  forbidOverrides: boolean
  groupId: ID | null
  /**
   * Only render when a chat variable matches: "varName" (set and non-empty),
   * "varName==value", "varName!=value". Blank = always render.
   */
  condition?: string | null
  /** The preset's author says this block must stay as it is ("DO NOT TOUCH") or stay off ("DO NOT ENABLE"):
   *  never offered as a choice, shown with a lock in the editor. Set by the SillyTavern import. */
  locked?: boolean
  /** The author's explanation of the block, shown in the editor. Never sent to the model. */
  note?: string
}

export interface SectionGroup {
  id: ID
  name: string
  wrapFormat: 'xml' | 'markdown' | 'none'
}

/** One option of a choice variable: `label` is what the user picks, `value` the prompt text
 *  (may hold macros like {{char}}). */
export interface PromptVariableChoice {
  id: ID
  label: string
  value: string
  /** One plain-text line (about 160 characters, no markdown) saying what the option does. Shown to the
   *  player on the option, never sent to the model. */
  hint?: string
}

/**
 * A preset variable, picked per chat (chat meta `presetVars[presetId][name]`: choice ids for
 * `choice`, option strings for dropdown/multi, a string otherwise; missing = the default).
 * Sections read it as {{name}} or {{var:name}}, in {{#if name == "x"}} blocks and in a
 * section's `condition`.
 */
export interface PromptVariable {
  id: ID
  name: string
  label: string
  type: 'text' | 'number' | 'slider' | 'dropdown' | 'toggle' | 'multi' | 'choice'
  options?: string[]
  min?: number
  max?: number
  defaultValue: string
  /** choice: a help line under the label */
  question?: string
  choices?: PromptVariableChoice[]
  /** choice: several picks, their values joined with `separator` (default ", ") */
  multi?: boolean
  separator?: string
  display?: 'list' | 'buttons'
  /** choice: ids picked by default (none = the first option of a single choice) */
  defaults?: ID[]
}

/** A muted line in the chat after message `after`: what changed in the preset there.
 *  Written by the engine (chat meta `presetNotes`), never sent to the model. */
export interface PresetNote {
  id: ID
  after: ID | null
  at: number
  changes: { kind: 'preset' | 'var'; label: string; shown: string }[]
}

/** Body of POST /chats/:id/preset: values are choice ids (an array for several), text, "true"/"false" for a
 *  toggle, or null for the preset's default. `reset` drops every pick of the current preset. */
export interface PresetChoiceBody {
  presetId?: ID
  vars?: Record<string, string | string[] | null>
  reset?: boolean
}

/** POST /preset-costs/:id: tokens of the preset's own text with the picks, and what each option adds. */
export interface PresetCosts {
  total: number
  vars: Record<string, Record<ID, number>>
}

/** GET /preset-features/:presetId?chatId=: each app feature a preset can ask about as `vertep.<name>` (#237),
 *  whether it can speak in that chat (`on`) and whether the preset's text mentions it (`used`). */
export interface PresetFeature {
  name: 'litopys' | 'memories' | 'castknowledge' | 'hiddenplan' | 'dashboard' | 'fastsensor' | 'world' | 'worldnews' | 'dice' | 'life' | 'databank' | 'authornote'
  on: boolean
  used: boolean
}

/** GET /preset-memory/:characterId: the preset and picks of this character's last chat where they were chosen. */
export interface PresetMemory {
  presetId: ID | null
  vars: Record<string, string | string[]>
}

/** One named setup of a preset's Choices (Molfar.Vertep#526). An empty name is the older single default
 *  ("My default" on screen). */
export interface PresetSetup {
  id: string
  name: string
  picks: Record<string, string | string[]>
  at: number
}

/** A preset's saved setups; the starred one (`defaultId`) is where new chats with the preset start. */
export interface PresetSetups {
  items: PresetSetup[]
  defaultId: string | null
}

export interface SamplerSettings {
  temperature: { value: number; enabled: boolean }
  top_p: { value: number; enabled: boolean }
  top_k: { value: number; enabled: boolean }
  min_p: { value: number; enabled: boolean }
  rep_pen: { value: number; enabled: boolean }
  freq_pen: { value: number; enabled: boolean }
  pres_pen: { value: number; enabled: boolean }
  maxTokens: number
  seed: number
  stopStrings: string[]
  logitBias: { token: string; bias: number }[]
  reasoning: { enabled: boolean; effort: 'off' | 'min' | 'low' | 'med' | 'high' | 'max'; budget: number; autoParse: boolean; display: 'collapsed' | 'expanded' | 'hidden'; thinkTagOpen: string; thinkTagClose: string }
  streaming: boolean
  streamingSpeed: number
  /** Sent as a trailing assistant turn — the reply starts with this text.
   *  An assistant-role prompt section placed last in the chain does the same. */
  assistantPrefill: string
}

export interface Preset {
  id: ID
  name: string
  readOnly: boolean
  isDefault: boolean
  folderId: ID | null
  picture: string | null
  sections: PromptSection[]
  /**
   * Prompt library: sections the user removed from the
   * active order but chose not to delete — one click adds them back.
   * Optional so presets created before the field keep working.
   */
  library?: PromptSection[]
  groups: SectionGroup[]
  variables: PromptVariable[]
  /** What the preset is for, shown in the chat's preset panel. */
  description?: string
  utilityPrompts: { impersonation: string; continueNudge: string; newChat: string; groupNudge: string; emptySend: string; polish: string }
  samplers: SamplerSettings
  /** 0.9.2: the engine sends the MODEL's parameters (Settings > connections) and this preset's
   *  samplers only fill what the model leaves unset; on, this preset's samplers win instead. */
  samplersOverrideModel?: boolean
  /**
   * How character names are injected into the prompt (the
   * "Character Names Behavior"):
   *  - none:       never prepend a name
   *  - default:    prepend only in groups / when a forced avatar is used
   *  - content:    always prefix the message content with "Name: "
   *  - completion: send the name in the API's `name` field, not the content
   */
  namesBehavior: 'none' | 'default' | 'content' | 'completion'
  /** Verbosity hint passed to models that support it. */
  verbosity: 'auto' | 'low' | 'medium' | 'high'
  /**
   * Continue Prefill: on a continue, resend the partial reply as an
   * assistant prefill instead of appending a "continue" nudge turn. ON by
   * default.
   */
  continuePrefill: boolean
  /** Compact system messages: squash consecutive system parts into one
   *  message at assembly (fewer, denser system blocks). */
  squashSystemMessages: boolean
  /** Role of the "Stage directions" instruction ([[...]] in the player's message) in the request: "system"
   *  (default) at the end, or "user" for models that ignore system messages near the end. */
  stageDirectionsRole: 'system' | 'user'
  /**
   * Compact chat history: the whole visible chat is sent as ONE message of
   * the chosen role instead of alternating turns. Each turn is wrapped in a
   * per-role prefix/suffix so the model can still tell speakers apart, and
   * an optional stop string halts the model when it starts the user's next
   * turn. \n in the text fields is a real newline.
   */
  compactHistory: {
    enabled: boolean
    role: 'system' | 'user' | 'assistant'
    separator: 'space' | 'newline' | 'double'
    userPrefix: string
    userSuffix: string
    charPrefix: string
    charSuffix: string
    stopString: string
  }
  /**
   * Prompt Post-Processing: a structural transform of the assembled message
   * list right before sending, for endpoints that mishandle repeated roles.
   * No model, no rewrite — structure only.
   */
  promptPostProcessing: {
    enabled: boolean
    mode: 'none' | 'merge' | 'semi' | 'strict' | 'single'
  }
  /**
   * Text completion connections only: the instruct format the chat is
   * written in. `use` is "connection" (the connection's own setting),
   * "auto" (match the loaded model), an engine format id, or "custom".
   */
  promptFormat: { use: string; custom: PromptFormatSequences }
  /** Extra generation parameters imported from outside presets or added by
   *  hand in the samplers tab (the textgen sweep: dry/xtc/dynatemp/mirostat/
   *  smoothing/typical/… plus negative_prompt and the bool toggles). They
   *  ride the engine preset top-level and only enter the request body when
   *  the endpoint understands them. */
  extendedSamplers?: Record<string, number | string | boolean>
  createdAt: number
}

// ── Lorebooks / world info ──
export type EntryStatus = 'constant' | 'normal' | 'vectorized'
export type EntryLogic = 'AND_ANY' | 'AND_ALL' | 'NOT_ANY' | 'NOT_ALL'
/** One extra key block of an entry: a rule and its words (#547). Every block must hold. */
export interface LoreKeyBlock {
  logic: EntryLogic
  keys: string[]
}
/** Conditions on the scene (#547), read from the Dashboard: each filled list must hold, any word of a list is enough. */
export interface LoreSceneFilter {
  places: string[]
  placesExclude: boolean
  present: string[]
  presentExclude: boolean
  times: ('dawn' | 'morning' | 'late morning' | 'day' | 'evening' | 'night')[]
  weather: string[]
  weatherExclude: boolean
}
export type EntryPosition = 'before_char' | 'after_char' | 'before_em' | 'after_em' | 'before_an' | 'after_an' | 'at_depth' | 'before_examples' | 'after_examples'

export interface LoreEntry {
  id: ID
  /** The engine-side id (sticky/cooldown state and vectors key on it); kept across saves */
  uid?: number
  title: string
  memo: string
  keys: string[]
  keysRegex: boolean
  secondaryKeys: string[]
  logic: EntryLogic
  /** more key blocks besides the secondary keys, all of which must hold (at most 4) */
  moreKeys?: LoreKeyBlock[]
  /** the entry fires only in such a scene */
  sceneFilter?: LoreSceneFilter
  status: EntryStatus
  content: string
  position: EntryPosition
  depth: number
  role: 'system' | 'user' | 'assistant'
  order: number
  probability: number
  useProbability: boolean
  group: string
  groupWeight: number
  groupPrioritize: boolean
  sticky: number
  /** "Stays on": once the entry's keys have hit in this chat it keeps firing for the rest of it (worked out from the chat, never stored) */
  latch?: boolean
  cooldown: number
  delay: number
  enabled: boolean
  characterFilter: ID[]
  characterFilterExclude: boolean
  tagFilter: string[]
  triggerFilters: string[]
  nonRecursable: boolean
  preventFurtherRecursion: boolean
  /** true = level 1; a number = the recursion level the entry waits for */
  delayUntilRecursion: boolean | number
  /** Include this entry even when the WI budget is exhausted */
  ignoreBudget: boolean
  scanDepthOverride: number | null
  caseSensitiveOverride: boolean | null
  wholeWordsOverride: boolean | null
  /** Cyrillic keys match any form of their words; null = the book setting (default on) */
  wordFormsOverride: boolean | null
  groupScoringOverride: boolean | null
  automationId: string
  matchSources: { description: boolean; personality: boolean; scenario: boolean; persona: boolean }
  /** The folder the entry sits in on the Entries tab (one level; missing or empty = no folder). Only the editor reads it:
   *  the prompt engine ignores it, and it is not the `group` field (one entry fires per group). */
  folder?: string
  /** Present = a secret entry: who knows it from the start, what everyone else sees instead, and words that reveal it. */
  secret?: { knownBy: string[]; cover: string; reveal: string[]; /** a happening the Dashboard sensor watches for; everyone present when it takes place learns the truth */ happens?: string }
  /** Engine fields the editor does not model (imported books), written back untouched */
  extra?: Record<string, unknown>
}

export interface Lorebook {
  id: ID
  name: string
  folderId: ID | null
  globalActive: boolean
  linkedCharacterIds: ID[]
  entries: LoreEntry[]
  /** Entry folders that exist even with no entry in them (a folder with entries exists without being listed). Names, one level. */
  folders?: string[]
  /** The colour of a folder by name (`sky`, `emerald`, ...); a folder with none is amber. Cosmetic only. */
  folderTones?: Record<string, string>
  settings: {
    scanDepth: number
    contextPercent: number
    budgetCap: number
    minActivations: number
    maxRecursion: number
    insertionStrategy: 'evenly' | 'character_first' | 'global_first'
    caseSensitive: boolean
    wholeWords: boolean
    groupScoring: boolean
    recursiveScan: boolean
    includeNames: boolean
    overflowAlert: boolean
    /** Cyrillic keys match any form of their words (absent = on) */
    wordForms?: boolean
    /** min activations scan no deeper than this many messages (0 = the whole chat) */
    minActivationsDepthMax?: number
  }
  vectorized: { embedding: string; queryMessages: number; scoreThreshold: number; topK: number }
  isEmbedded: boolean // embedded in a character card
  /**
   * Per-book wrapper applied to every activated entry before insertion —
   * World-info "Format Template". `{{original}}` marks where the
   * entry's own content goes. Empty string means "insert content unwrapped".
   */
  formatTemplate: string
  /** Book fields the app does not model, written back untouched */
  extra?: Record<string, unknown>
  /** A start-up summary, not the whole book: `entries` is empty until `loadBook` brings the book.
   *  Never saved whole (it would blank the book's entries). */
  stub?: true
  /** Summary only: how many entries the book has (`entries` is empty). Read it through `bookEntryCount`. */
  entryCount?: number
  /** Summary only: the engine's token estimate of the book's entries. */
  tokens?: number
  /** The book file's size and change time when it was read ("size:mtime"); a whole book held in
   *  memory is fetched again only when the list brings a different one. */
  rev?: string
}

// ── Quick replies ──
export interface QuickReply {
  id: ID
  label: string
  message: string
  color: string
  mode: 'send' | 'insert'
  autoExecute: { onStartup: boolean; onUser: boolean; onAi: boolean; onChatChange: boolean }
}

export interface QuickReplySet {
  id: ID
  name: string
  scope: 'global' | 'chat' | 'character'
  characterId?: ID
  replies: QuickReply[]
  enabled: boolean
}

// ── Regex ──
export interface RegexScript {
  id: ID
  name: string
  scope: 'global' | 'character' | 'chat' | 'preset'
  scopeTargetId: ID | null
  find: string
  replace: string
  flags: string
  /** WHERE it applies: which text the script sees */
  placements: { userInput: boolean; aiOutput: boolean; slash: boolean; wi: boolean; reasoning: boolean }
  /** WHEN: with neither flag the saved message text is rewritten; markdownOnly
   *  changes only what is shown, promptOnly only what the model reads */
  markdownOnly: boolean
  promptOnly: boolean
  minDepth: number | null
  maxDepth: number | null
  trimStrings: string[]
  runOnEdit: boolean
  macroMode: 'none' | 'raw' | 'escaped'
  enabled: boolean
  order: number
}

// ── Connections ──
export interface Connection {
  id: ID
  name: string
  provider: string
  url: string
  keySet: boolean
  model: string
  isDefault: boolean
  folderId: ID | null
}

/** An instruct format's turn markers. A newline after a role header is part
 *  of its prefix. */
export interface PromptFormatSequences {
  systemPrefix: string
  systemSuffix: string
  userPrefix: string
  userSuffix: string
  assistantPrefix: string
  assistantSuffix: string
  /** No system role: later system messages are written as user turns. */
  systemAsUser: boolean
}

export interface ModelInfo {
  id: string
  provider: string
  /** Wire protocol; "openai-text" is a text completion model. */
  api: string
  /** Unambiguous engine ref ("<provider>/<model id>") — the same model name
   *  can exist under several providers, so selection ALWAYS uses this. */
  ref: string
  context: number
  maxOut: number
  reasoning: boolean
  /** The model reads pictures (engine catalog); false or missing: text only. */
  images?: boolean
  /** Where it runs, from its endpoint (engine #627): this computer or the home network, or a provider. Absent = not known. */
  location?: 'local' | 'remote'
  /** USD per million tokens, as the engine reports them (the user's own price
   *  table first, then the catalog). null when nobody knows this model's
   *  rates — spend for it is unknown, not free. */
  pricing: ModelPricing | null
}

export interface ModelPricing {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

// ── Extensions ──
export interface Extension {
  id: ID
  name: string
  version: string
  author: string
  description: string
  enabled: boolean
  permissions: { name: string; granted: boolean }[]
  hasUpdate: boolean
}

// ── Themes / appearance ──
export interface ThemePreset {
  id: ID
  name: string
  builtin: boolean
  colors: {
    mainText: string; italics: string; quotes: string; shadow: string
    chatBg: string; uiBg: string; borders: string
    userTint: string; charTint: string; accent: string
    /** Optional second accent for the primary action button and the active
     *  nav icon. Absent = the accent (every theme written before it keeps working). */
    cta?: string
    /** Optional per-level heading colors (H1/H2/H3). Absent = inherit. */
    heading1?: string; heading2?: string; heading3?: string
  }
}

export interface BackgroundItem {
  id: ID
  name: string
  url: string
  type: 'image' | 'video'
  folderId: ID | null
  fitting: 'cover' | 'contain' | 'stretch'
  /** English words the Dashboard sensor matches a scene by (World DM backgrounds); the name is the place */
  tags?: string[]
}

// ── Memory / data bank ──
export interface DataBankFile {
  id: ID
  name: string
  scope: 'global' | 'character' | 'chat'
  scopeTargetId: ID | null
  /** ready = chunked + searchable on the engine side */
  status: 'ready'
  size: number
  chunks: number
  enabled: boolean
  addedAt?: number
  /** a story saved as a book (#184): where it came from and which chats read it (the engine lists these on `kind: 'snapshot'` files only) */
  kind?: 'snapshot'
  source?: { chatId: ID; title: string; takenAt: number; family: string; version: number } | null
  scopeChatIds?: ID[]
}

/** Named (connection, model) pair for one-click switching. Lives in the
 *  app library (library.json) so agents can edit it on disk. */
export interface ConnectionProfile {
  id: ID
  name: string
  /** provider name exactly as the engine model catalog surfaces it */
  provider: string
  modelId: string
}

// ── Settings ──
export interface AppSettings {
  /** #55: "needs you" toasts and badges per kind (litopys, soul); a kind is on unless false. */
  attention?: Partial<Record<'litopys' | 'soul' | 'failed' | 'growth' | 'habits' | 'quests', boolean>>
  /** 0.9.2: the old connection profiles were moved into the engine's quick switch once. */
  profilesMovedToFavorites?: boolean
  /** 0.9.2: the active preset's samplers were moved into the current model once (model-params.ts). */
  modelParamsMigrated?: boolean
  themeMode: 'dark' | 'light'
  activeThemeId: ID
  /** Kept for old saves: every value renders the same look now (see lookVersion). */
  displayMode: 'bubbles' | 'flat' | 'minimal' | 'document'
  /** Which chat-look defaults the saved settings were last moved to. Absent = 1;
   *  2 = the stage look (Noto Serif, line height 1.8, 14px paragraph gap). */
  lookVersion?: number
  chatWidth: 'full' | 'comfortable' | 'compact' | 'custom'
  chatWidthCustom: number
  fontScale: number
  /** Chat prose leading, in percent of the font size. 136 is what `normal`
   *  computes to for the default face, so it is the untouched look. */
  lineSpacing: number
  /** Gap below each paragraph of chat prose, in px. */
  paragraphSpacing: number
  /** Chat prose font — 'system' (regular text) is the default; Inter/Georgia/
   *  JetBrains Mono/Verdana/Times are the built-in alternatives. */
  proseFont: 'noto-serif' | 'noto' | 'system' | 'inter' | 'georgia' | 'jetbrains' | 'verdana' | 'times'
  uiScale: number
  avatarScale: number
  streamingFps: number
  /** 'live': a reply shows as the model writes it; 'whole': it appears once finished */
  replyDisplay?: 'live' | 'whole'
  /** 'rect' = tall rounded-rectangle portrait crop; the rest are corner
   *  radii on a square crop. */
  avatarShape: 'circle' | 'square' | 'rounded' | 'rect'
  /** Portrait avatars (tall rectangle) vs square/round thumbnails. */
  avatarStyle: 'thumb' | 'portrait'
  /** Vertical breathing room between messages: roomy, or tight power-user. */
  messageSpacing: 'compact' | 'cozy' | 'roomy'
  hideAvatars: boolean
  showTimestamps: boolean
  /** A card's nickname (card v3) only fills {{char}}; the chat keeps showing the card name. Off (default): the chat
   *  shows and speaks with the nickname too. The engine reads it from settings.json `ui`. */
  nicknameMacroOnly?: boolean
  showMessageIds: boolean
  /** "edited" tag on messages that were edited — off by default */
  showEdited: boolean
  showTokens: boolean
  /** chat-header spend badge — users who'd rather not see money hide it */
  showCost: boolean
  /** live reasoning auto-expands while the model thinks (off = start closed) */
  reasoningAutoExpand: boolean
  /** AI narration renders italic + grey, quoted dialogue stays upright */
  italicNarration: boolean
  showModelIcons: boolean
  showGenTimer: boolean
  /** cached-read token note riding the message stats line */
  showCache: boolean
  expandMessageActions: boolean
  /** floating expression sprite for the latest speaker (when they have sprites) */
  showExpressionSprites: boolean
  /** the sprite view beside a reply and in the sprite windows (portrait, bust, full); absent = portrait and bust.
   *  A chat's own choice is in `Chat.spriteViews` under `#avatar` and `#window` */
  spriteAvatarView?: 'portrait' | 'bust' | 'full'
  spriteWindowView?: 'portrait' | 'bust' | 'full'
  /** the floating map of the chat's places (shown in a chat whose World book has places); absent = on */
  showPlaceMap: boolean
  reducedMotion: boolean
  autoScroll: boolean
  confirmDeletions: boolean
  dayDividers: boolean
  messageTint: boolean
  swipeCountAllMessages: boolean
  sendOnEnter: boolean
  upArrowEditLast: boolean
  messagesToLoad: number
  quoteStyle: 'default' | 'bold' | 'glow' | 'underline'
  /** Overrides the active theme's quote color. Empty string = follow the theme. */
  quoteColor: string
  /** Overrides the active theme's italics/narration color. Empty = follow theme. */
  italicsColor: string
  /** Interface language for the nav labels and page titles: 'en' | 'uk'.
   *  Anything else (older builds wrote 'English') follows the browser. */
  language: string
  /** 4.31: a short step with the preset and its choices when a chat starts (absent = on). */
  askPresetOnNewChat?: boolean
  /** #184 P8: the line under the newest reply that sums up what changed in the Dashboard (absent = on). */
  showChanges?: boolean
  /** Spell check (red underlines and suggestions) in the message box and the expanded editor. Off unless true:
   *  the box was always plain text, and invented names would be underlined all the time. */
  spellCheck?: boolean
  /** Keyboard autocorrect in the message box and the expanded editor. Off unless true: mobile keyboards
   *  fight asterisks, quotes and macros. */
  autoCorrect?: boolean
  /** 0.9.5: the user picked the language here; until then it follows the shell's (shell-bridge shellLocale). */
  languageChosen?: boolean
  /** 4.46: what the in-app guide has shown (lib/guide.ts). Absent = nothing yet. */
  guide?: import('./guide').GuideState
  customCss: string
  activeBackgroundId: ID | null
  backgroundOpacity: number
  charSubheader: 'version' | 'creator'
  /** TTS. provider 'None' | 'System (Web Speech)' (browser voices) |
   *  'Engine' → engine POST /v1/audio/speech (OpenAI-compatible speech
   *  endpoint resolved from the engine's connections; creds never leave). */
  tts: { provider: string; narratorVoice: string; autoPlay: boolean; speed: number; onlyQuotes: boolean; skipAsterisks: boolean; skipCodeblocks: boolean; charVoices: Record<ID, string>; model: string; /** 'edge' (free neural voices) or a speech endpoint id */ engineProvider: string }
  /** Translation. provider 'llm' (any engine model) | 'google' | 'lingva' |
   *  'deepl' (keyed). The DeepL key is APP-LEVEL config by design: the user
   *  types it into the app's own settings, so it lives in data/settings.json
   *  and app backups, unlike engine credentials which stay in the vault. */
  translation: { provider: 'llm' | 'google' | 'lingva' | 'deepl'; /** empty = the language of the interface (translation-target.ts) */ targetLanguage: string; /** the language the model receives when auto-translating inputs */ internalLanguage: string; autoMode: 'none' | 'responses' | 'inputs' | 'both'; deeplKey?: string }
  /** The Canvas Chat links board: the chats on it and where their cards sit. */
  canvasBoard?: { placed: string[]; positions: Record<string, { x: number; y: number }>; id?: string; name?: string; seq?: number }
  /** The other named Chat links boards (the one on screen is `canvasBoard`). */
  canvasBoards?: Array<{ id: string; name: string; placed: string[]; positions: Record<string, { x: number; y: number }>; seq: number }>
  /** Home's layout (lib/home-layout.ts): the block ids in order, the hidden ones, a size per block (sm, md, lg) and whether
   *  the Marketplace suggestion is fetched. Absent = the default page. */
  homeLayout?: { order: string[]; hidden: string[]; sizes?: Record<string, 'sm' | 'md' | 'lg'>; marketSuggest?: boolean; start?: boolean }
  /** Image generation via the engine's pi-ai images bridge (POST /v1/images). */
  /** The model for card tasks (Structure it, Fill empty, the Soul rating) when a card names none; empty = the sensor's, then the default. */
  cardTasks?: { model: string }
  /** One model for every background helper (Molfar.Vertep#570): each helper's own field wins over it, and while it is set
   *  no helper borrows the Dashboard sensor's or another helper's model. Empty = each helper's own fallbacks, as before. */
  helperModel?: string
  /** Preferred image reader for profiles and background naming. Empty follows the engine. */
  visionModel?: string
  imageGen?: { enabled: boolean; model: string; promptPrefix: string; negativePrompt: string; interactive: boolean; saveToGallery?: boolean; promptStyle?: 'auto' | 'description' | 'tags'; modelApi?: string; modelStyle?: 'description' | 'tags'; modelInstructions?: string }
}


export interface Achievement {
  id: ID
  name: string
  description: string
  icon: string
  unlocked: boolean
}
