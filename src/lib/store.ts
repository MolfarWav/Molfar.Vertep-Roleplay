// Engine-backed studio store. Every server-owned entity (characters, chats,
// personas, presets, lorebooks, regex, groups, the model catalog) lives in the
// Chrysalis engine and flows through src/lib/engine.ts; this store hydrates
// from the engine on boot and mirrors mutations optimistically, refreshing
// from the server after writes. Purely client-side concerns (themes, quick
// replies, tags/folders, achievements, appearance settings) persist to
// localStorage — they genuinely run locally.
//
// Generation is REAL: POST /chats/:id/{send,swipe,continue,next} stays open
// while the kernel runs the model; text deltas stream in over the WS bus
// (app_stream) and render live. Stop aborts the request.
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { closeSection, keepSections, lowerSection, openSection, raiseSection, removeSection, type SectionPath } from './section-path'
import { guardLeaving } from '@/lib/leave-guard'
import { readDraft, unsavedKeys } from './drafts'
import { takeQuote } from './letter-quote'
import { toast } from 'sonner'
import { resolveLanguage, t, t as tNow, type Lang } from './i18n'
import { toastGenerationError } from './gen-error'
import { fetchModelParams, modelLimits, moveSamplersToModel, type ModelParams } from './model-params'
import type {
  Character, Chat, Message, Persona, Preset, Lorebook, QuickReplySet, RegexScript,
  Connection, Extension, ThemePreset, BackgroundItem, Tag, Folder, AppSettings,
  ConnectionProfile, DataBankFile, ID, ModelInfo, ChatBranch, ToolPart,
  PresetChoiceBody, PresetCosts, PresetMemory, PresetSetups, PresetFeature, GroupConfig, ChatTurns,
} from './types'
import {
  seedThemes, defaultSettings, withBuiltinThemes, NEW_INSTALL,
  buildDefaultPreset, DEFAULT_MAIN_PROMPT, DEFAULT_UTILITY_PROMPTS,
} from './seed'
import { ceilingQuery } from './ceiling-query'
import { DIRECTIONS_MAX, splitDirections, withDirections } from './stage-directions'
import { uid } from './tokens'
import { translationTarget } from './translation-target'
import { DEFAULT_AVATAR } from './utils'
import { blankCharacter, upsertCharacter } from './character-new'
import { adoptMarkedSections, compileIfWrittenElsewhere, trimVersions } from './profile'
import { canOpenModelSettings, openModelSettings, shellLocale } from './shell-bridge'
import { contextNotice, parseTooSmall, type TooSmall } from './context-notice'
import {
  j, fetchModels, fetchImageModels, fetchEngineConnections, type ModelFavorite, fetchBootstrap, connectStreams, ApiError, reloadWithReason,
  cardToCharacter, cardPatch, characterToCard, groupToCharacter,
  fetchCharacterSummaries, fetchCharacterCard, fetchCharacterAvatars, type EngineCard,
  fetchBookSummaries, fetchBook,
  engineChatToUI, engineMessageToUI, chatPatchOf, chatGroupSettings, mergeChatTurns, NEW_GROUP_DYNAMICS,
  type EngineChatMeta, type EngineMessage, type EngineConnectionInfo,
  enginePersonaToUI, presetToEngine, enginePresetToUI,
  lorebookToEngine, engineLorebookToUI, regexToEngine, engineRegexToUI, updateMessageDirections,
} from './engine'
import { holdDelete, putBack, UNDO_MS, withoutHeld } from './held-deletes'
import { needsPlayerName, personaForNewChat } from './new-chat'
import { carryWorld, libraryBooks, postDicePick, rollbackWorld, setDicePick, triggerWorldUpdate, useDicePick, worldSettling } from './world'
import { triggerMeanwhile } from './meanwhile'
import { directionOnForNewChat, directionSetForNewChat, triggerDirection } from './direction'
import { listAgentSets, listInstalledAgents, triggerAgentsRun, triggerParallelAgents } from './agents'
import { offerShown } from './agent-offer'
import { MOBILE_BREAKPOINT } from '@/hooks/use-mobile'
import { buildImagePrompt, generateImage, modelHints, postPicture, type GeneratedImage } from './image-gen'
import { triggerDashUpdate } from './dash-live'
import { LANG_ENGLISH } from './world-start'
import { baseOf, keepShapes, cardIdOfKey, withChatWardrobe, type Wardrobe } from './wardrobe'
import { applySceneBackground } from './world-backgrounds'
import { presetImportFull } from './import-shapes'
import { uniquePresetName, type ImportReport } from './preset-report'
import { migrateLook } from './migrate-look'
import { attentionOn, claimFailure, dismissKeys, lookingAt, pollAttention, setDashFailure, setSoulWaiting, soulWaitingOf, useInbox, type AttentionDeps, type FailedItem } from './attention'
import { rowDismissKey, type InboxRow } from './attention-core'
import { openLettersDialog } from './letters-dialog'
import { keepShownTranscript } from './chat-snapshot'
import { chatTail, hasOlder, mergeTail, messageTotal, pageFields, prependPage } from './chat-page'

export type ViewKey =
  | 'home' | 'chats' | 'characters' | 'groups' | 'marketplace' | 'personas' | 'presets' | 'lorebooks' | 'litopys' | 'canvas' | 'world'
  | 'quickreplies' | 'extensions' | 'connections' | 'models' | 'settings' | 'chat'

/** Sections that can be a drawer (see opensAsDrawer). Home and the chat
 *  surfaces are always pages. */
export const DRAWER_VIEWS = new Set<ViewKey>([
  'characters', 'groups', 'marketplace', 'personas', 'presets', 'lorebooks', 'litopys', 'canvas', 'world', 'quickreplies', 'extensions', 'connections', 'models', 'settings',
])

const isDesktopViewport = () =>
  typeof window !== 'undefined' && window.matchMedia(`(min-width: ${MOBILE_BREAKPOINT}px)`).matches

/** Sections slide over the page on desktop (Home, Chats or a chat stays put
 *  underneath), and over an open chat on phones; any other phone page is
 *  replaced by the section. */
const opensAsDrawer = (page: ViewKey) => isDesktopViewport() || page === 'chat' || DRAWER_VIEWS.has(page)

type WindowState = SectionPath & { pinnedWindows: ViewKey[]; minimizedWindows: ViewKey[] }
/** Desktop sections are windows that stay open side by side; on a phone they stack, one over another. */
const openWindow = (s: WindowState, key: ViewKey) => (isDesktopViewport()
  ? { ...raiseSection(s, key), minimizedWindows: s.minimizedWindows.filter((k) => k !== key) }
  : openSection(s, key))
/** The page behind changes: pinned windows stay, the rest close. */
const leaveWindows = (s: WindowState): SectionPath => (isDesktopViewport()
  ? keepSections(s, s.pinnedWindows)
  : { drawer: null, drawerParents: [] })

export type BootState = 'loading' | 'ready' | 'error'

/** Books the engine should scan for a chat: every global book plus the ones
 *  of the chat's character (its own book and the linked ones; in a group, every
 *  member's). The engine honors meta.lorebookIds as the scope. */
export function scopeBookIds(books: Lorebook[], chat: Chat | undefined, characters: Character[]): string[] {
  if (!chat) return []
  const exists = new Set(books.map((b) => b.id))
  const ids = new Set(books.filter((b) => b.globalActive).map((b) => b.id))
  const char = characters.find((c) => c.id === chat.characterId)
  const cast = char?.isGroup ? (char.members ?? []).map((id) => characters.find((c) => c.id === id)) : [char]
  for (const c of cast) {
    if (c?.embeddedLorebookId) ids.add(c.embeddedLorebookId)
    for (const lid of c?.linkedLorebookIds ?? []) ids.add(lid)
  }
  // a group's own books; the engine leaves members' books out by the group's memberBooks choice
  if (char?.group?.embeddedLorebookId) ids.add(char.group.embeddedLorebookId)
  for (const lid of char?.group?.linkedLorebookIds ?? []) ids.add(lid)
  // a deleted book's id may linger on a card
  return [...ids].filter((id) => exists.has(id))
}


/** Text waiting for a chat's composer (see AppState.composerDrafts). */
export type ComposerFill = { id: string; chatId: ID; text: string; base: string; kind: 'impersonate' | 'unsent' | 'polish' | 'letter'; attachments?: Message['attachments'] }
export type SendOutcome = 'sent' | 'not-sent' | 'stopped'

/** What a new chat is given for its agents: the engine's `meta.agents` without the version (see docs/DATA-FORMATS.md, Agents). */
export interface AgentBindingOpt { preset?: string; own?: { agent: string; on?: boolean; phase?: string; wait?: boolean }[]; show?: Record<string, string>; also?: Record<string, true> }

interface AppState {
  boot: BootState
  bootError: string | null
  /** true once the ENGINE hydrate finished (kept for the settings export) */
  hydrated: boolean
  // server-backed data
  characters: Character[]
  chats: Chat[]
  personas: Persona[]
  presets: Preset[]
  lorebooks: Lorebook[]
  regexScripts: RegexScript[]
  models: ModelInfo[]
  /** The engine's quick switch (starred models, set in the shell's Settings); every picker offers it first. */
  favorites: ModelFavorite[]
  /** The model a chat runs on: its own, else the one chosen last. */
  modelFor: (chatId: ID | null | undefined) => string | null
  /** Pick a chat's model; it also becomes the one new chats start with. */
  setChatModel: (chatId: ID, ref: string) => Promise<void>
  /** The engine's parameters per model (model-params.ts); {} on an engine without them. */
  modelParams: ModelParams
  /** Re-read them (after Settings changed a model); also runs the one-time move of the preset's samplers. */
  refreshModelParams: () => Promise<void>
  /** engine API connections (models "auto" discovery lives engine-side) */
  engineConnections: EngineConnectionInfo[]
  /** engine settings.model — the default generation model */
  model: string | null
  // local-only data (persisted)
  qrSets: QuickReplySet[]
  connections: Connection[]
  extensions: Extension[]
  themes: ThemePreset[]
  backgrounds: BackgroundItem[]
  tags: Tag[]
  folders: Folder[]
  dataBank: DataBankFile[]
  connectionProfiles: ConnectionProfile[]
  settings: AppSettings
  // ui state
  view: ViewKey
  /** open section drawer (null = closed): any page on desktop, only over an open chat on phones */
  drawer: ViewKey | null
  drawerParents: ViewKey[]
  activeChatId: ID | null
  activeCharacterId: ID | null
  focusPresetId: ID | null
  /** one-shot: the Library opens its Litopys settings (set by Settings > Memory) */
  litopysSettings: boolean
  /** set by a "needs you" toast: the Library selects this chat's Overview and clears it */
  focusLibraryChatId: ID | null
  /** one-shot: the Library's Ledger opens this tab (set by the "earned a habit" toast) */
  ledgerTabRequest: string | null
  /** the World section opens on this chat (set by the chat's World DM sheet) */
  focusWorldChatId: ID | null
  /** Set by openChatsFor: the Chats list narrows to this card once, then the view clears it. */
  chatsCharacterFilter: ID | null
  /** Set by openChatsForPersona: the Chats list shows only this persona's chats until its chip is removed or Chats is left. Never saved. */
  chatsPersonaFilter: ID | null
  /** the World section opens its Profiles tab on this profile (a level id or an own id) */
  focusWorldProfileId: string | null
  /** the World section opens its Worlds tab on this saved world */
  focusWorldWorldId: string | null
  /** with focusWorldWorldId: open "New chat in this world" on it, with this character and persona (a world package import) */
  focusWorldNewChat: { charId: ID | null; personaId: ID | null } | null
  /** Extensions opens its Backgrounds tab filtered to this folder */
  focusBackgroundFolderId: ID | null
  /** the opening dialog (scenario and first message) is open on this chat; fresh = the chat is not opened yet */
  worldOpening: { chatId: ID; fresh: boolean; preset?: { scenario: string; firstMessage: string } } | null
  /** the New persona popup (#629): open anywhere, like New character; `newPersonaTag` = the folder a new persona starts in */
  newPersonaOpen: boolean
  newPersonaTag: string | null
  focusPersonaId: ID | null
  /** Set when a persona is made from a file: its page opens on the Profile tab and starts Structure it, then clears this. Never saved. */
  pendingStructure: ID | null
  /** set by "Open" on a card's book: the Lorebooks view selects that book and clears it */
  focusLorebookId: ID | null
  /** set by Home's Branches button: the chat view opens that chat's branch tree and clears it */
  branchTreeFor: ID | null
  openBranchTree: (chatId: ID) => void
  selectedSettingsSection: string
  streaming: { chatId: ID; messageId: ID; full: string; shown: number; startedAt: number; adopted?: boolean; thinking?: string; thinkingT0?: number; thinkingMs?: number; marks?: Array<{ kind: 'tool'; at: number; name: string; args: Record<string, unknown>; done?: boolean; resultText?: string; isError?: boolean } | { kind: 'think'; at: number; text: string; t0: number; ms?: number }> } | null
  /** one-shot: suppress the swipe animation for this messageId:swipeIndex
   *  (set when a cancelled regen appends its frozen swipe) */
  swipeFxSkip: string | null
  consumeSwipeFxSkip: (key: string) => void
  /** Whether each thinking block is open, by message id then block index.
   *  It lives here, not in the row, because a staged reply COMMITS UNDER A
   *  NEW ID: the row unmounts and a closed reasoning box would spring back
   *  open the moment the reply finished. */
  thinkOpen: Record<ID, Record<number, boolean>>
  setThinkOpen: (messageId: ID, index: number, open: boolean) => void
  inputHistory: string[]
  /** Text waiting for a chat's composer: a "Write for me" result or a message that was not sent,
   *  keyed by its chat. The composer applies it only while that chat's draft still reads `base`;
   *  otherwise it is offered, never forced (GitHub #29, #30). */
  composerDrafts: Record<ID, ComposerFill>
  deleteMode: boolean
  /** /help reference dialog (commands + macros) */
  helpOpen: boolean
  setHelpOpen: (v: boolean) => void
  /** the guide's searchable help list ("?" in the rail) */
  guideHelpOpen: boolean
  setGuideHelpOpen: (v: boolean) => void
  /** the user collapsed the labeled nav rail to its slim icon form (wide
   *  windows only); persisted between sessions */
  railCollapsed: boolean
  setRailCollapsed: (v: boolean) => void
  /** desktop windows that stay open when the page behind changes, and stay above the others; persisted */
  pinnedWindows: ViewKey[]
  minimizedWindows: ViewKey[]
  /** how dark the page behind open windows is, 0 to 0.7; persisted */
  windowDim: number
  focusWindow: (key: ViewKey) => void
  closeWindow: (key: ViewKey) => void
  minimizeWindow: (key: ViewKey) => void
  togglePinWindow: (key: ViewKey) => void
  setWindowDim: (v: number) => void
  // lifecycle
  hydrate: () => Promise<void>
  /** Refresh ONLY the lorebooks list — the light path imports and single-book
   *  changes take; a full hydrate here would refetch every chat transcript. */
  refreshLorebooks: () => Promise<void>
  /** The whole book of a lorebook the list holds only as a summary (`stub`); the book itself when it is
   *  already whole. One request per id at a time. null: gone, or the engine did not answer. */
  loadBook: (id: ID) => Promise<Lorebook | null>
  setModel: (model: string | null) => Promise<void>
  setView: (v: ViewKey) => void
  closeDrawer: () => void
  navigate: (v: ViewKey) => void
  openChat: (chatId: ID) => void
  /** Load a chat's newest messages when none are held; `whole`: every message (find, bookmarks, export, select all). */
  ensureChatMessages: (chatId: ID, opts?: { whole?: boolean }) => Promise<void>
  /** The page of messages before the first one held (Molfar.Vertep#537); false when there was none or it failed. */
  loadEarlierMessages: (chatId: ID) => Promise<boolean>
  closeChat: () => void
  openCharacter: (charId: ID | null) => void
  /** Open a card's editor in its own section: a group in Groups, any other card in Characters. */
  openCard: (charId: ID) => void
  /** Opens a card's editor on a given tab (the chat's "souls proposed" toast uses it). */
  openCharacterOnTab: (charId: ID, tab: string) => void
  /** A tab the character editor should switch to once; it clears the field. */
  characterEditorTab: string | null
  /** Counter, not persisted: bumped by openDashboard(); the mounted dashboard sheet opens when it changes. */
  dashOpen: number
  /** The tab (and the character) the last openDashboard(target) asked for; null for a plain open. Read by the mounted dashboard when dashOpen changes. */
  dashTarget: { tab: 'person' | 'here' | 'quests'; who?: string } | null
  /** Asks the open chat's dashboard to open (wide sheet on desktop, bottom sheet on a phone). With a target (a change under the newest reply): the strip unfolds on that tab, the phone sheet opens on it. */
  openDashboard: (target?: { tab: 'person' | 'here' | 'quests'; who?: string }) => void
  /** Counter, not persisted: bumped by openDashSettings(); the mounted dashboard opens its settings when it changes (the Backstage menu's row, #448). */
  dashSettingsOpen: number
  openDashSettings: (group?: string) => void
  /** The group of the Sensor tab to open at once (a link to one switch), read once. Not persisted. */
  dashSettingsGroup: string | null
  focusPreset: (presetId: ID) => void
  focusPersona: (personaId: ID) => void
  focusLorebook: (bookId: ID) => void
  /** open the Library on one chat's Overview (its proposals) */
  focusLibraryChat: (chatId: ID) => void
  focusWorldChat: (chatId: ID) => void
  /** The Chats list, narrowed to one card's chats (from the card editor's chat count). */
  openChatsFor: (characterId: ID) => void
  openChatsForPersona: (personaId: ID) => void
  focusWorldProfile: (profileId: string) => void
  focusWorldWorld: (worldId: string, newChat?: { charId: ID | null; personaId: ID | null }) => void
  focusBackgroundFolder: (folderId: ID) => void
  openWorldOpening: (chatId: ID, fresh?: boolean) => void
  closeWorldOpening: () => void
  /** read one chat's transcript from the engine again (after something outside the store changed it) */
  reloadChat: (chatId: ID) => Promise<void>
  setSettingsSection: (s: string) => void
  updateSettings: (patch: Partial<AppSettings>) => void
  // chat actions
  /** noEmptySend: an empty send stays empty (the preset's send_if_empty text is not used), for
   *  "Story, move", which wants the character to continue with no user turn at all */
  /** 'not-sent': the message is not in the chat (refused before sending, or the request failed
   *  before the engine stored it): the composer gets the text back. */
  sendMessage: (chatId: ID, content: string, opts?: { attachments?: Message['attachments']; noEmptySend?: boolean }) => Promise<SendOutcome>
  stopStreaming: () => void
  tickStream: () => void
  /** `guidance`: a direction for this one reply (Regenerate with a hint); never saved */
  regenerate: (chatId: ID, messageId?: ID, guidance?: string) => void
  /** Drop a chat's waiting fill once its composer took it (only that fill: a newer one stays). */
  dropComposerDraft: (chatId: ID, id: string) => void
  addSwipe: (chatId: ID) => void
  setSwipe: (chatId: ID, messageId: ID, index: number) => void
  deleteSwipe: (chatId: ID, messageId: ID, swipeIndex: number) => void
  editMessage: (chatId: ID, messageId: ID, content: string) => void
  /** edit the model's thinking on its own, without touching the reply text */
  editReasoning: (chatId: ID, messageId: ID, text: string) => void
  /** edit one think segment of a tool-using reply */
  editThinkPart: (chatId: ID, messageId: ID, partIndex: number, text: string) => void
  deleteMessage: (chatId: ID, messageId: ID, mode?: 'this' | 'above' | 'below') => void
  deleteMessages: (chatId: ID, messageIds: ID[]) => void
  setDeleteMode: (on: boolean) => void
  toggleHidden: (chatId: ID, messageId: ID) => void
  setMessageTranslation: (chatId: ID, messageId: ID, translation: string | null) => void
  /** Replace the stage directions kept on a user message ([] takes them all off); they ride on that message's reply only */
  setMessageDirections: (chatId: ID, messageId: ID, directions: string[]) => void
  toggleBookmark: (chatId: ID, messageId: ID, label?: string) => void
  moveMessage: (chatId: ID, messageId: ID, dir: -1 | 1) => void
  impersonate: (chatId: ID) => void
  /** Polish my message (GitHub #15): the chat's model corrects and enriches this draft; the
   *  result comes back to the composer as a fill (never sent), with an Undo for the draft */
  polishDraft: (chatId: ID, text: string) => void
  continueReply: (chatId: ID) => void
  /** `swipe`: the version of that message the branch starts from (absent = the one shown) */
  forkChat: (chatId: ID, messageId: ID, swipe?: number) => Promise<ID>
  /** never throws: a fork that fails says so in a toast, and nothing opens */
  forkAndOpen: (chatId: ID, messageId: ID, swipe?: number) => Promise<void>
  /** resolves to whether the engine took the change */
  updateChat: (chatId: ID, patch: Partial<Chat>) => Promise<boolean>
  /** This chat's own look (#630), null = the app's. Saved first, shown after: false = not saved, and nothing changed here. */
  setChatLook: (chatId: ID, look: Chat['look']) => Promise<boolean>
  /** Add a theme to the library, and to the disk before anyone may switch to it. false = not saved, nothing changed here. */
  saveTheme: (theme: ThemePreset) => Promise<boolean>
  /** Take a theme of the user's own out of the library. false = not saved, it is still there. */
  dropTheme: (id: ID) => Promise<boolean>
  /** opts: the preset and picks the new-chat step chose (absent = the character's memory, else the default preset) */
  newChat: (charId: ID, greetingIndex?: number, opts?: { presetId?: ID; presetVars?: Record<string, string | string[]>; turns?: ChatTurns; agents?: AgentBindingOpt; personaId?: ID | null; model?: string; direction?: boolean }) => Promise<ID>
  /** `continues`: the chat this one picks up (#262); the step always opens, preselected on it */
  startChatAndOpen: (charId: ID, greetingIndex?: number) => Promise<void>
  /** the open new-chat step (preset and choices before a chat starts); null = none */
  newChatStep: { charId: ID; greetingIndex?: number } | null
  closeNewChatStep: () => void
  /** create the chat (with the step's preset and picks, if any) and open it */
  startChatWith: (charId: ID, greetingIndex?: number, opts?: { presetId?: ID; presetVars?: Record<string, string | string[]>; turns?: ChatTurns; agents?: AgentBindingOpt; world?: { worldId: string } | { fromChatId: ID }; personaId?: ID | null; model?: string; continues?: ID; quietWorld?: boolean; direction?: boolean }) => Promise<void>
  /** Change THIS chat's preset and/or picks (POST /chats/:id/preset); the meta it returns replaces the chat's copy. */
  setChatPreset: (chatId: ID, body: PresetChoiceBody) => Promise<void>
  /** only: 'total' skips the per-option costs (slow in the engine's sandbox) */
  fetchPresetCosts: (presetId: ID, body?: { chatId?: ID; vars?: Record<string, string | string[] | null>; only?: 'total' }) => Promise<PresetCosts>
  fetchPresetMemory: (characterId: ID) => Promise<PresetMemory>
  fetchPresetFeatures: (presetId: ID, chatId: ID) => Promise<PresetFeature[]>
  /** the user's own default choices per preset (null until loaded) */
  presetDefaults: Record<ID, Record<string, string | string[]>> | null
  loadPresetDefaults: () => Promise<Record<ID, Record<string, string | string[]>>>
  /** save these choices as the user's default for the preset; null forgets it */
  setPresetDefault: (presetId: ID, vars: Record<string, string | string[]> | null) => Promise<void>
  /** the named setups of every preset's Choices (#526; null until loaded) */
  presetSetups: Record<ID, PresetSetups> | null
  loadPresetSetups: () => Promise<Record<ID, PresetSetups>>
  /** replace one preset's setups; the starred one becomes the preset's default for new chats */
  savePresetSetups: (presetId: ID, setups: PresetSetups) => Promise<boolean>
  /** Makes the group and nothing else: its editor opens next (`newGroupId` shows the first-chat banner), the first chat starts from there */
  createGroup: (name: string, memberIds: ID[]) => Promise<ID>
  /** the group whose editor shows "New group created" (cleared when the banner is dismissed or the editor closes) */
  newGroupId: ID | null
  dismissNewGroup: () => void
  convertToGroup: (chatId: ID, addMemberIds: ID[]) => Promise<ID | null>
  reorderGroupMember: (groupId: ID, memberId: ID, dir: -1 | 1) => void
  /** Change a group's file (the group editor). Arrays and memberSettings go whole. */
  updateGroup: (groupId: ID, patch: Partial<GroupConfig>) => void
  /** change this group chat's own turn settings (merged in); null = follow the group again */
  setChatTurns: (chatId: ID, patch: ChatTurns | null) => void
  /** Change the outfit of one speaker's sprite in this chat (null: back to the card's); saved in the chat meta. */
  setSpriteOutfit: (chatId: ID, character: string, outfit: string | null) => void
  /** Change the view (portrait, bust, full) of one speaker's sprite in this chat (null: back to the default); saved in the chat meta. */
  setSpriteView: (chatId: ID, character: string, view: string | null) => void
  /** Set what one character wears when this chat starts (`key` as in Chat.wardrobes); null drops it, so the chat starts from the card base again. Saved in the chat meta. */
  setChatWardrobe: (chatId: ID, key: string, wardrobe: Wardrobe | null) => void
  /** "Save to card": copy this chat's wardrobe of one character (without nearby things) to that card's base. `shown` is what the
   *  screen shows (chatWardrobe: the sensor's live items once there are any); without it the chat's own start is saved.
   *  False when the key has no card or there is nothing to save. */
  saveWardrobeToCard: (chatId: ID, key: string, shown?: Wardrobe | null) => boolean
  /** move a member earlier or later in this chat's order */
  moveChatMember: (chatId: ID, memberId: ID, dir: -1 | 1) => void
  triggerMember: (chatId: ID, memberId: ID) => void
  deleteChat: (chatId: ID) => void
  pushInputHistory: (s: string) => void
  /** Fire quick replies whose auto-execute flag matches the event (real hooks). */
  runAutoExecutes: (event: 'onStartup' | 'onUser' | 'onAi' | 'onChatChange', chatId?: ID | null) => void
  /** Import a portable preset file; regex scripts it carries become scripts
   *  bound to the new preset. `base` fills whatever the file leaves out. */
  importPreset: (json: unknown, name: string, base?: Preset) => Promise<{ preset: Preset; scripts: number; report: ImportReport }>
  /** Post a generated picture as the chat's last speaker (and keep it in
   *  that character's gallery when the setting says so). */
  postPicture: (chatId: ID, image: GeneratedImage) => Promise<void>
  // entity CRUD
  /** The whole card of a character the list holds only as a summary (`stub`); the character
   *  itself when it is already whole, or a group. One request per id at a time. */
  loadCharacter: (id: ID) => Promise<Character | null>
  /** Fetches the card again whether or not it is a summary (the editor's Save compares with what is stored now). */
  refreshCharacter: (id: ID) => Promise<Character | null>
  /** Fetch the portraits of these characters when the list left them out (`avatarLazy`): for
   *  what is on screen. Queued and batched; the list fills in as they land. */
  wantAvatars: (ids: ID[]) => void
  /** Characters the start-up list does not hold yet (the index is still being built). */
  rosterPending: number
  /** `onDone` hears whether the engine took the change (the editor keeps its draft when it did not). */
  updateCharacter: (id: ID, patch: Partial<Character>, onDone?: (saved: boolean) => void) => void
  newCharacter: () => ID
  /** Save a new character under its reserved id. One PUT to that id: saving the same draft again
   *  replaces the record, never adds a second one (#629). */
  saveNewCharacter: (char: Character, onDone?: (saved: boolean) => void) => void
  /** the New character popup (Write it myself / Import a card) */
  newCharacterOpen: boolean
  duplicateCharacter: (id: ID) => void
  /** withBook: also delete the card's own lorebook when no other card uses it */
  deleteCharacter: (id: ID, opts?: { withBook?: boolean }) => void
  /** Make a card playable as the user: name, description and avatar move to a
   *  persona ({{char}}/{{user}} trade places). Null when a same-name persona
   *  exists and the caller has not confirmed with { overwrite: true }. */
  convertCharacterToPersona: (id: ID, opts?: { overwrite?: boolean }) => ID | null
  /** resolves when the server has the change (also when saving failed: a toast says so) */
  updatePersona: (id: ID, patch: Partial<Persona>) => Promise<void>
  /** The same for the persona page's Save changes: says whether it was stored, and puts the persona back when it was not. */
  savePersona: (id: ID, patch: Partial<Persona>) => Promise<boolean>
  usePersona: (id: ID) => void
  addPersona: (init?: Partial<Persona> & { id?: ID }) => ID
  duplicatePersona: (id: ID) => ID
  deletePersona: (id: ID) => void
  updatePreset: (id: ID, patch: Partial<Preset>) => void
  duplicatePreset: (id: ID) => ID
  deletePreset: (id: ID) => void
  updateLorebook: (id: ID, patch: Partial<Lorebook>) => void
  /** A whole book from its editor's Save; false when the engine refused, and then the app holds the old one again. */
  saveLorebook: (id: ID, book: Lorebook) => Promise<boolean>
  /** A new empty book; the name gets " 2", " 3"… when a book already has it */
  addLorebook: (name?: string) => ID
  /** A whole new book made elsewhere (the Creator, #629): added once by its id (a second save replaces it), then written */
  saveNewLorebook: (book: Lorebook, onDone?: (saved: boolean) => void) => void
  duplicateLorebook: (id: ID) => ID
  deleteLorebook: (id: ID) => void
  updateRegex: (id: ID, patch: Partial<RegexScript>) => void
  addRegex: (scope: RegexScript['scope']) => ID
  deleteRegex: (id: ID) => void
  updateQRSet: (id: ID, patch: Partial<QuickReplySet>) => void
  addQRSet: () => ID
  deleteQRSet: (id: ID) => void
  updateConnection: (id: ID, patch: Partial<Connection>) => void
  addConnection: () => ID
  deleteConnection: (id: ID) => void
  updateExtension: (id: ID, patch: Partial<Extension>) => void
  uploadDataBankFile: (name: string, content: string, scope?: DataBankFile['scope'], scopeTargetId?: ID | null) => Promise<void>
  updateDataBankFile: (id: ID, patch: Partial<DataBankFile>) => void
  /** read the shelf again (a book was saved or changed outside the list) */
  refreshDataBank: () => Promise<void>
  deleteDataBankFile: (id: ID) => void
  addConnectionProfile: (p: Omit<ConnectionProfile, 'id'>) => ID
  updateConnectionProfile: (id: ID, patch: Partial<Omit<ConnectionProfile, 'id'>>) => void
  deleteConnectionProfile: (id: ID) => void
  updateBackground: (id: ID, patch: Partial<BackgroundItem>) => void
  addBackground: (name: string, url: string) => ID
  deleteBackground: (id: ID) => void
  addFolder: (name: string, scope: Folder['scope']) => ID
  deleteFolder: (id: ID) => void
  updateTag: (id: ID, patch: Partial<Tag>) => void
  addTag: (name: string, scope?: 'persona') => void
  deleteTag: (id: ID) => void
  /** replaces the whole tag list (both sections'): a merge of spellings and its undo change several tags at once */
  setTags: (tags: Tag[]) => void
  resetAll: () => void
}

// ── local-only seed (themes run client-side for real) ──
function localSeed() {
  return {
    qrSets: [] as QuickReplySet[],
    connections: [] as Connection[],
    extensions: [] as Extension[],
    themes: seedThemes,
    backgrounds: [],
    tags: [],
    folders: [],
    dataBank: [] as DataBankFile[],
    connectionProfiles: [] as ConnectionProfile[],
    settings: defaultSettings(),
  }
}

let stopStreams: (() => void) | null = null
/** Text deltas coalesce into ONE store write per animation frame: a fast
 *  model emits deltas far faster than the screen refreshes, and every write
 *  re-renders (and re-parses the markdown of) the growing reply. Set while a
 *  stream is connected; Stop calls it so the frozen bytes include the tail
 *  that had not been flushed yet. */
let flushStreamDeltas: (() => void) | null = null
let uiSyncTimer: ReturnType<typeof setTimeout> | undefined
// a settings edit is on its way to the disk (debounced, then in flight): a hydrate that reads the file now
// would bring back the older copy over it, so it leaves the settings alone until the write has landed
let uiEditSeq = 0
let uiDirty = false
/** The shell's language for an app whose user never picked one: undefined = not asked yet (0.9.5). */
let shellLang: 'en' | 'uk' | null | undefined
/** single-flight + trailing queue for hydrate: concurrent hydrates interleave
 *  their set() calls, so a look_changed burst (our own writes echo back from
 *  the engine) can briefly revert optimistic local mutations */
let hydrateRunning = false
let hydrateQueued = false
/** Mutation epoch: bumped by EVERY optimistic write to server-backed data.
 *  A read that STARTED before a mutation (hydrate, refreshChat, refreshLists)
 *  snapshots pre-mutation state; if it APPLIES after the optimistic write it
 *  briefly reverts it — the swipe "2/4 → 3/4 → 2/4" bounce, and the same
 *  glitch for any optimistic edit. Readers capture the epoch at start and
 *  drop their apply when it moved mid-flight; the mutation's own write echoes
 *  back as look_changed and re-hydrates the committed truth. */
let mutateSeq = 0
const bumpMutate = () => { mutateSeq++ }
/** look_changed coalescing — bursts collapse into one trailing hydrate */
let lookHydrateTimer: ReturnType<typeof setTimeout> | undefined
/** a dist build landed while the tab was hidden — reload once it's visible */
let distReloadPending = false
let distReloadArmed = false
/** in-flight generation controllers by chat — Stop aborts the matching one */
const activeGens = new Map<ID, AbortController>()

/** The engine found the prompt too big for the model's context window even with the history cut down to its last
 *  message: say so once (one toast, replaced when it comes again) and name the ways out. */
function noticeContextTooSmall(raw: unknown, model: string | null | undefined, lang: Lang) {
  const ts: TooSmall | null = parseTooSmall(raw)
  if (!ts) return
  const { title, description } = contextNotice(ts, (key, vars) => t(key, lang, vars))
  toast.warning(title, {
    id: 'context-too-small',
    description,
    duration: 20_000,
    ...(canOpenModelSettings() ? { action: { label: t('ctx.small.open', lang), onClick: () => { void openModelSettings(model).catch(() => {}) } } } : {}),
  })
}

/** The relationship dashboard notes when its prompt insert did not fit the
 *  user's token limit; say once what was left out and whether a bigger limit would help. */
const shownInsertNotice = new Map<ID, number>()
async function noticeInsertTrim(chatId: ID, lang: Lang) {
  try {
    const { notice } = await j<{ notice: { at: number; trimmed: string[]; wanted: number; budget: number; notesCut?: number; notesWanted?: number; overEvenBare?: boolean } | null }>(
      `/dashboard/notice?chatId=${encodeURIComponent(chatId)}`,
    )
    if (!notice || Date.now() - notice.at > 5 * 60_000 || notice.at <= (shownInsertNotice.get(chatId) ?? 0)) return
    shownInsertNotice.set(chatId, notice.at)
    // a bigger limit helps only when even the pinned notes do not fit; leaving out the least
    // relevant notes is how the notebook works, said plainly so it does not read as lost facts
    if (notice.overEvenBare) {
      toast.warning(t('dashboard.trimNotesBare', lang, { need: notice.wanted, limit: notice.budget }), { duration: 12_000 })
      return
    }
    const parts: string[] = []
    if (notice.trimmed.includes('others')) parts.push(t('dashboard.trimOthers', lang))
    const cut = Number(notice.notesCut ?? 0)
    const n = Number(notice.notesWanted ?? 0)
    if (notice.trimmed.includes('notebooks') && cut > 0 && n > 0) parts.push(t('dashboard.trimNotes', lang, { cut, n }))
    if (parts.length) toast.info(parts.join(' '), { duration: 10_000 })
  } catch {
    // no dashboard plugin in this app: nothing to say
  }
}
/** Where a failure is fixed: the World section, the Library, the chat (dashboard), the card's Soul tab. */
function openFailure(f: FailedItem) {
  const app = useApp.getState()
  if (f.worker === 'world') app.focusWorldChat(f.ref)
  else if (f.worker === 'litopys') app.focusLibraryChat(f.ref)
  else if (f.worker === 'soul') app.openCharacterOnTab(f.ref, 'soul')
  else if (f.worker === 'letters') {
    app.setView('characters')
    openLettersDialog()
  } else {
    app.openChat(f.ref)
    app.openDashboard()
  }
}
/** Is the player already looking at the place where this failure is fixed? */
function isLookingAt(f: FailedItem): boolean {
  const { view, drawer, activeCharacterId } = useApp.getState()
  const shown = (key: string) => view === key || drawer === key
  if (f.worker === 'world') return shown('world') && lookingAt('world') === f.ref
  if (f.worker === 'litopys') return shown('litopys') && lookingAt('litopys') === f.ref
  if (f.worker === 'soul') return view === 'characters' && activeCharacterId === f.ref
  return false
}
function failureName(f: FailedItem): string {
  const st = useApp.getState()
  if (f.worker === 'soul') return st.characters.find((c) => c.id === f.ref)?.name ?? ''
  if (f.worker === 'letters') return t('letters.failChat', resolveLanguage(st.settings.language))
  const chat = st.chats.find((c) => c.id === f.ref)
  return chat?.title || f.title || st.characters.find((c) => c.id === chat?.characterId)?.name || ''
}
/** The deps of the attention poll, from the app's current settings. */
function attentionDeps(): AttentionDeps {
  const st = useApp.getState()
  return {
    lang: resolveLanguage(st.settings.language),
    on: attentionOn(st.settings.attention, 'litopys'),
    failedOn: attentionOn(st.settings.attention, 'failed'),
    openLibrary: (chatId) => useApp.getState().focusLibraryChat(chatId),
    openFailure,
    openInbox: () => { useInbox.getState().setFilter('failed'); useInbox.getState().setOpen(true) },
    nameOf: failureName,
    isLooking: isLookingAt,
  }
}
/** The dashboard of the open chat has a sensor error (or has none again). */
export function reportDashFailure(chatId: ID, err: { at: number; message: string } | null) {
  const title = useApp.getState().chats.find((c) => c.id === chatId)?.title ?? ''
  const on = attentionOn(useApp.getState().settings.attention, 'failed')
  setDashFailure(chatId, title, on ? err : null, on ? attentionDeps() : undefined)
}
/** One round of the "needs you" source (lib/attention.ts) with the app's language and switch. */
export async function pollNeedsYou() {
  const st = useApp.getState()
  // the soul list first: the failure toast of the round then covers it too, and lands in front of the Library's
  await pollSoulWaiting(attentionOn(st.settings.attention, 'soul') || attentionOn(st.settings.attention, 'failed'))
  return pollAttention(attentionDeps())
}
/** Cards with souls proposed, for the inbox. A missing dashboard plugin means an empty list, silently. */
async function pollSoulWaiting(on: boolean) {
  if (!on) { setSoulWaiting([]); return }
  try {
    setSoulWaiting(soulWaitingOf(await j<unknown>('/dashboard/soul-drafts')))
  } catch {
    setSoulWaiting([])
  }
}
/** The inbox's "Dismiss": failures and Library rows are hidden here (gone until they change); a Soul
 *  review is dismissed in the engine, which keeps the card's other data. Returns how many soul
 *  dismissals the engine refused (0 when all went through). */
export async function dismissInboxRows(rows: InboxRow[]): Promise<number> {
  dismissKeys(rows.map(rowDismissKey).filter((k): k is string => k !== null))
  const souls = rows.filter((r): r is Extract<InboxRow, { kind: 'soul' }> => r.kind === 'soul')
  if (!souls.length) return 0
  const done = await Promise.allSettled(souls.map((r) => j<unknown>(`/dashboard/soul-draft?characterId=${encodeURIComponent(r.characterId)}`, { method: 'DELETE' })))
  await pollNeedsYou()
  return done.filter((d) => d.status === 'rejected').length
}
/** A proposal for souls is waiting for a card of this chat: say so once per proposal,
 *  with a button that opens the card's Soul tab. "Seen" is the proposal's timestamp, kept
 *  per card in localStorage (and in memory when storage is unavailable). */
const soulSeenMem = new Map<ID, number>()
export async function checkSoulProposals(chatId: ID) {
  const st = useApp.getState()
  if (!attentionOn(st.settings.attention, 'soul')) return
  const chat = st.chats.find((c) => c.id === chatId)
  const holder = chat ? st.characters.find((c) => c.id === chat.characterId) : undefined
  const cardIds = !holder ? [] : holder.isGroup ? (holder.members ?? []) : [holder.id]
  const lang = resolveLanguage(st.settings.language)
  for (const cardId of cardIds) {
    try {
      const { draft } = await j<{ draft: { at?: number; characters?: Record<string, unknown>; dismissedAt?: number; error?: string } | null }>(
        `/dashboard/soul-draft?characterId=${encodeURIComponent(cardId)}`,
      )
      const n = draft?.characters ? Object.keys(draft.characters).length : 0
      const failed = !!draft && !draft.dismissedAt && typeof draft.error === 'string' && draft.error !== ''
      if (!draft || draft.dismissedAt || (!failed && n === 0)) continue
      const at = Number(draft.at) || 0
      const key = `rp.soulDraftSeen.${cardId}`
      let seen = soulSeenMem.get(cardId) ?? 0
      try { seen = Math.max(seen, Number(localStorage.getItem(key)) || 0) } catch { /* storage unavailable */ }
      if (at <= seen) continue
      soulSeenMem.set(cardId, at)
      try { localStorage.setItem(key, String(at)) } catch { /* storage unavailable */ }
      const card = st.characters.find((c) => c.id === cardId)?.name ?? ''
      if (failed) {
        // the inbox poll may have said it already
        if (!claimFailure(`soul:${cardId}:${at}`)) continue
        const raw = String(draft.error).replace(/\s+/g, ' ').slice(0, 120)
        // the model's answer was not readable JSON: say that in plain words, not the parser's
        const reason = /not JSON/i.test(raw) ? t('soul.reasonUnreadable', lang) : raw
        toast.warning(t('soul.noticeFailed', lang, { card, reason }), {
          duration: 15_000,
          action: { label: t('soul.open', lang), onClick: () => useApp.getState().openCharacterOnTab(cardId, 'soul') },
        })
        continue
      }
      toast(t('soul.notice', lang, { n, card }), {
        duration: 15_000,
        action: { label: t('soul.review', lang), onClick: () => useApp.getState().openCharacterOnTab(cardId, 'soul') },
      })
    } catch {
      // no dashboard plugin in this app: nothing to say
    }
  }
}
/** The unpinned-chat persona migration, once per page load. On every hydrate
 *  it re-applied a persona switch to every chat that had not pinned one, so
 *  the switch leaked out of the chat it was made in. */
let personaPinDone = false
/** reentrancy guard for quick-reply automation hooks */
let autoExecDepth = 0
/** last-issued swipe request per message id (see setSwipe) */
const swipeReqs = new Map<ID, number>()
/** last auto version-snapshot per character (throttle so typing doesn't
 *  snapshot every keystroke — one per 10 minutes at most) */
const lastVersionSnap = new Map<ID, number>()
const SNAP_FIELDS = ['description', 'personality', 'scenario', 'firstMessage', 'exampleDialogue', 'systemPromptOverride', 'postHistoryInstructions'] as const

/** Persist runs after every set(), stream ticks included: a value equal to the stored one is not
 *  written again. In the shell each write is a message to the host and a URL rewrite, and stream
 *  ticks used up the rewrites a reload needs (GitHub #25). A value the shell refused is written
 *  again: it may fit now. */
const quietStorage = {
  getItem: (k: string) => localStorage.getItem(k),
  setItem: (k: string, v: string) => {
    if (localStorage.getItem(k) === v && !unsavedKeys().includes(k)) return
    localStorage.setItem(k, v)
  },
  removeItem: (k: string) => localStorage.removeItem(k),
}

/** The context window and reply size of the model a chat uses: what its generations budget with, and so
 *  what a preview of its prompt must budget with too. */
export function chatLimits(chatId: ID | null | undefined): { contextWindow?: number; maxOutput?: number } {
  const st = useApp.getState()
  return modelLimits(st.modelFor(chatId), st.models, st.modelParams)
}

export const useApp = create<AppState>()(
  persist(
    (rawSet, get) => {
    // a change that takes the user away from a card editor holding unsaved changes asks first (#103)
    const set = guardLeaving(rawSet as never, get as never) as typeof rawSet
    return ({
      boot: 'loading',
      bootError: null,
      hydrated: false,
      characters: [],
      chats: [],
      personas: [],
      presets: [],
      lorebooks: [],
      regexScripts: [],
      models: [],
      favorites: [],
      modelParams: {},
      engineConnections: [],
      model: null,
      ...localSeed(),
      view: 'home',
      drawer: null, drawerParents: [],
      activeChatId: null,
      activeCharacterId: null,
      rosterPending: 0,
      characterEditorTab: null,
      dashOpen: 0,
      dashTarget: null,
      openDashboard: (target) => set((s) => ({ dashOpen: s.dashOpen + 1, dashTarget: target ?? null })),
      dashSettingsOpen: 0,
      dashSettingsGroup: null,
      openDashSettings: (group) => set((s) => ({ dashSettingsOpen: s.dashSettingsOpen + 1, dashSettingsGroup: group ?? null })),
      focusPresetId: null,
      litopysSettings: false,
      focusLibraryChatId: null,
      ledgerTabRequest: null,
      focusWorldChatId: null,
      chatsCharacterFilter: null,
      chatsPersonaFilter: null,
      focusWorldProfileId: null,
      focusWorldWorldId: null,
      focusWorldNewChat: null,
      focusBackgroundFolderId: null,
      worldOpening: null,
      newPersonaOpen: false,
      newPersonaTag: null,
      newCharacterOpen: false,
      focusPersonaId: null,
      pendingStructure: null,
      focusLorebookId: null,
      branchTreeFor: null,
      openBranchTree: (chatId) => {
        get().openChat(chatId)
        set({ branchTreeFor: chatId })
      },
      selectedSettingsSection: 'appearance',
      streaming: null,
      swipeFxSkip: null,
      consumeSwipeFxSkip: (key) => set((s) => (s.swipeFxSkip === key ? { swipeFxSkip: null } : {})),
      thinkOpen: {},
      setThinkOpen: (messageId, index, open) => set((s) => ({
        thinkOpen: { ...s.thinkOpen, [messageId]: { ...s.thinkOpen[messageId], [index]: open } },
      })),
      inputHistory: [],
      composerDrafts: {},
      deleteMode: false,
      newChatStep: null,
      newGroupId: null,
      dismissNewGroup: () => set({ newGroupId: null }),
      closeNewChatStep: () => set({ newChatStep: null }),
      helpOpen: false,
      guideHelpOpen: false,
      railCollapsed: false,
      setRailCollapsed: (v) => set({ railCollapsed: v }),
      pinnedWindows: [],
      minimizedWindows: [],
      windowDim: 0.25,
      focusWindow: (key) => {
        const s = get()
        if (s.drawer !== key || s.minimizedWindows.includes(key)) set(openWindow(s, key))
      },
      closeWindow: (key) => set({ ...removeSection(get(), key), minimizedWindows: get().minimizedWindows.filter((k) => k !== key) }),
      minimizeWindow: (key) => set({ ...lowerSection(get(), key), minimizedWindows: [...get().minimizedWindows.filter((k) => k !== key), key] }),
      togglePinWindow: (key) => set((s) => ({
        pinnedWindows: s.pinnedWindows.includes(key) ? s.pinnedWindows.filter((k) => k !== key) : [...s.pinnedWindows, key],
      })),
      setWindowDim: (v) => set({ windowDim: Math.min(0.7, Math.max(0, v)) }),

      // ─────────────────────────────────────────────────────────── lifecycle ──
      hydrate: async () => {
        if (hydrateRunning) { hydrateQueued = true; return }
        hydrateRunning = true
        const seqAtStart = mutateSeq
        try {
        // First boot shows the loading screen; RE-hydrates (look_changed
        // live sync, tab focus) swap data in place — flashing the loader
        // every second would make the app look like it reloads endlessly.
        if (get().boot !== 'ready') set({ boot: 'loading', bootError: null })
        try {
          // ONE plugin dispatch for the whole app state: every route call
          // rebuilds the plugin sandbox, so the old shape (ten collection
          // calls, then one transcript call per chat) paid that cost ~25
          // times and took seconds. The engine's own model/connection lists
          // are separate routes and stay parallel to it.
          const [boot, modelList, engineConnections] = await Promise.all([
            // the chat about to be shown rides along, so the first paint needs
            // no follow-up fetch
            fetchBootstrap(get().activeChatId, chatTail(get().settings.messagesToLoad || 50)),
            fetchModels(),
            fetchEngineConnections(),
          ])
          const settings = boot.settings
          const models = modelList.models
          const library = boot.library
          const databankRes = boot.databank
          const chatMetas = { chats: boot.chats }
          const fromBoot = boot.characters.map((c) => withCachedAvatar(cardToCharacter(c, c.id ?? '')))
          // a card already loaded whole stays whole (refreshed below): the list brings summaries
          const held = new Map(get().characters.filter((c) => !c.isGroup && !c.stub).map((c) => [c.id, c]))
          const solo = fromBoot.map((c) => {
            const whole = c.stub ? held.get(c.id) : undefined
            return whole ? { ...whole, lastChatAt: c.lastChatAt } : c
          })
          const groups = boot.groups
            .map((g) => groupToCharacter(g, solo))
            .filter((c) => c.id)
          const characters = [...solo, ...groups]
          const personas = boot.personas.map((p) => enginePersonaToUI(p, settings.personaId))
          const presets = boot.presets
            .map((p) => enginePresetToUI(p as never, String(p.id ?? '')))
            .sort((a, b) => (a.id === 'default' ? -1 : b.id === 'default' ? 1 : a.name.localeCompare(b.name)))
          // First boot on an empty workspace: seed the default preset — a
          // fully editable working copy whose main prompt and utility prompts
          // carry their shipped text (there is no hidden engine-side default
          // behind an empty box anymore).
          if (!presets.length) {
            const seeded = buildDefaultPreset()
            presets.push(seeded)
            // hydrate-time repairs stay quiet: the user did not ask for them,
            // and the next boot runs the same repair again
            void j(`/presets/default`, { method: 'PUT', body: JSON.stringify({ ...presetToEngine(seeded), id: 'default' }) }).catch(() => {})
          } else {
            // One-time legacy migration: presets written before the studio bag
            // carried no sections bag and often relied on engine fallbacks.
            // Normalize to the full shape; the DEFAULT preset also picks up
            // the shipped main/utility prompt texts when its copies are empty.
            boot.presets.forEach((raw, i) => {
              const p = presets[i]
              if (!p) return
              const legacy = !(raw as { studio?: { sections?: unknown[] } }).studio?.sections
              let changed = legacy
              if (p.id === 'default') {
                const main = p.sections.find((s) => s.marker === 'main')
                if (main && !main.content.trim()) { main.content = DEFAULT_MAIN_PROMPT; changed = true }
                const utils = p.utilityPrompts
                if (!utils.impersonation.trim() && !utils.continueNudge.trim() && !utils.newChat.trim() && !utils.groupNudge.trim()) {
                  p.utilityPrompts = { ...DEFAULT_UTILITY_PROMPTS }
                  changed = true
                }
              }
              if (changed) void j(`/presets/${encodeURIComponent(p.id)}`, { method: 'PUT', body: JSON.stringify({ ...presetToEngine(p), id: p.id }) }).catch(() => {})
            })
          }
          // the list brings summaries (`stub`); a book already loaded whole stays whole (refreshed below)
          const { books: lorebooks, stale: staleBooks } = reconcileBooks(
            get().lorebooks, libraryBooks(boot.lorebooks).map((b) => engineLorebookToUI(b as never, String(b.id ?? ''))), true,
          )
          const regexScripts = boot.regex.map((r) => engineRegexToUI(r as never, String(r.id ?? '')))
          // Transcripts are NOT in the boot payload: chats start unloaded and
          // fill in on open (ensureChatMessages). Lists read preview/
          // messageCount off the meta, so nothing here needs the messages —
          // except the chat the user is about to look at, which rode along.
          const inlineId = boot.activeChat?.meta?.id ?? null
          const chatsFull = boot.chats.map((m) =>
            inlineId && m.id === inlineId
              ? { ...engineChatToUI(boot.activeChat!.meta, boot.activeChat!.messages ?? []), ...pageFields(boot.activeChat, (boot.activeChat!.messages ?? []).length) }
              : engineChatToUI(m, []),
          )
          // Chats on a STOCK preset used to be dragged onto the user's
          // default copy here, and written back — on every hydrate, and a
          // hydrate runs on every look_changed. Picking the stock preset for
          // a chat undid itself a moment later, on disk. The migration this
          // was for now runs at the moment of the switch (updatePreset),
          // where a migration can still be told apart from a choice.
          const withBranches = attachBranches(chatsFull)
          // A dead preset binding shows the preset the engine will really
          // assemble with (it falls back on its own), but the repair is NOT
          // written back: one preset file that momentarily fails to load
          // drops out of the boot payload, and writing would re-point every
          // chat that rode it at the default, for good.
          {
            const presetIds = new Set(presets.map((p) => p.id))
            const defId = presets.find((p) => p.isDefault && !p.readOnly)?.id ?? presets[0]?.id
            if (defId) {
              for (const c of withBranches) {
                if (c.presetId && !presetIds.has(c.presetId)) c.presetId = defId
              }
            }
          }
          // chats that never stored a persona rode the default, so picking a
          // persona anywhere swapped them all — pin each to the persona it
          // shows right now; from here only an explicit switch changes it.
          // Once per load: a switch made while the app is open pins the
          // chats it leaves behind itself (see updatePersona), and a heal
          // running again afterwards would drag them onto the new default.
          if (!personaPinDone) {
            personaPinDone = true
            const defId = personas.find((p) => p.isDefault)?.id
            if (defId) {
              for (const c of withBranches) {
                if (!c.personaId) {
                  c.personaId = defId
                  void j(`/chats/${encodeURIComponent(c.id)}`, { method: 'PATCH', body: JSON.stringify({ personaId: defId }) })
                    .catch(() => undefined)
                }
              }
            }
          }
          // how each group chat plays: the group's defaults with the chat's
          // own turns on top (a group chat's characterId IS the group id)
          const groupCfgById = new Map(boot.groups.map((g) => [String(g.id ?? ''), g]))
          for (const c of withBranches) {
            const g = groupCfgById.get(c.characterId)
            if (!g) continue
            c.groupSettings = chatGroupSettings(g, c.turns)
          }
          // a local optimistic mutation landed while we were fetching — this
          // snapshot is stale; applying it would revert the mutation until
          // its own echo re-hydrates. Drop it; the echo covers us.
          if (mutateSeq !== seqAtStart) return
          // a chat with a generation in flight is AHEAD of the server (the
          // engine writes no transcript until the model answers — only the
          // in-use taint mark, whose file write is what triggered this very
          // hydrate). Swapping in the server snapshot would wipe the staged
          // turn and the live bubble mid-stream; keep the local copy and let
          // the commit's own refreshChat reconcile when the run lands.
          const liveChatId = get().streaming?.chatId ?? null
          const liveLocal = liveChatId ? get().chats.find((c) => c.id === liveChatId) ?? null : null
          // The chat on screen keeps its loaded transcript when this snapshot has none for it:
          // either the transcript was read mid-write by a sidecar (it parses as empty), or the
          // user opened another chat while the snapshot was in flight (only the chat active at
          // the start rode along). Emptying it threw the reader to the top of the log.
          const shownId = get().view === 'chat' ? get().activeChatId : null
          const shownLocal = shownId && shownId !== liveChatId ? get().chats.find((c) => c.id === shownId) ?? null : null
          const chatsOut = withBranches.map((c) => {
            if (liveLocal && c.id === liveChatId) return liveLocal
            if (shownLocal && c.id === shownId && keepShownTranscript(shownLocal, c.messages.length)) return { ...shownLocal, branches: c.branches }
            // the snapshot brings the shown chat's newest messages: older pages the reader loaded stay
            if (shownLocal && c.id === shownId && c.messages.length) return mergeTail(shownLocal, c)
            return c
          })
          // lastChatAt for character cards
          const byId = new Map(characters.map((c) => [c.id, c]))
          for (const c of withBranches) {
            const owner = byId.get(c.characterId)
            if (owner && c.updatedAt > (owner.lastChatAt ?? 0)) owner.lastChatAt = c.updatedAt
          }
          set({
            characters, chats: chatsOut, personas, presets, lorebooks, regexScripts,
            models, favorites: modelList.favorites, engineConnections, model: settings.model, dataBank: databankRes.files ?? [],
            boot: 'ready', hydrated: true, bootError: null,
            // engine-side UI settings (agent-editable, data/settings.json `ui`)
          })
          // a reload mid-reply lands back in the chat: show the reply the engine is still writing (#13)
          const openId = get().view === 'chat' ? get().activeChatId : null
          if (openId) void adoptRunningGeneration(set, get, openId)
          // a profile Molfar (or a hand edit) wrote without `compiled`: write the card's text from it
          // now, so the prompt carries the new fields (DATA-FORMATS, "The profile"); quiet like the
          // other hydrate-time repairs, and the old text lands in the card's versions
          for (const c of solo) {
            if (c.stub) continue // loadCharacter runs the same repair when the card comes
            const patch = adoptMarkedSections(c) ?? compileIfWrittenElsewhere(c)
            if (patch) get().updateCharacter(c.id, patch)
          }
          // a whole card held from before is fetched again only when it changed on disk (Molfar, a
          // sync, an undo): the summary's rev moved, or the engine gives none to compare
          for (const c of fromBoot) {
            const whole = held.get(c.id)
            if (whole && (!c.rev || c.rev !== whole.rev)) void reloadCharacter(set, get, c.id)
          }
          set({ rosterPending: boot.charactersPending ?? 0 })
          void finishRoster(set, get, boot.charactersPending ?? 0)
          for (const b of staleBooks) void reloadBook(set, get, b.id, b.rev, true)
          void finishBooks(set, get, boot.lorebooksPending ?? 0)
          if (settings.ui && !uiDirty) {
            const ui = settings.ui as Record<string, unknown>
            // Object-valued bags (tts, translation, …) merge ONE level deep:
            // a partial bag on disk (hand-edited or from an older build) must
            // never nuke the seeded defaults — a missing speed once crashed
            // the whole Tools page on render.
            set((s) => {
              const merged: Record<string, unknown> = { ...s.settings }
              for (const [k, v] of Object.entries(ui)) {
                const cur = merged[k]
                if (v && typeof v === 'object' && !Array.isArray(v) && cur && typeof cur === 'object' && !Array.isArray(cur)) {
                  merged[k] = { ...(cur as object), ...(v as object) }
                } else {
                  merged[k] = v
                }
              }
              return { settings: merged as unknown as typeof s.settings }
            })
          }
          // image prompt style: refresh the model's backend, style and guidance on each start, so the plugins
          // follow a change in the engine's Settings for users who never reopen the Image Generation tab (silent on failure)
          {
            const ig = get().settings.imageGen
            if (ig?.enabled) {
              void fetchImageModels().then((list) => {
                const cur = get().settings.imageGen
                const m = cur && (list.find((x) => `${x.provider}/${x.id}` === cur.model) ?? list[0])
                if (!cur || !m?.api) return
                const h = modelHints(m)
                if (h.modelApi !== cur.modelApi || h.modelStyle !== cur.modelStyle || h.modelInstructions !== cur.modelInstructions) {
                  get().updateSettings({ imageGen: { ...cur, ...h } })
                }
              }).catch(() => {})
            }
          }
          // 0.9.5: until the user picks a language here, the app follows the shell's (asked once, re-applied on
          // every hydrate; the value may reach settings.json with other settings, languageChosen alone decides)
          if (!get().settings.languageChosen) {
            const follow = (lang: 'en' | 'uk' | null) => {
              if (lang && !get().settings.languageChosen && get().settings.language !== lang) set((s) => ({ settings: { ...s.settings, language: lang } }))
            }
            if (shellLang !== undefined) follow(shellLang)
            else void shellLocale().then((loc) => { shellLang = loc === 'uk' ? 'uk' : loc ? 'en' : null; follow(shellLang) })
          }
          // chat look: the old prose defaults move to the stage look once. The
          // engine copy's own version decides (its `ui` was merged over the local
          // values above, so the local version alone could claim a move it never had)
          const lookFrom = settings.ui ? ((settings.ui as { lookVersion?: number }).lookVersion ?? 1) : (get().settings.lookVersion ?? 1)
          const look = migrateLook(get().settings, lookFrom)
          if (look.changed) set({ settings: look.settings })
          // the normalized shape must reach the ENGINE too — assemble() reads
          // settings.json directly (write-back only when it actually changed)
          if (look.changed) {
            void j('/settings', { method: 'PUT', body: JSON.stringify({ ui: get().settings }) }).catch(() => undefined)
          }
          // library.json — the local collections, agent-editable in ONE file
          const lib = library as Partial<Pick<AppState, 'qrSets' | 'themes' | 'backgrounds' | 'tags' | 'folders' | 'connectionProfiles'>>
          if (Object.keys(lib).length) {
            // built-in themes shipped after this library was written join it
            // (the write-through persists them); the active theme and every
            // existing entry stay untouched
            set((s) => ({ ...s, ...lib, ...(Array.isArray(lib.themes) ? { themes: withBuiltinThemes(lib.themes) } : {}) }))
            libraryOnDisk = JSON.stringify(lib) // echo guard: this IS the disk content
          } else {
            // first boot: materialize data/library.json so agents find every
            // collection on disk from the start
            const cur = get()
            void j('/library', { method: 'PUT', body: JSON.stringify({
              qrSets: cur.qrSets, themes: cur.themes, backgrounds: cur.backgrounds,
              tags: cur.tags, folders: cur.folders, connectionProfiles: cur.connectionProfiles,
            }) }).catch(() => undefined)
            libraryOnDisk = libraryJson()
          }
          // live generation deltas over the kernel WS bus. Connected ONCE per page (#383): every hydrate used to
          // close the socket and open a new one, with new buffers, and a re-hydrate runs a quarter of a second after the
          // chat file changes, i.e. right after a send. The deltas that arrived while the old socket was closed and the
          // new one not yet open, and the ones waiting for the next animation frame in the old closure, were lost: a
          // reply lost its first words, and the text a Stop froze did not start at the beginning of the reply.
          if (!stopStreams) {
            let deltaBuf = ''
            let thinkBuf = ''
            let deltaChatId: ID | null = null
            let deltaFrame = 0
            const armFrame = () => {
              if (!deltaFrame) deltaFrame = requestAnimationFrame(() => { deltaFrame = 0; flushStreamDeltas?.() })
            }
            const flushThinking = (chatId: ID, delta: string) => {
              // reasoning-model thinking arrives live (no typewriter pacing —
              // watching it grow IS the point); the first delta starts the clock,
              // so the wait before the model answers never reads as thinking.
              // Marks keep it IN SEQUENCE: thinking anchors after the last tool
              // call (or at the top), so round-two thinking renders below the
              // tool row it followed, never hoisted above everything.
              const st = get().streaming
              if (!st || st.chatId !== chatId) return
              const marks = (st.marks ?? []).slice()
              const lastToolAt = [...marks].reverse().find((m) => m.kind === 'tool')?.at ?? 0
              const last = marks[marks.length - 1]
              if (last && last.kind === 'think' && last.at === lastToolAt) marks[marks.length - 1] = { ...last, text: last.text + delta }
              else marks.push({ kind: 'think', at: lastToolAt, text: delta, t0: Date.now() })
              set({ streaming: { ...st, thinking: (st.thinking ?? '') + delta, marks, ...(st.thinking == null ? { thinkingT0: Date.now() } : {}) } })
            }
            flushStreamDeltas = () => {
              if (deltaFrame) { cancelAnimationFrame(deltaFrame); deltaFrame = 0 }
              const chatId = deltaChatId
              const think = thinkBuf
              const delta = deltaBuf
              deltaBuf = ''
              thinkBuf = ''
              deltaChatId = null
              if (!chatId) return
              // thinking lands first: within one frame it always preceded the
              // text that closed it
              if (think) flushThinking(chatId, think)
              if (!delta) return
              const st = get().streaming
              if (!st || st.chatId !== chatId) return
              // the chat's preset can turn live rendering OFF (Samplers tab):
              // deltas still accumulate but nothing is revealed until commit
              const chat = get().chats.find((c) => c.id === chatId)
              const preset = chat ? get().presets.find((p) => p.id === chat.presetId) : null
              if (preset && preset.samplers?.streaming === false) return
              // the user's own choice: replies appear only when finished
              if (get().settings.replyDisplay === 'whole') return
              const full = st.full + delta
              // first text token ends the thinking phase — freeze its span so the
              // live block can say "Thought for Xs" WHILE the reply streams
              const thinkingMs = st.thinking && st.thinkingMs == null
                ? Date.now() - (st.thinkingT0 ?? Date.now())
                : st.thinkingMs
              // typewriter reveal chases the arriving text; text after a think
              // mark closes it (its duration freezes, the block relabels)
              const marks = st.marks?.slice()
              const lastMark = marks?.[marks.length - 1]
              if (lastMark && lastMark.kind === 'think' && lastMark.ms == null) {
                marks![marks!.length - 1] = { ...lastMark, ms: Date.now() - lastMark.t0 }
              }
              set({ streaming: { ...st, full, shown: Math.min(full.length, st.shown + Math.ceil(delta.length * 1.5)), ...(marks ? { marks } : {}), ...(thinkingMs != null ? { thinkingMs } : {}) } })
            }
            stopStreams = connectStreams((chatId, _name, delta) => {
              const st = get().streaming
              if (!st || st.chatId !== chatId) return
              // a delta for a different chat than the buffer holds cannot be
              // merged into it: land what is buffered first
              if (deltaChatId && deltaChatId !== chatId) flushStreamDeltas?.()
              deltaChatId = chatId
              deltaBuf += delta
              armFrame()
            }, (paths) => {
              // look_changed with a dist/ path = a fresh BUILD landed (watcher
              // rebuilt the app) — the running bundle is stale, so reload the
              // page instead of re-hydrating data. Anything else is a data-tree
              // change (agent edit, git ops, another tab — and echoes of our own
              // writes): coalesce bursts into one trailing hydrate; a mid-burst
              // re-hydrate would read half-written state and revert optimistic
              // local updates.
              if (paths?.some((p) => p.startsWith('dist'))) {
                // a fresh build landed: the running bundle is stale. Hidden tab
                // defers the reload until it's next seen (same contract as the
                // engine build stamp), and the pending flag stays set — clearing
                // it on a timer would strand the tab on old code forever.
                distReloadPending = true
                const reload = () => reloadWithReason('Reloaded: a new build of the app landed')
                if (document.visibilityState === 'visible') reload()
                else if (!distReloadArmed) {
                  distReloadArmed = true
                  document.addEventListener('visibilitychange', () => {
                    distReloadArmed = false
                    if (document.visibilityState === 'visible' && distReloadPending) reload()
                  }, { once: true })
                }
                return
              }
              // the dashboard's own state and debug files change on every update:
              // no reason to re-hydrate the whole data tree for them
              const QUIET = ['data/dashboard', 'data/_debug']
              const quiet = (p: string) => { const n = p.replace(/\\/g, '/'); return QUIET.some((d) => n === d || n.startsWith(d + '/')) }
              if (paths && paths.length > 0 && paths.every(quiet)) return
              clearTimeout(lookHydrateTimer)
              lookHydrateTimer = setTimeout(() => void get().hydrate(), 250)
            }, (chatId, delta) => {
              const st = get().streaming
              if (!st || st.chatId !== chatId) return
              if (deltaChatId && deltaChatId !== chatId) flushStreamDeltas?.()
              deltaChatId = chatId
              thinkBuf += delta
              armFrame()
            }, (chatId, ev) => {
              // tool-call progress: the mark's `at` anchors it in the text
              // stream (where the model paused); end fills the row's result.
              // The buffered frame lands first — a tool row must not jump ahead
              // of the text and thinking that came before it.
              flushStreamDeltas?.()
              const st = get().streaming
              if (!st || st.chatId !== chatId) return
              const marks = (st.marks ?? []).slice()
              if (ev.phase === 'start') {
                // a tool call after a think mark closes it too
                const lastMark = marks[marks.length - 1]
                if (lastMark && lastMark.kind === 'think' && lastMark.ms == null) {
                  marks[marks.length - 1] = { ...lastMark, ms: Date.now() - lastMark.t0 }
                }
                marks.push({ kind: 'tool', at: st.full.length, name: ev.name, args: ev.args })
              } else {
                for (let i = marks.length - 1; i >= 0; i--) {
                  const m = marks[i]!
                  if (m.kind === 'tool' && !m.done) {
                    marks[i] = { ...m, done: true, resultText: ev.result?.text ?? '', isError: ev.result?.isError }
                    break
                  }
                }
              }
              set({ streaming: { ...st, marks } })
            }, () => {
              // a connection was added/changed engine-side (usually from another
              // tab): the model catalog and connection list are stale — the
              // engine emits AFTER discovery finished, so a plain hydrate lands
              // the fresh list, no view re-entry needed
              void get().hydrate()
            })
          }
          get().runAutoExecutes('onStartup')
          void get().refreshModelParams()
        } catch (e) {
          const msg = e instanceof ApiError && e.status === 401
            ? 'Session expired, log in to Molfar Vertep again.'
            : String((e as Error).message ?? e)
          // a failed REFRESH keeps the data already on screen: only the first
          // boot has nothing to show but the error
          if (get().boot === 'ready') toast.error(tNow('st.refresh', undefined, { why: msg }))
          else set({ boot: 'error', bootError: msg })
        }
        } finally {
          hydrateRunning = false
          if (hydrateQueued) { hydrateQueued = false; void get().hydrate() }
        }
      },

      refreshLorebooks: async () => {
        const seqAtStart = mutateSeq
        try {
          const res = await fetchBookSummaries()
          if (mutateSeq !== seqAtStart) return
          // books the index has not reached yet are not gone: they stay until the follow-up brings the rest
          const { books, stale } = reconcileBooks(
            get().lorebooks, libraryBooks(res.items).map((b) => engineLorebookToUI(b as never, String(b.id ?? ''))), res.pending === 0,
          )
          set({ lorebooks: books })
          for (const b of stale) void reloadBook(set, get, b.id, b.rev, true)
          void finishBooks(set, get, res.pending)
        } catch { /* offline — keep the current list */ }
      },

      loadBook: (id) => {
        const have = get().lorebooks.find((b) => b.id === id)
        if (!have) return Promise.resolve(null)
        if (!have.stub) return Promise.resolve(have)
        return reloadBook(set, get, id, have.rev, false)
      },

      modelFor: (chatId) => {
        const own = chatId ? get().chats.find((c) => c.id === chatId)?.model : null
        return own || get().model
      },

      setChatModel: async (chatId, ref) => {
        get().updateChat(chatId, { model: ref })
        await get().setModel(ref)
      },

      refreshModelParams: async () => {
        void moveProfilesToFavorites(get, set)
        const params = await fetchModelParams()
        if (!params) return
        set({ modelParams: params })
        const st = get()
        if (st.settings.modelParamsMigrated || !st.model) return
        // once: the default preset's samplers become the current model's Chat block (what the
        // model already has stays); the flag is set even when there was nothing to move
        const preset = st.presets.find((p) => p.isDefault) ?? st.presets[0]
        try {
          const moved = preset ? await moveSamplersToModel(st.model, preset, params) : null
          if (moved) {
            set({ modelParams: moved })
            toast.info(t('model.samplersMoved', resolveLanguage(get().settings.language), { preset: preset!.name }))
          }
          get().updateSettings({ modelParamsMigrated: true })
        } catch {
          // the engine refused (an untrusted install, a bad value): try again on the next start
        }
      },

      setModel: async (model) => {
        bumpMutate()
        set({ model })
        try { await j('/settings', { method: 'PUT', body: JSON.stringify({ model }) }) } catch { /* hydrate resyncs */ }
      },

      setView: (v) => {
        if (DRAWER_VIEWS.has(v) && opensAsDrawer(get().view)) { set(openWindow(get(), v)); return }
        set({ view: v, ...leaveWindows(get()) })
      },
      closeDrawer: () => set(closeSection(get())),
      navigate: (v) => {
        if (v !== 'chats') {
          get().setView(v); return
        }
        const { activeChatId, chats } = get()
        const last = activeChatId ? chats.find((c) => c.id === activeChatId) : null
        if (last) set({ view: 'chat', activeChatId: last.id, activeCharacterId: last.characterId, ...leaveWindows(get()) })
        else set({ view: 'chats', activeChatId: null, ...leaveWindows(get()) })
      },
      dropComposerDraft: (chatId, id) => set((s) => {
        if (s.composerDrafts[chatId]?.id !== id) return {}
        const next = { ...s.composerDrafts }
        delete next[chatId]
        return { composerDrafts: next }
      }),
      openChat: (chatId) => {
        const chat = get().chats.find((c) => c.id === chatId)
        set({ view: 'chat', activeChatId: chatId, activeCharacterId: chat?.characterId ?? null, ...leaveWindows(get()) })
        void get().ensureChatMessages(chatId).then(() => {
          void adoptRunningGeneration(set, get, chatId)
          return get().runAutoExecutes('onChatChange', chatId)
        })
      },
      ensureChatMessages: async (chatId, opts) => {
        const chat = get().chats.find((c) => c.id === chatId)
        if (!chat) return
        const whole = opts?.whole === true
        if (chat.messages.length > 0 && !(whole && hasOlder(chat))) return
        const seqAtStart = mutateSeq
        try {
          if (chat.messages.length > 0) {
            // the rest of a chat held by its newest messages: everything before the first one held
            const first = chat.messages[0]!.id
            const r = await j<PageReply>(`/chats/${encodeURIComponent(chatId)}/messages?before=${encodeURIComponent(first)}&limit=0`)
            if (mutateSeq !== seqAtStart) return
            const held = get().chats.find((c) => c.id === chatId)
            if (!held) return
            const page = { messages: (r.messages ?? []).map(engineMessageToUI), ...pageFields(r, (r.messages ?? []).length) }
            const next = strip(prependPage(held, page))
            if (next) set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? next : c)) }))
            else await loadWhole(set, get, chatId)
            return
          }
          const q = whole ? '' : `?tail=${chatTail(get().settings.messagesToLoad || 50)}`
          const r = await j<PageReply & { meta: EngineChatMeta }>(`/chats/${encodeURIComponent(chatId)}${q}`)
          if (mutateSeq !== seqAtStart) return
          set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? { ...uiChat(get, r.meta, r.messages ?? []), ...pageFields(r, (r.messages ?? []).length) } : c)) }))
        } catch { /* the list payload already gave us what it could */ }
      },
      loadEarlierMessages: async (chatId) => {
        const chat = get().chats.find((c) => c.id === chatId)
        if (!chat || !hasOlder(chat) || !chat.messages.length) return false
        const seqAtStart = mutateSeq
        try {
          const limit = chatTail(get().settings.messagesToLoad || 50)
          const r = await j<PageReply>(`/chats/${encodeURIComponent(chatId)}/messages?before=${encodeURIComponent(chat.messages[0]!.id)}&limit=${limit}`)
          if (mutateSeq !== seqAtStart) return false
          const held = get().chats.find((c) => c.id === chatId)
          if (!held) return false
          const next = strip(prependPage(held, { messages: (r.messages ?? []).map(engineMessageToUI), ...pageFields(r, (r.messages ?? []).length) }))
          if (!next) { await refreshChat(set, get, chatId); return false }
          set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? next : c)) }))
          return true
        } catch { return false }
      },
      closeChat: () => {
        // drawer stays as-is: closing the chat under an open section drawer
        // (this fires when the active chat vanishes mid-view, not just from
        // the back button) must not slam the drawer shut in the same frame
        // it opened — an exit before the enter transition paints wedges the
        // sheet portal over the whole page
        set({ view: 'chats', activeChatId: null })
      },
      openCharacter: (charId) => set(charId === null ? { activeCharacterId: null, newGroupId: null } : { activeCharacterId: charId }),
      openCard: (charId) => {
        const view = get().characters.find((c) => c.id === charId)?.isGroup ? 'groups' : 'characters'
        set({ activeCharacterId: charId, ...(opensAsDrawer(get().view)
          ? openWindow(get(), view)
          : { view, ...leaveWindows(get()) }) })
      },
      openCharacterOnTab: (charId, tab) => {
        set({ activeCharacterId: charId, characterEditorTab: tab, ...(opensAsDrawer(get().view) ? openWindow(get(), 'characters') : { view: 'characters' as const }) })
      },
      focusPreset: (presetId) => {
        if (opensAsDrawer(get().view)) set({ focusPresetId: presetId, ...openWindow(get(), 'presets') })
        else set({ view: 'presets', focusPresetId: presetId })
      },
      focusLorebook: (bookId) => {
        if (opensAsDrawer(get().view)) set({ focusLorebookId: bookId, ...openWindow(get(), 'lorebooks') })
        else set({ view: 'lorebooks', focusLorebookId: bookId })
      },
      focusPersona: (personaId) => {
        if (opensAsDrawer(get().view)) set({ focusPersonaId: personaId, ...openWindow(get(), 'personas') })
        else set({ view: 'personas', focusPersonaId: personaId })
      },
      focusLibraryChat: (chatId) => {
        if (opensAsDrawer(get().view)) set({ focusLibraryChatId: chatId, ...openWindow(get(), 'litopys') })
        else set({ view: 'litopys', focusLibraryChatId: chatId })
      },
      openChatsFor: (characterId) => set({ view: 'chats', ...leaveWindows(get()), chatsCharacterFilter: characterId }),
      openChatsForPersona: (personaId) => set({ view: 'chats', ...leaveWindows(get()), chatsPersonaFilter: personaId }),
      focusWorldChat: (chatId) => {
        if (opensAsDrawer(get().view)) set({ focusWorldChatId: chatId, ...openWindow(get(), 'world') })
        else set({ view: 'world', focusWorldChatId: chatId })
      },
      focusWorldProfile: (profileId) => {
        if (opensAsDrawer(get().view)) set({ focusWorldProfileId: profileId, ...openWindow(get(), 'world') })
        else set({ view: 'world', focusWorldProfileId: profileId })
      },
      focusWorldWorld: (worldId, newChat) => {
        const focus = { focusWorldWorldId: worldId, focusWorldNewChat: newChat ?? null }
        if (opensAsDrawer(get().view)) set({ ...focus, ...openWindow(get(), 'world') })
        else set({ view: 'world', ...focus })
      },
      focusBackgroundFolder: (folderId) => {
        if (opensAsDrawer(get().view)) set({ focusBackgroundFolderId: folderId, ...openWindow(get(), 'extensions') })
        else set({ view: 'extensions', focusBackgroundFolderId: folderId })
      },
      openWorldOpening: (chatId, fresh = false) => set({ worldOpening: { chatId, fresh } }),
      closeWorldOpening: () => set({ worldOpening: null }),
      reloadChat: (chatId) => refreshChat(set, get, chatId),
      setSettingsSection: (s) => {
        // these two sections are part of Models now; old links still carry their ids
        if (s === 'card-tasks' || s === 'helper-models') { get().setView('models'); return }
        // a phone already on the Settings page changes the section in place: a drawer over it showed the list again
        if (get().view === 'settings' && !get().drawer && !isDesktopViewport()) set({ selectedSettingsSection: s })
        else if (opensAsDrawer(get().view)) set({ selectedSettingsSection: s, ...openWindow(get(), 'settings') })
        else set({ selectedSettingsSection: s, view: 'settings' })
      },
      updateSettings: (patch) => {
        bumpMutate()
        set((s) => ({ settings: { ...s.settings, ...patch } }))
        // write-through: the full settings object rides in the app's
        // data/settings.json (`ui` key) so agents can read AND edit it on
        // disk — open clients pick agent edits up via look_changed → hydrate
        const ui = get().settings
        clearTimeout(uiSyncTimer)
        const edit = ++uiEditSeq
        uiDirty = true
        uiSyncTimer = setTimeout(() => {
          const sent = j('/settings', { method: 'PUT', body: JSON.stringify({ ui }) })
          writeThrough('settings', sent)
          void sent.then(() => undefined, () => undefined).then(() => { if (uiEditSeq === edit) uiDirty = false })
        }, 500)
      },

      // ─────────────────────────────────────────── generation (real, streamed) ──
      sendMessage: async (chatId, content, opts) => {
        const { chats, presets } = get()
        const chat = chats.find((c) => c.id === chatId)
        if (!chat || get().streaming?.chatId === chatId) return 'not-sent'
        const activePreset =
          presets.find((p) => p.id === chat.presetId) ?? presets.find((p) => p.isDefault) ?? presets[0]
        // `send_if_empty`: an empty box is replaced by this
        // text; when the replacement is also blank, NO user turn is added and
        // the model just continues (engine: allowEmpty send).
        const effective = content.trim() || (opts?.noEmptySend ? '' : activePreset?.utilityPrompts.emptySend.trim() || '')
        get().runAutoExecutes('onUser', chatId)
        // auto-translate inputs: the outgoing turn is translated into the
        // model's language BEFORE it is sent — the model reads the
        // translation, and the typed original is attached as the message's
        // displayed translation (under what the model actually received)
        const outMode = get().settings.translation.autoMode
        let sendText = effective
        let typedOriginal: string | null = null
        // [[stage directions]] are not the player's words: only the words are translated, and the directions
        // are put back in their brackets so the engine can still cut them out (Molfar.Vertep#368)
        const typedParts = splitDirections(effective)
        if ((outMode === 'inputs' || outMode === 'both') && typedParts.text.trim()) {
          const tr = get().settings.translation
          try {
            const r = await j<{ text: string }>('/translate', {
              method: 'POST',
              body: JSON.stringify({ text: typedParts.text, target: tr.internalLanguage, provider: tr.provider, deeplKey: tr.deeplKey }),
            })
            if (r.text.trim() && r.text.trim() !== typedParts.text.trim()) {
              typedOriginal = typedParts.text
              sendText = withDirections(r.text.trim(), typedParts.directions)
            }
          } catch { /* provider failed — send exactly what was typed */ }
        }
        // the player's word on this message's roll goes to the World DM first: its code rolls while the request is built
        const dicePick = useDicePick.getState().chats[chatId]
        if (dicePick) {
          try {
            await postDicePick(chatId, dicePick)
            setDicePick(chatId, null)
          } catch {
            toast.error(t('world.pick.failed', resolveLanguage(get().settings.language)))
            return 'not-sent'
          }
        }
        const before = new Set(chat.messages.map((m) => m.id))
        // whether THIS send was stopped is told by the clock, not by a flag per chat: a second send started right after a
        // Stop used to clear the flag before this one had read it, and the stopped message came back into the box (#384)
        const sentAt = Date.now()
        const run = runGeneration(set, get, chatId, 'send', {
          ...(sendText ? { text: sendText } : { text: '', allowEmpty: true }),
          ...(opts?.attachments?.length ? { attachments: opts.attachments } : {}),
        }, { userText: sendText, attachments: opts?.attachments })
        if (typedOriginal) {
          const attach = () => {
            const cur = get().chats.find((c) => c.id === chatId)
            const lastUser = cur?.messages.slice().reverse().find((m) => m.role === 'user')
            if (lastUser && !lastUser.translation) get().setMessageTranslation(chatId, lastUser.id, typedOriginal)
          }
          attach() // the staged bubble shows it immediately
          void run.then(attach, attach) // and again once the commit replaced the staged row
        }
        const ok = await run.catch(() => false)
        if (ok || !sendText.trim()) return 'sent'
        // stopped by the user: the engine may have stored the turn already; leave the box alone
        if ((userStoppedAt.get(chatId) ?? 0) >= sentAt) return 'stopped'
        // the run failed: the transcript is refreshed by now; the turn either landed or it did not
        const landed = get().chats.find((c) => c.id === chatId)?.messages.some((m) =>
          m.role === 'user' && !before.has(m.id) && !m.id.startsWith('pending-') && m.swipes[m.activeSwipe]?.content === splitDirections(sendText).text)
        // the message comes back to the box, and the choice for its roll with it
        if (!landed && dicePick) setDicePick(chatId, dicePick)
        return landed ? 'sent' : 'not-sent'
      },
      stopStreaming: () => {
        flushStreamDeltas?.()
        const st = get().streaming
        if (!st) return
        if (st.adopted) {
          // a run this page did not start (it was reloaded mid-reply): we cannot cancel it the
          // client-authoritative way (the user's message is not stored yet), so stop waiting only
          dropAdopted(set, get, st.chatId, st.messageId)
          toast.info(tNow('st.stoppedWaiting'))
          return
        }
        userStoppedAt.set(st.chatId, Date.now())
        activeGens.get(st.chatId)?.abort()
        // cancel is CLIENT-AUTHORITATIVE: freeze NOW on the bytes on screen
        // (the fetch abort clears streaming moments later, so there is
        // nothing to wait for), then tell the engine to discard its own
        // completion and commit these exact bytes through the cancelled
        // route — identical by construction, no race between two versions
        const stagedUser = get().chats.find((c) => c.id === st.chatId)
          ?.messages.find((m) => m.id.startsWith('pending-') && m.role === 'user')
        // the last message the engine had before this send: if a turn landed after it, the engine's own commit
        // won the race with the abort and the cancelled commit must not write the turn a second time (#119)
        const afterMessageId = get().chats.find((c) => c.id === st.chatId)
          ?.messages.filter((m) => !m.id.startsWith('pending-')).at(-1)?.id
        const frozen = freezeCancelledStream(set, get, st)
        if (get().streaming?.chatId === st.chatId) set({ streaming: null })
        void (async () => {
          try { await j('/__abort', { method: 'POST', body: JSON.stringify({ chatId: st.chatId }) }) } catch { /* already gone */ }
          if (!frozen.keep) return
          try {
            await j(`/chats/${encodeURIComponent(st.chatId)}/cancelled`, {
              method: 'POST',
              body: JSON.stringify({
                text: frozen.text,
                genMs: frozen.genMs,
                ...(get().modelFor(st.chatId) ? { model: get().modelFor(st.chatId) } : {}),
                ...(frozen.parts.length ? { parts: frozen.parts } : {}),
                ...(frozen.isStaged
                  ? {
                      ...(afterMessageId ? { afterMessageId } : {}),
                      ...(stagedUser && (stagedUser.swipes[0]?.content || stagedUser.directions?.length)
                        ? { userText: withDirections(stagedUser.swipes[0]?.content ?? '', stagedUser.directions ?? []) } : {}),
                      ...(stagedUser?.attachments?.length ? { attachments: stagedUser.attachments } : {}),
                    }
                  : { targetMessageId: st.messageId, ...(frozen.expectedSwipes != null ? { expectedSwipes: frozen.expectedSwipes } : {}) }),
              }),
            })
          } catch { /* 409: a real commit beat the abort — the reconcile shows it */ }
          // reconcile fast with targeted single-chat refreshes
          for (const delay of [500, 1500]) {
            await new Promise((r) => setTimeout(r, delay))
            if (get().streaming || !get().chats.some((c) => c.id === st.chatId)) return
            await refreshChat(set, get, st.chatId)
          }
        })()
      },
      tickStream: () => {
        const st = get().streaming
        if (!st) return
        if (st.shown >= st.full.length) return
        // a steady typewriter, but never far behind the model: a backlog drains
        // in about a dozen ticks (a fast model or a slow phone's timers)
        const step = Math.max(3, Math.ceil((st.full.length - st.shown) / 12))
        set({ streaming: { ...st, shown: Math.min(st.full.length, st.shown + step) } })
      },
      regenerate: (chatId, messageId, guidance) => {
        const chat = get().chats.find((c) => c.id === chatId)
        if (!chat || get().streaming?.chatId === chatId) return
        const lastChar = [...chat.messages].reverse().find((m) => m.role === 'assistant' && !m.picture)
        if (messageId && messageId !== lastChar?.id) {
          toast.error(tNow('st.onlyLatest'))
          return
        }
        if (!lastChar) return
        const hint = guidance?.trim()
        // the World DM takes back what it wrote from the reply that is about to be replaced; the generation waits for it
        void rollbackWorld(chatId, lastChar.id)
        void runGeneration(set, get, chatId, 'swipe', { dir: 1, ...(hint ? { guidance: hint } : {}) }, { regenerateInto: lastChar.id })
      },
      addSwipe: (chatId) => get().regenerate(chatId),
      setSwipe: (chatId, messageId, index) => {
        const chat = get().chats.find((c) => c.id === chatId)
        const msg = chat?.messages.find((m) => m.id === messageId)
        const swipe = msg?.swipes[index]
        if (!chat || !msg || !swipe) return
        bumpMutate()
        // optimistic flip: expand the name macros locally so greetings render
        // correctly at once; the engine POST below is authoritative and
        // reconciles the exact text when it lands (single round trip, no
        // full-chat refetch — that trio of awaits was the swipe lag)
        const persona = get().personas.find((p) => p.id === chat.personaId)
        const char = get().characters.find((c) => c.id === msg.characterId)
        const text = swipe.content
          .replace(/\{\{user\}\}/gi, persona?.name ?? 'User')
          .replace(/\{\{char\}\}/gi, char?.name ?? msg.authorName ?? '')
        set((s) => ({
          chats: s.chats.map((c) => (c.id === chatId
            ? { ...c, messages: c.messages.map((m) => (m.id === messageId
              ? { ...m, activeSwipe: index, swipes: m.swipes.map((sw, i) => (i === index ? { ...sw, content: text } : sw)) }
              : m)) }
            : c)),
        }))
        void (async () => {
          // rapid swipe spam: only the LAST issued request may apply — an
          // older response resolving after a newer one must not win
          const mySeq = (swipeReqs.get(messageId) ?? 0) + 1
          swipeReqs.set(messageId, mySeq)
          try {
            const r = await j<{ message: { text?: string }; swipe: number; count: number }>(
              `/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/swipe`,
              { method: 'POST', body: JSON.stringify({ index }) },
            )
            if (swipeReqs.get(messageId) !== mySeq) return
            set((s) => ({
              chats: s.chats.map((c) => (c.id === chatId
                ? { ...c, messages: c.messages.map((m) => (m.id === messageId
                  ? { ...m, activeSwipe: r.swipe, swipes: m.swipes.map((sw, i) => (i === r.swipe ? { ...sw, content: String(r.message?.text ?? sw.content) } : sw)) }
                  : m)) }
                : c)),
            }))
            // the World DM follows the swipe now showing
            void rollbackWorld(chatId)
            // the dashboard follows the swipe now showing as the newest message
            if (get().chats.find((c) => c.id === chatId)?.messages.at(-1)?.id === messageId) {
              void triggerDashUpdate(chatId, 'swipe', () => get().streaming?.chatId === chatId).then(() => applySceneBackground(chatId, get()))
            }
          } catch (e) {
            toast.error(String((e as Error).message ?? e))
            void refreshChat(set, get, chatId)
          }
        })()
      },
      deleteSwipe: (chatId, messageId, swipeIndex) => {
        void (async () => {
          try {
            await j(`/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/swipes/${swipeIndex}`, { method: 'DELETE' })
            void rollbackWorld(chatId)
            await refreshChat(set, get, chatId)
          } catch (e) { toast.error(String((e as Error).message ?? e)) }
        })()
      },
      editReasoning: (chatId, messageId, text) => {
        bumpMutate()
        // optimistic, then commit — same shape as editMessage but for the
        // thinking block only (active swipe)
        set((s) => ({ chats: s.chats.map((c) => c.id !== chatId ? c : {
          ...c, messages: c.messages.map((m) => m.id === messageId
            ? { ...m, swipes: m.swipes.map((sw, i) => (i === m.activeSwipe ? { ...sw, reasoning: text } : sw)) }
            : m),
        }) }))
        void j(`/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`, {
          method: 'PATCH', body: JSON.stringify({ reasoning: text }),
        }).catch((e) => { toast.error(String((e as Error).message ?? e)); void refreshChat(set, get, chatId) })
      },
      editThinkPart: (chatId, messageId, partIndex, text) => {
        bumpMutate()
        set((s) => ({ chats: s.chats.map((c) => c.id !== chatId ? c : {
          ...c, messages: c.messages.map((m) => m.id === messageId
            ? { ...m, swipes: m.swipes.map((sw, i) => (i === m.activeSwipe && sw.parts
              ? { ...sw, parts: sw.parts.map((p, pi) => (pi === partIndex && p.type === 'thinking' ? { ...p, text } : p)) }
              : sw)) }
            : m),
        }) }))
        void j(`/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`, {
          method: 'PATCH', body: JSON.stringify({ think: { index: partIndex, text } }),
        }).catch((e) => { toast.error(String((e as Error).message ?? e)); void refreshChat(set, get, chatId) })
      },
      editMessage: (chatId, messageId, content) => {
        bumpMutate()
        // optimistic edit, then commit; a [[direction]] typed into an edit of a player's message
        // leaves the words and joins the kept ones, as the engine does
        set((s) => ({ chats: s.chats.map((c) => c.id !== chatId ? c : {
          ...c, messages: c.messages.map((m) => {
            if (m.id !== messageId) return m
            const cut = m.role === 'user' ? splitDirections(content) : { text: content, directions: [] as string[] }
            return {
              ...m, edited: true,
              swipes: m.swipes.map((sw, i) => (i === m.activeSwipe ? { ...sw, content: cut.text } : sw)),
              ...(cut.directions.length ? { directions: [...(m.directions ?? []), ...cut.directions].slice(0, DIRECTIONS_MAX) } : {}),
            }
          }),
        }) }))
        void (async () => {
          try {
            await j(`/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`, {
              method: 'PATCH', body: JSON.stringify({ text: content }),
            })
            // an edit of the newest message changes what the dashboard should read
            if (get().chats.find((c) => c.id === chatId)?.messages.at(-1)?.id === messageId) {
              void triggerDashUpdate(chatId, 'edit', () => get().streaming?.chatId === chatId).then(() => applySceneBackground(chatId, get()))
            }
          } catch (e) {
            toast.error(String((e as Error).message ?? e))
            await refreshChat(set, get, chatId)
          }
        })()
      },
      deleteMessage: (chatId, messageId, mode = 'this') => {
        const all = get().chats.find((c) => c.id === chatId)?.messages ?? []
        const idx = all.findIndex((m) => m.id === messageId)
        if (idx < 0) return
        // below keeps the anchor: only what comes after it dies
        const doomed = mode === 'this' ? [all[idx]!] : mode === 'above' ? all.slice(0, idx) : all.slice(idx + 1)
        deleteWithUndo(set, get, chatId, doomed.map((m) => m.id), [[messageId, mode === 'this' ? 'one' : mode]])
      },
      deleteMessages: (chatId, messageIds) => {
        const all = get().chats.find((c) => c.id === chatId)?.messages ?? []
        const kill = new Set(messageIds)
        const first = all.findIndex((m) => kill.has(m.id))
        if (first < 0) return
        const ids = all.filter((m) => kill.has(m.id)).map((m) => m.id)
        // everything from one message down is one cut, not a request per message
        const tail = ids.length === all.length - first
        const cuts: Array<[ID, DeleteScope]> = !tail ? ids.map((id) => [id, 'one'])
          : first > 0 ? [[all[first - 1]!.id, 'below']]
          : [[ids[0]!, 'below'], [ids[0]!, 'one']]
        deleteWithUndo(set, get, chatId, ids, cuts)
      },
      setDeleteMode: (on) => set({ deleteMode: on }),
      setHelpOpen: (v) => set({ helpOpen: v }),
      setGuideHelpOpen: (v) => set({ guideHelpOpen: v }),
      toggleHidden: (chatId, messageId) => {
        const chat = get().chats.find((c) => c.id === chatId)
        const msg = chat?.messages.find((m) => m.id === messageId)
        if (!msg) return
        bumpMutate()
        set((s) => ({ chats: s.chats.map((c) => c.id !== chatId ? c : {
          ...c, messages: c.messages.map((m) => (m.id === messageId ? { ...m, hidden: !m.hidden } : m)),
        }) }))
        void j(`/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`, {
          method: 'PATCH', body: JSON.stringify({ hidden: !msg.hidden }),
        }).catch((e) => toast.error(String((e as Error).message ?? e)))
      },
      setMessageTranslation: (chatId, messageId, translation) => {
        bumpMutate()
        set((s) => ({ chats: s.chats.map((c) => c.id !== chatId ? c : {
          ...c, messages: c.messages.map((m) => (m.id === messageId ? { ...m, translation: translation ?? undefined } : m)),
        }) }))
        void j(`/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`, {
          method: 'PATCH', body: JSON.stringify({ translation }),
        }).catch(() => undefined) // translation is cosmetic — no error toast
      },
      setMessageDirections: (chatId, messageId, directions) => {
        bumpMutate()
        const kept = directions.map((d) => d.trim()).filter(Boolean)
        set((s) => ({ chats: s.chats.map((c) => c.id !== chatId ? c : {
          ...c, messages: c.messages.map((m) => {
            if (m.id !== messageId) return m
            const { directions: _gone, ...rest } = m
            return kept.length ? { ...rest, edited: true, directions: kept } : { ...rest, edited: true }
          }),
        }) }))
        void updateMessageDirections(chatId, messageId, kept).catch((e) => {
          toast.error(String((e as Error).message ?? e))
          void refreshChat(set, get, chatId)
        })
      },
      toggleBookmark: (chatId, messageId, label) => {
        const chat = get().chats.find((c) => c.id === chatId)
        const msg = chat?.messages.find((m) => m.id === messageId)
        if (!msg) return
        const next = !msg.bookmarked
        bumpMutate()
        set((s) => ({ chats: s.chats.map((c) => c.id !== chatId ? c : {
          ...c, messages: c.messages.map((m) => (m.id === messageId ? { ...m, bookmarked: next, bookmarkLabel: label ?? m.bookmarkLabel } : m)),
        }) }))
        void j(`/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`, {
          method: 'PATCH', body: JSON.stringify({ bookmarked: next, bookmarkLabel: label ?? msg.bookmarkLabel }),
        }).catch((e) => toast.error(String((e as Error).message ?? e)))
      },
      moveMessage: (chatId, messageId, dir) => {
        bumpMutate()
        set((s) => ({ chats: s.chats.map((c) => {
          if (c.id !== chatId) return c
          const idx = c.messages.findIndex((m) => m.id === messageId)
          const to = idx + dir
          if (idx < 0 || to < 0 || to >= c.messages.length) return c
          const messages = [...c.messages]
          const tmp = messages[idx]!
          messages[idx] = messages[to]!
          messages[to] = tmp
          return { ...c, messages }
        }) }))
        void j(`/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/move`, {
          method: 'POST', body: JSON.stringify({ dir }),
        }).catch((e) => { toast.error(String((e as Error).message ?? e)); void refreshChat(set, get, chatId) })
      },
      impersonate: (chatId) => {
        if (get().streaming?.chatId === chatId) return
        // the result belongs to this chat and to the draft as it reads now (GitHub #29): the
        // composer applies it only while that draft is unchanged
        const id = uid('fill')
        const base = readDraft(chatId)
        const marker = `impersonate-${id}`
        const clear = (s: AppState) => (s.streaming?.messageId === marker ? { streaming: null } : {})
        set({ streaming: { chatId, messageId: marker, full: '', shown: 0, startedAt: Date.now() } })
        void (async () => {
          try {
            const r = await j<{ text: string }>(`/chats/${encodeURIComponent(chatId)}/impersonate`, {
              method: 'POST', body: JSON.stringify(get().modelFor(chatId) ? { model: get().modelFor(chatId) } : {}),
            })
            set((s) => ({ composerDrafts: { ...s.composerDrafts, [chatId]: { id, chatId, text: r.text, base, kind: 'impersonate' } }, ...clear(s) }))
          } catch (e) {
            set(clear)
            toast.error(String((e as Error).message ?? e))
          }
        })()
      },
      polishDraft: (chatId, text) => {
        if (get().streaming?.chatId === chatId || !text.trim()) return
        // like Write for me (#29): the result belongs to this chat and to the draft as it
        // reads now; the composer puts it in only while the draft is unchanged
        const id = uid('fill')
        const marker = `polish-${id}`
        const clear = (s: AppState) => (s.streaming?.messageId === marker ? { streaming: null } : {})
        set({ streaming: { chatId, messageId: marker, full: '', shown: 0, startedAt: Date.now() } })
        void (async () => {
          try {
            const model = get().modelFor(chatId)
            const r = await j<{ text?: string }>(`/polish/chats/${encodeURIComponent(chatId)}`, {
              method: 'POST', body: JSON.stringify({ text, ...(model ? { model } : {}) }),
            })
            const polished = r?.text?.trim() ? r.text : ''
            if (!polished) throw new Error(tNow('st.empty'))
            set((s) => ({ composerDrafts: { ...s.composerDrafts, [chatId]: { id, chatId, text: polished, base: text, kind: 'polish' } }, ...clear(s) }))
          } catch (e) {
            set(clear)
            toast.error(String((e as Error).message ?? e))
          }
        })()
      },
      continueReply: (chatId) => {
        // continue extends the LAST assistant message — stream it in place
        const chat = get().chats.find((c) => c.id === chatId)
        const lastAsst = [...(chat?.messages ?? [])].reverse().find((m) => m.role === 'assistant' && !m.picture)
        void runGeneration(set, get, chatId, 'continue', {}, lastAsst ? { regenerateInto: lastAsst.id } : undefined)
      },
      forkChat: async (chatId, messageId, swipe) => {
        const r = await j<{ meta: EngineChatMeta; messages: EngineMessage[] }>(`/chats/${encodeURIComponent(chatId)}/fork`, {
          method: 'POST', body: JSON.stringify(Number.isInteger(swipe) ? { messageId, swipe } : { messageId }),
        })
        bumpMutate()
        const forked = uiChat(get, r.meta, r.messages ?? [])
        set((s) => ({ chats: attachBranches([forked, ...s.chats]) }))
        toast.success(tNow('st.forked'))
        return forked.id
      },
      forkAndOpen: async (chatId, messageId, swipe) => {
        // forkChat says "Forked" itself once the branch exists (Molfar.Vertep#759)
        try {
          const id = await get().forkChat(chatId, messageId, swipe)
          get().openChat(id)
        } catch (e) {
          toast.error(String((e as Error).message ?? e))
        }
      },
      updateChat: (chatId, patch) => {
        bumpMutate()
        set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? { ...c, ...patch } : c)) }))
        const body = chatPatchOf(patch)
        return (async () => {
          try {
            if (Object.keys(body).length) {
              await j(`/chats/${encodeURIComponent(chatId)}`, { method: 'PATCH', body: JSON.stringify(body) })
              // a chat nobody has answered yet re-reads {{user}} in its greeting on the engine's side
              if ('personaId' in body) await refreshChat(set, get, chatId)
            }
            return true
          } catch (e) {
            toast.error(String((e as Error).message ?? e))
            return false
          }
        })()
      },
      setChatLook: async (chatId, look) => {
        bumpMutate()
        try {
          await j(`/chats/${encodeURIComponent(chatId)}`, { method: 'PATCH', body: JSON.stringify(chatPatchOf({ look })) })
        } catch (e) {
          toast.error(String((e as Error).message ?? e))
          return false
        }
        // a snapshot asked for while this was on its way may be older
        bumpMutate()
        set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? { ...c, look: look ?? null } : c)) }))
        return true
      },
      saveTheme: (theme) => putThemes([...get().themes, theme]),
      dropTheme: (id) => putThemes(get().themes.filter((x) => x.id !== id || x.builtin)),
      setChatPreset: async (chatId, body) => {
        const before = get().chats.find((c) => c.id === chatId)
        if (!before) return
        // an archived chat (#263) is read only: its preset and picks stay as they were
        if (before.archived === true) { toast.info(t('chats.archive.readOnly')); return }
        bumpMutate()
        // show the pick at once; the engine's meta (with the note) replaces it a moment later
        const nextPresetId = body.presetId ?? before.presetId
        const optimistic = (() => {
          if (!nextPresetId) return before.presetVars
          const all = { ...(before.presetVars ?? {}) }
          const cur: Record<string, string | string[]> = body.reset ? {} : { ...(all[nextPresetId] ?? {}) }
          for (const [k, v] of Object.entries(body.vars ?? {})) {
            if (v === null) delete cur[k]
            else cur[k] = v
          }
          if (Object.keys(cur).length) all[nextPresetId] = cur
          else delete all[nextPresetId]
          return all
        })()
        set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? { ...c, presetId: nextPresetId ?? c.presetId, presetVars: optimistic } : c)) }))
        try {
          const meta = await j<EngineChatMeta>(`/chats/${encodeURIComponent(chatId)}/preset`, { method: 'POST', body: JSON.stringify(body) })
          set((s) => ({
            chats: s.chats.map((c) => (c.id === chatId
              ? { ...c, presetId: meta.presetId ?? c.presetId, presetVars: meta.presetVars, presetNotes: meta.presetNotes?.length ? meta.presetNotes : undefined }
              : c)),
          }))
        } catch (e) {
          set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? { ...c, presetId: before.presetId, presetVars: before.presetVars } : c)) }))
          toast.error(String((e as Error).message ?? e))
        }
      },
      fetchPresetCosts: (presetId, body) =>
        j<PresetCosts>(`/preset-costs/${encodeURIComponent(presetId)}`, { method: 'POST', body: JSON.stringify(body ?? {}) }),
      fetchPresetFeatures: async (presetId, chatId) => {
        try { return (await j<{ features: PresetFeature[] }>(`/preset-features/${encodeURIComponent(presetId)}?chatId=${encodeURIComponent(chatId)}`)).features }
        catch { return [] }
      },
      fetchPresetMemory: async (characterId) => {
        try { return await j<PresetMemory>(`/preset-memory/${encodeURIComponent(characterId)}`) }
        catch { return { presetId: null, vars: {} } }
      },
      presetDefaults: null,
      loadPresetDefaults: async () => {
        const have = get().presetDefaults
        if (have) return have
        try {
          const all = await j<Record<ID, Record<string, string | string[]>>>('/preset-defaults')
          set({ presetDefaults: all ?? {} })
          return all ?? {}
        } catch { return {} }
      },
      setPresetDefault: async (presetId, vars) => {
        try {
          const all = await j<Record<ID, Record<string, string | string[]>>>(`/preset-defaults/${encodeURIComponent(presetId)}`, { method: 'PUT', body: JSON.stringify({ vars }) })
          set({ presetDefaults: all ?? {} })
        } catch (e) {
          toast.error(String((e as Error).message ?? e))
        }
      },
      presetSetups: null,
      loadPresetSetups: async () => {
        const have = get().presetSetups
        if (have) return have
        try {
          const all = await j<Record<ID, PresetSetups>>('/preset-setups')
          set({ presetSetups: all ?? {} })
          return all ?? {}
        } catch { return {} }
      },
      savePresetSetups: async (presetId, setups) => {
        try {
          const all = (await j<Record<ID, PresetSetups>>(`/preset-setups/${encodeURIComponent(presetId)}`, { method: 'PUT', body: JSON.stringify(setups) })) ?? {}
          // the starred setup is the preset's default for new chats: keep the new-chat step's copy in step
          const defaults: Record<ID, Record<string, string | string[]>> = {}
          for (const [pid, v] of Object.entries(all)) {
            const star = v.items.find((x) => x.id === v.defaultId)
            if (star) defaults[pid] = star.picks
          }
          set({ presetSetups: all, presetDefaults: defaults })
          return true
        } catch (e) {
          toast.error(String((e as Error).message ?? e))
          return false
        }
      },
      newChat: async (charId, greetingIndex = 0, opts) => {
        const { personas, model } = get()
        const char = get().characters.find((c) => c.id === charId)
        const persona = personaForNewChat(personas, charId)
        const personaId = opts && 'personaId' in opts ? opts.personaId ?? null : persona?.id ?? null
        const chatModel = opts?.model ?? model
        const r = await j<{ meta: EngineChatMeta; messages: EngineMessage[] }>('/chats', {
          method: 'POST',
          body: JSON.stringify({
            ...(char?.isGroup ? { groupId: charId } : { characterId: charId }),
            ...(personaId ? { personaId } : {}),
            ...(chatModel ? { model: chatModel } : {}),
            ...(opts?.presetId ? { presetId: opts.presetId, presetVars: opts.presetVars ?? {} } : {}),
            ...(char?.isGroup && opts?.turns ? { turns: opts.turns } : {}),
            // the agent set picked on the New chat screen; none picked = the chat follows the default set
            ...(opts?.agents ? { agents: { v: 1, ...opts.agents } } : {}),
          }),
        })
        let chat = uiChat(get, r.meta, r.messages ?? [])
        // greeting picker: rotate the seeded greeting swipes to the chosen one
        if (greetingIndex > 0) {
          const mid = chat.messages[0]?.id
          if (mid) {
            try {
              await j(`/chats/${encodeURIComponent(chat.id)}/messages/${encodeURIComponent(mid)}/swipe`, {
                method: 'POST', body: JSON.stringify({ index: greetingIndex }),
              })
              const fresh = await j<{ meta: EngineChatMeta; messages: EngineMessage[] }>(`/chats/${encodeURIComponent(chat.id)}`)
              chat = uiChat(get, fresh.meta, fresh.messages ?? [])
            } catch { /* greeting rotation is best-effort */ }
          }
        }
        // a new group chat starts with Direction on when its model is picked (#496)
        if (char?.isGroup) {
          await directionOnForNewChat(chat.id, opts?.direction ?? char.group?.direction !== false)
          // the group's default genre (the rules need no model, so they are set whether or not Direction is on yet)
          await directionSetForNewChat(chat.id, char.group?.directionSet)
        }
        bumpMutate()
        set((s) => ({ chats: attachBranches([chat, ...s.chats]) }))
        return chat.id
      },
      startChatAndOpen: async (charId, greetingIndex) => {
        // a short step with the preset and its choices, unless the user turned it off or there is
        // nothing to choose (one preset without variables, and no agent set to pick; the first time, the ready agents count as something to choose)
        const { settings, presets } = get()
        if (settings.askPresetOnNewChat !== false && presets.length > 0) {
          const pre = presets.find((p) => p.isDefault) ?? presets[0]
          const hasSets = presets.length > 1 || pre.variables.length > 0 ? false : (await listAgentSets().catch(() => [])).length > 0
          // a player who has not yet been shown the ready agents gets the step once, even with nothing else to choose (Molfar.Vertep#396)
          const offerFresh = presets.length > 1 || pre.variables.length > 0 || hasSets || offerShown() ? false : (await listInstalledAgents().catch(() => null)) !== null
          // a group's chat always gets the step: Direction is one of its choices (#496)
          const isGroup = get().characters.find((c) => c.id === charId)?.isGroup === true
          // and so does a player who has no name yet: the greeting is about to use it
          const askName = needsPlayerName(personaForNewChat(get().personas, charId))
          if (askName || isGroup || presets.length > 1 || pre.variables.length > 0 || hasSets || offerFresh) {
            set({ newChatStep: { charId, greetingIndex } })
            return
          }
        }
        await get().startChatWith(charId, greetingIndex)
      },
      startChatWith: async (charId, greetingIndex, opts) => {
        try {
          const id = await get().newChat(charId, greetingIndex, opts)
          // "Reply" from a letter (letter-reader.tsx): the quote waits in the new chat's message box
          const quote = takeQuote(charId)
          if (quote) set((s) => ({ composerDrafts: { ...s.composerDrafts, [id]: { id: uid('fill'), chatId: id, text: quote, base: '', kind: 'letter' } } }))
          if (opts?.continues) {
            // the same link the Canvas draws: the earlier chat's story rides along as backstory
            try {
              const { setLitLink } = await import('@/components/library/litopys-api')
              const linked = await setLitLink(id, opts.continues)
              const { noteLinkArchived } = await import('@/lib/archive')
              noteLinkArchived(linked.archived)
            } catch (e) { toast.error(String((e as Error).message ?? e)) }
          }
          if (opts?.world) {
            // a chat in a world: the world goes in first, then the player writes the start (the chat opens after that)
            try {
              const carried = await carryWorld(id, opts.world)
              // a continuation carries the world and goes straight on: no opening dialog (#262)
              if (!opts.quietWorld) {
                // a saved world with its own start (a world package) offers it in place of a drafted one
                set({ worldOpening: { chatId: id, fresh: true, ...(carried.opening ? { preset: carried.opening } : {}) } })
                return
              }
            } catch (e) { toast.error(String((e as Error).message ?? e)) }
          }
          get().openChat(id)
        } catch (e) { toast.error(String((e as Error).message ?? e)) }
      },
      createGroup: async (name, memberIds) => {
        const gid = uid('grp')
        await j(`/groups/${encodeURIComponent(gid)}`, {
          method: 'PUT',
          body: JSON.stringify({ id: gid, name, memberIds, mode: 'natural', mutedIds: [], generationMode: 'narrator', ...NEW_GROUP_DYNAMICS }),
        })
        const members = get().characters.filter((c) => memberIds.includes(c.id))
        bumpMutate()
        set((s) => ({ newGroupId: gid, characters: [...s.characters, groupToCharacter({ id: gid, name, memberIds, mode: 'natural', mutedIds: [], generationMode: 'narrator', ...NEW_GROUP_DYNAMICS }, members)] }))
        return gid
      },
      convertToGroup: async (chatId, addMemberIds) => {
        const chat = get().chats.find((c) => c.id === chatId)
        const solo = get().characters.find((c) => c.id === chat?.characterId)
        if (!chat || !solo || solo.isGroup) return null
        const memberIds = [solo.id, ...addMemberIds.filter((id) => id !== solo.id)]
        const gid = uid('grp')
        await j(`/groups/${encodeURIComponent(gid)}`, {
          method: 'PUT',
          body: JSON.stringify({ id: gid, name: `${solo.name} & co.`, memberIds, mode: 'natural', mutedIds: [], generationMode: 'narrator', ...NEW_GROUP_DYNAMICS }),
        })
        await j(`/chats/${encodeURIComponent(chatId)}`, { method: 'PATCH', body: JSON.stringify({ groupId: gid, characterId: null }) })
        const members = get().characters.filter((c) => memberIds.includes(c.id))
        bumpMutate()
        set((s) => ({
          characters: [...s.characters, groupToCharacter({ id: gid, name: `${solo.name} & co.`, memberIds, mode: 'natural', mutedIds: [], generationMode: 'narrator', ...NEW_GROUP_DYNAMICS }, members)],
          chats: s.chats.map((c) => (c.id === chatId ? { ...c, characterId: gid, groupSettings: chatGroupSettings({ name: '', memberIds, mode: 'natural', mutedIds: [], generationMode: 'narrator', ...NEW_GROUP_DYNAMICS }, c.turns) } : c)),
          activeCharacterId: s.activeCharacterId === solo.id ? gid : s.activeCharacterId,
        }))
        return gid
      },
      updateGroup: (groupId, patch) => {
        const g = get().characters.find((c) => c.id === groupId)
        if (!g?.isGroup || !g.group) return
        const next: GroupConfig = { ...g.group, ...patch, id: groupId }
        const solo = get().characters.filter((c) => !c.isGroup)
        bumpMutate()
        set((s) => ({
          characters: s.characters.map((c) => (c.id === groupId ? groupToCharacter(next, solo) : c)),
          // chats follow the group's defaults wherever they have no turns of their own
          chats: s.chats.map((c) => (c.characterId !== groupId ? c : { ...c, groupSettings: chatGroupSettings(next, c.turns) })),
        }))
        writeThrough('group', j(`/groups/${encodeURIComponent(groupId)}`, { method: 'PATCH', body: JSON.stringify(patch) }))
      },
      reorderGroupMember: (groupId, memberId, dir) => {
        const g = get().characters.find((c) => c.id === groupId)
        if (!g?.isGroup || !g.group) return
        const members = [...g.group.memberIds]
        const idx = members.indexOf(memberId)
        const to = idx + dir
        if (idx < 0 || to < 0 || to >= members.length) return
        members[idx] = members[to]!
        members[to] = memberId
        // PATCH-merge just the member order (a GET-then-PUT here once raced the look_changed echo)
        get().updateGroup(groupId, { memberIds: members })
      },
      setChatTurns: (chatId, patch) => {
        const chat = get().chats.find((c) => c.id === chatId)
        const g = chat && get().characters.find((c) => c.id === chat.characterId)?.group
        if (!chat || !g) return
        const turns = patch === null ? undefined : mergeChatTurns(g, chat.turns, patch)
        bumpMutate()
        set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? { ...c, turns, groupSettings: chatGroupSettings(g, turns) } : c)) }))
        writeThrough('chat', j(`/chats/${encodeURIComponent(chatId)}`, { method: 'PATCH', body: JSON.stringify({ turns: turns ?? null }) }))
      },
      setSpriteOutfit: (chatId, character, outfit) => {
        const chat = get().chats.find((c) => c.id === chatId)
        if (!chat) return
        const next = { ...(chat.spriteOutfits ?? {}) }
        if (outfit) next[character] = outfit
        else delete next[character]
        const spriteOutfits = Object.keys(next).length ? next : undefined
        bumpMutate()
        set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? { ...c, spriteOutfits } : c)) }))
        writeThrough('sprite', j(`/chats/${encodeURIComponent(chatId)}`, { method: 'PATCH', body: JSON.stringify({ spriteOutfits: spriteOutfits ?? null }) }))
      },
      setSpriteView: (chatId, character, view) => {
        const chat = get().chats.find((c) => c.id === chatId)
        if (!chat) return
        const next = { ...(chat.spriteViews ?? {}) }
        if (view) next[character] = view
        else delete next[character]
        const spriteViews = Object.keys(next).length ? next : undefined
        bumpMutate()
        set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? { ...c, spriteViews } : c)) }))
        writeThrough('sprite', j(`/chats/${encodeURIComponent(chatId)}`, { method: 'PATCH', body: JSON.stringify({ spriteViews: spriteViews ?? null }) }))
      },
      setChatWardrobe: (chatId, key, wardrobe) => {
        const chat = get().chats.find((c) => c.id === chatId)
        if (!chat) return
        const wardrobes = withChatWardrobe(chat.wardrobes, key, wardrobe)
        bumpMutate()
        set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? { ...c, wardrobes } : c)) }))
        writeThrough('wardrobe', j(`/chats/${encodeURIComponent(chatId)}`, { method: 'PATCH', body: JSON.stringify({ wardrobes: wardrobes ?? null }) }))
      },
      saveWardrobeToCard: (chatId, key, shown) => {
        const chat = get().chats.find((c) => c.id === chatId)
        const cardId = chat ? cardIdOfKey(chat.characterId, key) : null
        const card = cardId ? get().characters.find((c) => c.id === cardId) : undefined
        const own = shown ?? chat?.wardrobes?.[key]
        if (!card || card.isGroup || !own) return false
        get().updateCharacter(card.id, { wardrobe: keepShapes(baseOf(own), card.wardrobe) })
        return true
      },
      moveChatMember: (chatId, memberId, dir) => {
        const order = [...(get().chats.find((c) => c.id === chatId)?.groupSettings?.order ?? [])]
        const idx = order.indexOf(memberId)
        const to = idx + dir
        if (idx < 0 || to < 0 || to >= order.length) return
        order[idx] = order[to]!
        order[to] = memberId
        get().setChatTurns(chatId, { order })
      },
      triggerMember: (chatId, memberId) => {
        void runGeneration(set, get, chatId, 'next', { charId: memberId })
      },
      deleteChat: (chatId) => {
        bumpMutate()
        set((s) => ({
          chats: attachBranches(s.chats.filter((c) => c.id !== chatId)),
          activeChatId: s.activeChatId === chatId ? null : s.activeChatId,
          // only leave the page when it IS the deleted chat; deleting the last-opened
          // chat from Home or Chats must not move you
          view: s.activeChatId === chatId && s.view === 'chat' ? 'chats' : s.view,
        }))
        void j(`/chats/${encodeURIComponent(chatId)}`, { method: 'DELETE' }).catch(() => void get().hydrate())
      },
      pushInputHistory: (str) => set((s) => ({ inputHistory: [str, ...s.inputHistory.filter((x) => x !== str)].slice(0, 50) })),

      runAutoExecutes: (event, chatId) => {
        // Automation hooks: enabled quick replies with the
        // matching auto-execute flag fire when the event happens. Slash forms
        // map to the same store actions the composer uses; plain text sends.
        if (autoExecDepth > 2) return // a hook must never recurse into itself
        const cid = chatId ?? get().activeChatId
        if (!cid) return
        const replies = get().qrSets
          .filter((set) => set.enabled)
          .flatMap((set) => set.replies)
          .filter((r) => r.mode === 'send' && r.autoExecute?.[event])
        for (const r of replies) {
          const t = r.message.trim()
          if (get().streaming?.chatId === cid) break
          autoExecDepth++
          try {
            if (t === '/continue') get().continueReply(cid)
            else if (t === '/impersonate') get().impersonate(cid)
            else if (t === '/regenerate' || t === '/regen' || t === '/swipe') get().regenerate(cid)
            else if (t.startsWith('/')) warnUnrunnableShortcut(r.label, t)
            else get().sendMessage(cid, t)
          } finally {
            autoExecDepth--
          }
        }
      },
      importPreset: async (json, name, base) => {
        const fill = base ?? get().presets.find((p) => !p.readOnly) ?? get().presets[0]
        const imported = fill ? presetImportFull(json, name, fill) : null
        if (!imported) throw new Error(tNow('st.notPreset'))
        const { report } = imported
        // importing the same file again must not make a second preset with the same name
        const preset = { ...imported.preset, name: uniquePresetName(imported.preset.name, get().presets.map((p) => p.name)) }
        await j(`/presets/${encodeURIComponent(preset.id)}`, { method: 'PUT', body: JSON.stringify({ ...presetToEngine(preset), id: preset.id }) })
        bumpMutate()
        set((s) => ({ presets: [...s.presets, preset] }))
        const scripts: RegexScript[] = []
        for (const rx of imported.regex) scripts.push({ ...rx, id: uid('rx'), scope: 'preset', scopeTargetId: preset.id, order: scripts.length })
        // a preset can carry hundreds of scripts and every engine call costs seconds: send them in batches
        for (let i = 0; i < scripts.length; i += REGEX_BATCH) {
          const items = scripts.slice(i, i + REGEX_BATCH).map((script) => ({ ...regexToEngine(script), id: script.id }))
          await j('/regex/batch', { method: 'POST', body: JSON.stringify({ items }) })
        }
        if (scripts.length) set((s) => ({ regexScripts: [...s.regexScripts, ...scripts] }))
        // setups of the Choices that came with the file (#526) belong to the new preset
        if (imported.setups.items.length) {
          await get().loadPresetSetups()
          await get().savePresetSetups(preset.id, imported.setups)
        }
        return { preset, scripts: scripts.length, report }
      },
      postPicture: async (chatId, image) => {
        const chat = get().chats.find((c) => c.id === chatId)
        if (!chat) return
        // the picture speaks for whoever spoke last, so a group scene shows it
        // under the member it belongs to
        const lastSpeaker = [...chat.messages].reverse().find((m) => m.role === 'assistant' && m.characterId)?.characterId ?? null
        const owner = get().characters.find((c) => c.id === (lastSpeaker ?? chat.characterId))
        const charId = owner && !owner.isGroup ? owner.id : null
        await postPicture(chatId, image, charId)
        await refreshChat(set, get, chatId)
        if (owner && !owner.isGroup && get().settings.imageGen?.saveToGallery !== false) {
          // the gallery comes with the whole card
          const full = await get().loadCharacter(owner.id)
          if (full && !full.stub) {
            get().updateCharacter(owner.id, {
              gallery: [...full.gallery, { id: uid('gal'), url: image.url, type: 'image', caption: image.prompt.slice(0, 200) }],
            })
          }
        }
      },

      // ─────────────────────────────────────────────────────── entity CRUD ──
      refreshCharacter: (id) => (get().characters.some((c) => c.id === id) ? reloadCharacter(set, get, id) : Promise.resolve(null)),
      loadCharacter: (id) => {
        const have = get().characters.find((c) => c.id === id)
        if (!have) return Promise.resolve(null)
        if (!have.stub) return Promise.resolve(have)
        return reloadCharacter(set, get, id)
      },
      wantAvatars: (ids) => {
        const chars = new Map(get().characters.map((c) => [c.id, c]))
        let added = false
        for (const id of ids) {
          const c = chars.get(id)
          if (c?.avatarLazy && !avatarDone.has(id) && !avatarQueue.has(id)) { avatarQueue.add(id); added = true }
        }
        if (added) void drainAvatars(set, get)
      },
      updateCharacter: (id, patch, onDone) => {
        const held = get().characters.find((x) => x.id === id)
        if (held?.stub && !held.isGroup && Object.keys(patch).some((k) => !STUB_SAFE_KEYS.has(k as keyof Character))) {
          // a summary has none of the card's texts: a change computed from it would blank them.
          // Every screen that edits them loads the card first; this only catches a path that did not.
          console.error(`[roleplay] refused a change to ${id}: the card is not loaded (${Object.keys(patch).join(', ')})`)
          toast.error(tNow('st.cardLoading'))
          void get().loadCharacter(id)
          onDone?.(false)
          return
        }
        bumpMutate()
        const before = get().characters.find((x) => x.id === id)
        set((s) => ({ characters: s.characters.map((c) => (c.id === id ? { ...c, ...patch } : c)) }))
        let c = get().characters.find((x) => x.id === id)
        if (!c) { onDone?.(false); return }
        if (c.isGroup) {
          // the card-shaped fields a group has live in its group file (so card widgets such as the
          // book links work for a group); everything else goes through updateGroup
          const gp: Partial<GroupConfig> = {}
          if (patch.name != null) gp.name = patch.name
          if (patch.favorite != null) gp.favorite = patch.favorite
          if (patch.avatar != null) gp.avatar = patch.avatar
          if (patch.tags != null) gp.tags = patch.tags
          if (patch.embeddedLorebookId !== undefined) gp.embeddedLorebookId = patch.embeddedLorebookId
          if (patch.linkedLorebookIds != null) gp.linkedLorebookIds = patch.linkedLorebookIds
          if (patch.depthPrompt != null) gp.depthPrompt = patch.depthPrompt
          if (Object.keys(gp).length) get().updateGroup(id, gp)
          onDone?.(true)
          return
        }
        // self-filling version history: snapshot the writing fields when they
        // actually changed, throttled to one per 10 min (the manual "Save
        // current as version" button in the editor is always available)
        if (before && SNAP_FIELDS.some((f) => before[f] !== c![f]) && Date.now() - (lastVersionSnap.get(id) ?? 0) > 10 * 60_000) {
          // snapshot the PREVIOUS writing state so Restore brings it back
          const snapshot = {
            description: before.description, personality: before.personality, scenario: before.scenario,
            firstMessage: before.firstMessage, exampleDialogue: before.exampleDialogue,
            systemPromptOverride: before.systemPromptOverride, postHistoryInstructions: before.postHistoryInstructions,
          }
          const newest = c.versions[0]?.snapshot
          const differs = !newest || SNAP_FIELDS.some((f) => (newest as never)[f] !== snapshot[f])
          if (differs) {
            lastVersionSnap.set(id, Date.now())
            const withVersion = { ...c, versions: trimVersions([
              { id: uid('v'), label: `Auto: ${new Date().toLocaleString()}`, savedAt: Date.now(), snapshot },
              ...c.versions,
            ]) }
            set((s) => ({ characters: s.characters.map((x) => (x.id === id ? withVersion : x)) }))
            c = withVersion
          }
        }
        // only the changed fields: a whole card with its emotion images inside
        // passes the engine's 1 MB cap on app requests
        const diff = before ? cardPatch(characterToCard(before), characterToCard(c)) : null
        if (before && !diff) { onDone?.(true); return }
        const body = JSON.stringify(diff ?? characterToCard(c))
        // a failed save must not leave the change on screen: it vanished on the next refresh and
        // looked saved until then (GitHub #17). Put back what this edit changed, unless a later
        // edit changed it again.
        const saved = c
        const rollBack = (msg: string) => {
          toast.error(msg)
          onDone?.(false)
          if (!before) return
          set((s) => ({ characters: s.characters.map((x) => {
            if (x.id !== id) return x
            const back: Partial<Character> = {}
            for (const k of Object.keys(patch) as (keyof Character)[]) if (x[k] === saved[k]) (back as Record<string, unknown>)[k] = before[k]
            return { ...x, ...back }
          }) }))
        }
        // the engine answers an oversized body by closing the connection, which reads as
        // "connection lost": say the real reason before sending
        if (body.length > APP_BODY_CAP) {
          rollBack(`Not saved: this change is ${(body.length / 1048576).toFixed(1)} MB, more than the ${APP_BODY_CAP / 1048576} MB a save can carry.`)
          return
        }
        const req = j(`/characters/${encodeURIComponent(id)}`, { method: diff ? 'PATCH' : 'PUT', body })
        void req.then(() => onDone?.(true), (e) => rollBack(String((e as Error).message ?? e)))
      },
      newCharacter: () => {
        bumpMutate()
        const char = blankCharacter(uid('char'), Date.now())
        get().saveNewCharacter(char)
        return char.id
      },
      saveNewCharacter: (char, onDone) => {
        bumpMutate()
        set((s) => ({ characters: upsertCharacter(s.characters, char) }))
        void j(`/characters/${encodeURIComponent(char.id)}`, { method: 'PUT', body: JSON.stringify(characterToCard(char)) })
          .then(() => onDone?.(true), (e) => { toast.error(String((e as Error).message ?? e)); onDone?.(false) })
      },
      duplicateCharacter: (id) => {
        const c = get().characters.find((x) => x.id === id)
        if (!c || c.isGroup) return
        if (c.stub) {
          void get().loadCharacter(id).then((full) => { if (full && !full.stub) get().duplicateCharacter(id) })
          return
        }
        bumpMutate()
        const nid = uid('char')
        const copy: Character = { ...c, id: nid, name: `${c.name} (copy)`, createdAt: Date.now(), favorite: false }
        set((s) => ({ characters: [...s.characters, copy] }))
        void j(`/characters/${encodeURIComponent(nid)}`, { method: 'PUT', body: JSON.stringify(characterToCard(copy)) })
          .then(() => toast.success(tNow('st.duplicated', undefined, { name: c.name })))
          .catch((e) => { toast.error(String((e as Error).message ?? e)); void get().hydrate() })
      },
      deleteCharacter: (id, opts) => {
        if (get().characters.find((c) => c.id === id)?.isGroup) {
          // a group lives in groups/, and the engine takes its chats with it; the members stay
          bumpMutate()
          set((s) => ({
            characters: s.characters.filter((c) => c.id !== id),
            chats: attachBranches(s.chats.filter((c) => c.characterId !== id)),
            activeCharacterId: s.activeCharacterId === id ? null : s.activeCharacterId,
          }))
          void j(`/groups/${encodeURIComponent(id)}`, { method: 'DELETE' })
            .then(() => void refreshLists(set, get))
            .catch((e) => { toast.error(String((e as Error).message ?? e)); void get().hydrate() })
          return
        }
        // a deleted card leaves the groups it was in (the engine skips a missing member, the editor would not)
        for (const g of get().characters) {
          if (g.isGroup && g.group && g.group.memberIds.includes(id)) {
            const ms = { ...(g.group.memberSettings ?? {}) }
            delete ms[id]
            get().updateGroup(g.id, {
              memberIds: g.group.memberIds.filter((x) => x !== id),
              mutedIds: (g.group.mutedIds ?? []).filter((x) => x !== id),
              memberSettings: ms,
            })
          }
        }
        const own = opts?.withBook ? get().characters.find((c) => c.id === id)?.embeddedLorebookId ?? null : null
        const shared = own != null && get().characters.some((c) => c.id !== id && (c.embeddedLorebookId === own || c.linkedLorebookIds.includes(own)))
        if (own && !shared) {
          // not deleteLorebook(): that rewrites the cards that pointed at the book,
          // and its write for THIS card can land after the card's delete and bring it back
          bumpMutate()
          set((st) => ({ lorebooks: st.lorebooks.filter((b) => b.id !== own) }))
          writeThrough('lorebook', j(`/lorebooks/${encodeURIComponent(own)}`, { method: 'DELETE' }))
          for (const per of get().personas) {
            if (per.lorebookIds.includes(own) || per.ownLorebookId === own) get().updatePersona(per.id, { lorebookIds: per.lorebookIds.filter((x) => x !== own), ...(per.ownLorebookId === own ? { ownLorebookId: null } : {}) })
          }
        }
        bumpMutate()
        set((s) => ({
          characters: s.characters.filter((c) => c.id !== id),
          chats: attachBranches(s.chats.filter((c) => c.characterId !== id)),
          activeCharacterId: s.activeCharacterId === id ? null : s.activeCharacterId,
        }))
        void j(`/characters/${encodeURIComponent(id)}`, { method: 'DELETE' })
          .then(() => void refreshLists(set, get))
          .catch((e) => { toast.error(String((e as Error).message ?? e)); void get().hydrate() })
      },
      convertCharacterToPersona: (id, opts) => {
        const c = get().characters.find((x) => x.id === id)
        if (!c || c.stub) return null // the caller loads the card first
        // the card speaks as {{char}}; as a persona the user takes that role,
        // so the two macros trade places
        const description = c.description.replace(
          /\{\{(char|user)\}\}/gi,
          (_, which: string) => (which.toLowerCase() === 'char' ? '{{user}}' : '{{char}}'),
        )
        const avatar = c.avatar && c.avatar !== DEFAULT_AVATAR ? { avatar: c.avatar } : {}
        const existing = get().personas.find((p) => p.name === c.name)
        if (existing) {
          if (opts?.overwrite !== true) return null
          get().updatePersona(existing.id, { description, ...avatar })
          return existing.id
        }
        return get().addPersona({ name: c.name, description, ...avatar })
      },
      updatePersona: (id, patch) => {
        bumpMutate()
        // A chat that never pinned a persona reads the default, so promoting
        // one rewrote {{user}} in all of them — switching persona in one chat
        // changed every other. Pin them to the persona they speak as now,
        // BEFORE the default moves. (Presets follow the same rule.)
        if (patch.isDefault) {
          const prevDefault = get().personas.find((p) => p.id !== id && p.isDefault)
          if (prevDefault) {
            const riders = get().chats.filter((c) => !c.personaId)
            if (riders.length) {
              set((s2) => ({ chats: s2.chats.map((c) => (c.personaId ? c : { ...c, personaId: prevDefault.id })) }))
              for (const c of riders) {
                writeThrough('chats', j(`/chats/${encodeURIComponent(c.id)}`, { method: 'PATCH', body: JSON.stringify({ personaId: prevDefault.id }) }))
              }
            }
          }
        }
        set((s) => ({
          personas: s.personas.map((p) => {
            if (p.id === id) return { ...p, ...patch }
            // exactly one default: promoting one demotes the rest
            return patch.isDefault ? { ...p, isDefault: false } : p
          }),
        }))
        const p = get().personas.find((x) => x.id === id)
        if (!p) return Promise.resolve()
        const saved = j(`/personas/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ ...p, id }) })
        writeThrough('persona', saved)
        if (patch.isDefault) writeThrough('persona', j('/settings', { method: 'PUT', body: JSON.stringify({ personaId: id }) }))
        return saved.then(() => undefined, () => undefined)
      },
      savePersona: async (id, patch) => {
        const before = get().personas.find((p) => p.id === id)
        if (!before) return false
        set((s) => ({ personas: s.personas.map((p) => (p.id === id ? { ...p, ...patch } : p)) }))
        bumpMutate()
        try {
          await j(`/personas/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ ...before, ...patch, id }) })
          return true
        } catch {
          // the draft still holds the edits; a persona that looks saved would make the next Save skip them
          const back = Object.fromEntries(Object.keys(patch).map((k) => [k, before[k as keyof Persona]]))
          set((s) => ({ personas: s.personas.map((p) => (p.id === id ? { ...p, ...back } : p)) }))
          return false
        }
      },
      usePersona: (id) => {
        const { personas, chats, activeChatId } = get()
        const persona = personas.find((x) => x.id === id)
        if (!persona) return
        // speaking as this persona from now on: new chats start with it and
        // the open chat swaps to it on the spot
        if (!persona.isDefault) get().updatePersona(id, { isDefault: true })
        const chat = activeChatId ? chats.find((c) => c.id === activeChatId) : null
        if (chat && chat.personaId !== id) get().updateChat(chat.id, { personaId: id })
      },
      addPersona: (init) => {
        bumpMutate()
        const id = init?.id ?? uid('pers')
        const persona: Persona = {
          id, name: 'New Persona', avatar: DEFAULT_AVATAR, title: '', description: '',
          pronouns: '', lorebookIds: [], isDefault: get().personas.length === 0, folderId: null,
          binding: 'default', boundCharacterIds: [], autoLock: false, createdAt: Date.now(),
          ...init,
        }
        set((s) => ({ personas: [...s.personas, persona] }))
        writeThrough('persona', j(`/personas/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ ...persona, id }) }))
        return id
      },
      duplicatePersona: (id) => {
        const p = get().personas.find((x) => x.id === id)
        const newId = uid('pers')
        bumpMutate()
        if (p) {
          const copy = { ...p, id: newId, name: `${p.name} (copy)`, isDefault: false, createdAt: Date.now(), ...(p.tags ? { tags: [...p.tags] } : {}) }
          set((s) => ({ personas: [...s.personas, copy] }))
          writeThrough('persona', j(`/personas/${encodeURIComponent(newId)}`, { method: 'PUT', body: JSON.stringify({ ...copy, id: newId }) }))
        }
        return newId
      },
      deletePersona: (id) => {
        bumpMutate()
        set((s) => ({ personas: s.personas.filter((p) => p.id !== id) }))
        writeThrough('persona', j(`/personas/${encodeURIComponent(id)}`, { method: 'DELETE' }))
      },

      updatePreset: (id, patch) => {
        // stock presets are immutable — only switching "currently using" onto
        // one is allowed; everything else requires an editable copy
        const target = get().presets.find((x) => x.id === id)
        if (target?.readOnly && Object.keys(patch).some((k) => k !== 'isDefault')) {
          toast.error(tNow('st.stock'))
          return
        }
        bumpMutate()
        // default is exclusive — remember which others to clear so their files persist too
        const prevDefaults = patch.isDefault ? get().presets.filter((x) => x.id !== id && x.isDefault) : []
        // chats pinned to the OLD default follow the switch: a default that
        // only applies to chats created after it is a trap (every shaping
        // setting silently ignores the copy the user just made). Chats the
        // user explicitly pointed elsewhere keep theirs.
        if (patch.isDefault && prevDefaults.length) {
          const oldIds = new Set<string | null>(prevDefaults.map((x) => x.id))
          const riders = get().chats.filter((c) => oldIds.has(c.presetId))
          if (riders.length) {
            set((s2) => ({ chats: s2.chats.map((c) => (oldIds.has(c.presetId) ? { ...c, presetId: id } : c)) }))
            for (const c of riders) {
              writeThrough('chats', j(`/chats/${encodeURIComponent(c.id)}`, { method: 'PATCH', body: JSON.stringify({ presetId: id as string }) }))
            }
          }
        }
        set((s) => ({
          presets: s.presets.map((p) => {
            if (p.id === id) return { ...p, ...patch }
            return patch.isDefault && p.isDefault ? { ...p, isDefault: false } : p
          }),
        }))
        const p = get().presets.find((x) => x.id === id)
        if (!p) return
        void j(`/presets/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ ...presetToEngine(p), id }) })
          .catch((e) => toast.error(String((e as Error).message ?? e)))
        for (const other of prevDefaults) {
          writeThrough('preset', j(`/presets/${encodeURIComponent(other.id)}`, { method: 'PUT', body: JSON.stringify({ ...presetToEngine({ ...other, isDefault: false }), id: other.id }) }))
        }
      },
      duplicatePreset: (id) => {
        const p = get().presets.find((x) => x.id === id)
        const newId = uid('preset')
        bumpMutate()
        if (p) {
          const copy = { ...p, id: newId, name: `${p.name} (copy)`, readOnly: false, isDefault: false, createdAt: Date.now() }
          set((s) => ({ presets: [...s.presets, copy] }))
          writeThrough('preset', j(`/presets/${encodeURIComponent(newId)}`, { method: 'PUT', body: JSON.stringify({ ...presetToEngine(copy), id: newId }) }))
        }
        return newId
      },
      deletePreset: (id) => {
        if (id === 'default') { toast.error(tNow('st.needDefault')); return }
        bumpMutate()
        set((s) => ({ presets: s.presets.filter((p) => p.id !== id) }))
        writeThrough('preset', j(`/presets/${encodeURIComponent(id)}`, { method: 'DELETE' }))
      },

      updateLorebook: (id, patch) => {
        const held = get().lorebooks.find((x) => x.id === id)
        if (held?.stub) {
          // a summary has no entries: the book saved from it would be written empty. Load the book, then apply the change.
          void get().loadBook(id).then((full) => {
            if (full && !full.stub) get().updateLorebook(id, patch)
            else toast.error(tNow('st.bookNoSave'))
          })
          return
        }
        bumpMutate()
        set((s) => ({ lorebooks: s.lorebooks.map((b) => (b.id === id ? { ...b, ...patch } : b)) }))
        const b = get().lorebooks.find((x) => x.id === id)
        if (!b || b.stub) return
        void j(`/lorebooks/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ ...lorebookToEngine(b), id }) })
          .catch((e) => toast.error(String((e as Error).message ?? e)))
      },
      saveLorebook: async (id, book) => {
        const before = get().lorebooks.find((x) => x.id === id)
        if (!before || before.stub) return false
        bumpMutate()
        const put = (b: Lorebook) => set((s) => ({ lorebooks: s.lorebooks.map((x) => (x.id === id ? b : x)) }))
        put(book)
        try {
          await j(`/lorebooks/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ ...lorebookToEngine(book), id }) })
          return true
        } catch {
          bumpMutate()
          if (get().lorebooks.find((x) => x.id === id) === book) put(before)
          return false
        }
      },
      addLorebook: (name) => {
        bumpMutate()
        const id = uid('book')
        const book: Lorebook = {
          id, name: uniqueName(name?.trim() || 'New Lorebook', get().lorebooks.map((b) => b.name)), folderId: null, globalActive: false, linkedCharacterIds: [], entries: [],
          settings: { scanDepth: 4, contextPercent: 25, budgetCap: 0, minActivations: 0, maxRecursion: 2, insertionStrategy: 'character_first', caseSensitive: false, wholeWords: true, groupScoring: false, recursiveScan: true, includeNames: true, overflowAlert: true },
          vectorized: { embedding: 'all-MiniLM-L6-v2', queryMessages: 2, scoreThreshold: 0.35, topK: 10 }, isEmbedded: false,
          formatTemplate: '',
        }
        set((s) => ({ lorebooks: [...s.lorebooks, book] }))
        writeThrough('lorebook', j(`/lorebooks/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ ...lorebookToEngine(book), id }) }))
        return id
      },
      saveNewLorebook: (book, onDone) => {
        bumpMutate()
        const named: Lorebook = { ...book, name: uniqueName(book.name.trim() || 'New Lorebook', get().lorebooks.filter((b) => b.id !== book.id).map((b) => b.name)) }
        set((s) => ({ lorebooks: s.lorebooks.some((b) => b.id === named.id) ? s.lorebooks.map((b) => (b.id === named.id ? named : b)) : [...s.lorebooks, named] }))
        void j(`/lorebooks/${encodeURIComponent(named.id)}`, { method: 'PUT', body: JSON.stringify({ ...lorebookToEngine(named), id: named.id }) })
          .then(() => onDone?.(true), (e) => { toast.error(String((e as Error).message ?? e)); onDone?.(false) })
      },
      duplicateLorebook: (id) => {
        const b = get().lorebooks.find((x) => x.id === id)
        const newId = uid('book')
        if (b?.stub) {
          // the copy is made from the whole book; the new id is handed back now, the copy appears when the book has loaded
          void get().loadBook(id).then((full) => {
            if (full && !full.stub) duplicateWhole(set, get, full, newId)
            else toast.error(tNow('st.bookNoCopy'))
          })
          return newId
        }
        if (b) duplicateWhole(set, get, b, newId)
        return newId
      },
      deleteLorebook: (id) => {
        bumpMutate()
        set((s) => ({ lorebooks: s.lorebooks.filter((b) => b.id !== id) }))
        writeThrough('lorebook', j(`/lorebooks/${encodeURIComponent(id)}`, { method: 'DELETE' }))
        // no card or persona keeps pointing at the deleted book
        for (const c of get().characters) {
          if (c.embeddedLorebookId === id || c.linkedLorebookIds.includes(id)) {
            get().updateCharacter(c.id, {
              embeddedLorebookId: c.embeddedLorebookId === id ? null : c.embeddedLorebookId,
              linkedLorebookIds: c.linkedLorebookIds.filter((x) => x !== id),
            })
          }
        }
        for (const per of get().personas) {
          if (per.lorebookIds.includes(id) || per.ownLorebookId === id) get().updatePersona(per.id, { lorebookIds: per.lorebookIds.filter((x) => x !== id), ...(per.ownLorebookId === id ? { ownLorebookId: null } : {}) })
        }
      },

      updateRegex: (id, patch) => {
        bumpMutate()
        set((s) => ({ regexScripts: s.regexScripts.map((r) => (r.id === id ? { ...r, ...patch } : r)) }))
        const r = get().regexScripts.find((x) => x.id === id)
        if (!r) return
        void j(`/regex/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ ...regexToEngine(r), id }) })
          .catch((e) => toast.error(String((e as Error).message ?? e)))
      },
      addRegex: (scope) => {
        bumpMutate()
        const id = uid('rx')
        const script: RegexScript = {
          id, name: 'New script', scope, scopeTargetId: null, find: '', replace: '', flags: 'g',
          placements: { userInput: false, aiOutput: true, slash: false, wi: false, reasoning: false },
          markdownOnly: false, promptOnly: false,
          minDepth: null, maxDepth: null, trimStrings: [], runOnEdit: false, macroMode: 'none', enabled: true,
          order: get().regexScripts.length,
        }
        set((s) => ({ regexScripts: [...s.regexScripts, script] }))
        writeThrough('regex', j(`/regex/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ ...regexToEngine(script), id }) }))
        return id
      },
      deleteRegex: (id) => {
        bumpMutate()
        set((s) => ({ regexScripts: s.regexScripts.filter((r) => r.id !== id) }))
        writeThrough('regex', j(`/regex/${encodeURIComponent(id)}`, { method: 'DELETE' }))
      },

      updateQRSet: (id, patch) => { bumpMutate(); set((s) => ({ qrSets: s.qrSets.map((q) => (q.id === id ? { ...q, ...patch } : q)) })) },
      addQRSet: () => {
        bumpMutate()
        const id = uid('qrs')
        set((s) => ({ qrSets: [...s.qrSets, { id, name: 'New set', scope: 'global', enabled: true, replies: [] }] }))
        return id
      },
      deleteQRSet: (id) => { bumpMutate(); set((s) => ({ qrSets: s.qrSets.filter((q) => q.id !== id) })) },

      // Connections are DERIVED from the engine's live model catalog — the
      // engine owns provider credentials; the app only picks models.
      updateConnection: () => {},
      addConnection: () => '',
      deleteConnection: () => {},

      updateExtension: (id, patch) => set((s) => ({ extensions: s.extensions.map((e) => (e.id === id ? { ...e, ...patch } : e)) })),
      // ── data bank: engine-backed (data/databank/*.json, chunked + searched) ──
      uploadDataBankFile: async (name, content, scope = 'global', scopeTargetId = null) => {
        bumpMutate()
        const r = await j<{ file: DataBankFile }>('/databank', {
          method: 'POST',
          body: JSON.stringify({ name, content, scope, ...(scope !== 'global' && scopeTargetId ? { scopeTargetId } : {}) }),
        })
        set((s) => ({ dataBank: [...s.dataBank, r.file] }))
      },
      updateDataBankFile: (id, patch) => {
        bumpMutate()
        set((s) => ({ dataBank: s.dataBank.map((f) => (f.id === id ? { ...f, ...patch } : f)) }))
        writeThrough('bank', j(`/databank/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }))
      },
      refreshDataBank: async () => {
        const r = await j<{ files?: DataBankFile[] }>('/databank')
        set({ dataBank: r.files ?? [] })
      },
      deleteDataBankFile: (id) => {
        bumpMutate()
        set((s) => ({ dataBank: s.dataBank.filter((f) => f.id !== id) }))
        writeThrough('bank', j(`/databank/${encodeURIComponent(id)}`, { method: 'DELETE' }))
      },

      // ── connection profiles: named (provider, model) pairs for quick switching ──
      addConnectionProfile: (p) => {
        bumpMutate()
        const id = uid('prof')
        set((s) => ({ connectionProfiles: [...s.connectionProfiles, { id, ...p }] }))
        return id
      },
      updateConnectionProfile: (id, patch) => { bumpMutate(); set((s) => ({
        connectionProfiles: s.connectionProfiles.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      })) },
      deleteConnectionProfile: (id) => { bumpMutate(); set((s) => ({ connectionProfiles: s.connectionProfiles.filter((p) => p.id !== id) })) },
      updateBackground: (id, patch) => { bumpMutate(); set((s) => ({ backgrounds: s.backgrounds.map((b) => (b.id === id ? { ...b, ...patch } : b)) })) },
      addBackground: (name, url) => {
        bumpMutate()
        const id = uid('bg')
        set((s) => ({ backgrounds: [...s.backgrounds, { id, name, url, type: 'image', folderId: null, fitting: 'cover' }] }))
        return id
      },
      deleteBackground: (id) => { bumpMutate(); set((s) => ({
        backgrounds: s.backgrounds.filter((b) => b.id !== id),
        settings: s.settings.activeBackgroundId === id ? { ...s.settings, activeBackgroundId: null } : s.settings,
        chats: s.chats.map((c) => (c.backgroundId === id ? { ...c, backgroundId: null } : c)),
      })) },
      addFolder: (name, scope) => {
        bumpMutate()
        const id = uid('fold')
        set((s) => ({ folders: [...s.folders, { id, name, color: '#8ec9a8', scope }] }))
        return id
      },
      deleteFolder: (id) => { bumpMutate(); set((s) => ({
        folders: s.folders.filter((f) => f.id !== id),
        chats: s.chats.map((c) => (c.folderId === id ? { ...c, folderId: null } : c)),
        characters: s.characters.map((c) => (c.folderId === id ? { ...c, folderId: null } : c)),
      })) },
      updateTag: (id, patch) => { bumpMutate(); set((s) => ({ tags: s.tags.map((t) => (t.id === id ? { ...t, ...patch } : t)) })) },
      addTag: (name, scope) => { bumpMutate(); set((s) => ({ tags: [...s.tags, { id: uid('tag'), name, color: '#7fb8d9', textColor: '#111318', visible: true, asFolder: false, order: s.tags.length, ...(scope ? { scope } : {}) }] })) },
      deleteTag: (id) => { bumpMutate(); set((s) => ({ tags: s.tags.filter((t) => t.id !== id) })) },
      setTags: (tags) => { bumpMutate(); set({ tags }) },
      resetAll: () => {
        // Settings only, as the confirm dialog says. What the user made stays: shortcuts, tags, folders, backgrounds,
        // connection profiles, own themes, and the pieces of work that live in the settings bag (canvas boards, voices).
        const cur = get()
        const { settings, themes } = localSeed()
        const { canvasBoard, canvasBoards, tts, language } = cur.settings
        set({
          settings: { ...settings, ...NEW_INSTALL, language, tts, ...(canvasBoard ? { canvasBoard } : {}), ...(canvasBoards ? { canvasBoards } : {}) },
          themes: [...themes, ...cur.themes.filter((x) => !x.builtin && !themes.some((s) => s.id === x.id))],
          view: 'home', activeChatId: null, activeCharacterId: null, drawer: null, drawerParents: [],
        })
      },
    })
    },
    {
      name: 'chrysalis-store-v2',
      version: 4,
      storage: createJSONStorage(() => quietStorage),
      migrate: (persisted) => {
        // v1 → v2: the default chat font moved to the bundled Noto Sans; a
        // stored 'system' was the old default value, so it follows along
        const s = persisted as { settings?: Partial<AppSettings> } | undefined
        if (s?.settings?.proseFont === 'system') s.settings.proseFont = 'noto'
        // A persisted settings bag REPLACES the seeded one, so every key added
        // since it was written arrives undefined. Fill the new ones in.
        if (s?.settings) {
          const d = defaultSettings()
          if (typeof s.settings.lineSpacing !== 'number') s.settings.lineSpacing = d.lineSpacing
          if (typeof s.settings.paragraphSpacing !== 'number') s.settings.paragraphSpacing = d.paragraphSpacing
          // v3 → v4: thinking blocks used to expand by default; they now start
          // collapsed and open on tap (the Auto-expand Thinking switch opts
          // back in). The old default left `true` persisted everywhere.
          s.settings.reasoningAutoExpand = false
        }
        return persisted as never
      },
      partialize: (s) => ({
        // local-only slices; server-backed slices rehydrate from the engine
        settings: s.settings,
        qrSets: s.qrSets,
        themes: s.themes,
        backgrounds: s.backgrounds,
        tags: s.tags,
        folders: s.folders,
        view: s.view,
        activeChatId: s.activeChatId,
        activeCharacterId: s.activeCharacterId,
        selectedSettingsSection: s.selectedSettingsSection,
        inputHistory: s.inputHistory,
        railCollapsed: s.railCollapsed,
        pinnedWindows: s.pinnedWindows,
        windowDim: s.windowDim,
      }) as never,
    },
  ),
)

// ── generation driver ────────────────────────────────────────────────────────
/** When the user last pressed Stop on a chat: a failure that arrives after it, for a run that started before it, is the cancel itself. */
const userStoppedAt = new Map<ID, number>()
type SetFn = (partial: Partial<AppState> | ((s: AppState) => Partial<AppState>)) => void
type GetFn = () => AppState

/** Freeze a cancelled generation onto its message: everything that streamed
 *  (text + think blocks + tool rows rebuilt from the live marks) becomes the
 *  message's newest swipe, with the row's swipe animation suppressed — the
 *  screen keeps exactly what was on it, no slide, no swap. Mirrors what the
 *  engine salvages, so the reconcile that follows is invisible. */
function freezeCancelledStream(
  set: SetFn,
  get: GetFn,
  st: NonNullable<AppState['streaming']>,
): { keep: boolean; text: string; parts: ToolPart[]; isStaged: boolean; expectedSwipes: number | null; genMs: number } {
  const text = st.full
  // stopped generations still earned their seconds: the client owns the only
  // truthful clock once the engine's completion is discarded
  const genMs = st.startedAt ? Math.max(0, Date.now() - st.startedAt) : 0
  const parts: ToolPart[] = []
  if (st.marks?.length) {
    const marks = st.marks
    const anchors = [...new Set(marks.map((m) => m.at))].sort((a, b) => a - b)
    let prev = 0
    for (const a of anchors) {
      if (a > prev && text.slice(prev, a).trim()) parts.push({ type: 'text', text: text.slice(prev, a) })
      for (const m of marks) {
        if (m.at !== a) continue
        if (m.kind === 'think') parts.push({ type: 'thinking', text: m.text, ...(m.ms != null ? { ms: m.ms } : {}) })
        else parts.push({ type: 'tool', name: m.name, args: m.args, resultText: m.done ? (m.resultText ?? '') : 'cancelled', isError: !!m.isError && !!m.done })
      }
      prev = a
    }
    if (text.slice(prev).trim()) parts.push({ type: 'text', text: text.slice(prev) })
  }
  // thinking counts as content — a cancel mid-thought keeps its think block
  const keep = text.trim().length > 0 || (st.marks ?? []).some((m) => m.kind === 'think' && m.text.trim()) || (st.marks ?? []).some((m) => m.kind === 'tool')
  // suppress the swipe animation when the freeze APPENDS a swipe to a real
  // message (a staged bubble keeps index 0 — nothing to animate)
  const target = get().chats.find((c) => c.id === st.chatId)?.messages.find((m) => m.id === st.messageId)
  const isStagedOut = !!target && target.id.startsWith('pending-')
  const expectedSwipesOut = target && !isStagedOut ? target.swipes.length : null
  const skipKey = keep && target && !isStagedOut && target.swipes.length > 0
    ? `${target.id}:${target.swipes.length}`
    : null
  bumpMutate() // the frozen message must survive any in-flight hydrate
  set((s) => ({
    swipeFxSkip: skipKey,
    chats: s.chats.map((c) => (c.id !== st.chatId ? c : {
      ...c,
      messages: c.messages
        .map((m): Message | null => {
          if (m.id !== st.messageId) return m
          const isStaged = m.id.startsWith('pending-')
          // nothing streamed at all: a staged bubble vanishes, an in-place
          // regen keeps its old swipes untouched
          if (!keep) return isStaged ? null : m
          const frozenSwipe = { id: uid('sw'), content: text, model: m.swipes[m.activeSwipe]?.model ?? '', genTimeMs: genMs, timestamp: Date.now(), ...(parts.length ? { parts } : {}) }
          const swipes = isStaged || m.swipes.length === 0 ? [frozenSwipe] : [...m.swipes, frozenSwipe]
          return { ...m, swipes, activeSwipe: swipes.length - 1 }
        })
        .filter((m): m is Message => m !== null),
    })),
  }))
  return { keep, text, parts, isStaged: isStagedOut, expectedSwipes: expectedSwipesOut, genMs }
}

/** A chat from the engine, with how it plays when it is a group chat (the
 *  group's defaults and the chat's own turns): the meta alone does not say. */
function uiChat(get: GetFn, meta: EngineChatMeta, msgs: EngineMessage[]): Chat {
  const chat = engineChatToUI(meta, msgs)
  const g = get().characters.find((c) => c.id === chat.characterId)?.group
  if (g) chat.groupSettings = chatGroupSettings(g, chat.turns)
  return chat
}

/** A chat with an older page put in front: the messages being deleted stay out of it. */
const strip = (c: Chat | null): Chat | null => c && { ...c, messages: withoutHeld(c.id, c.messages) }

type DeleteScope = 'one' | 'above' | 'below'

/** Takes messages off the screen at once and off the disk when the notice with Undo closes (lib/held-deletes.ts). */
function deleteWithUndo(set: SetFn, get: GetFn, chatId: ID, ids: ID[], cuts: Array<[ID, DeleteScope]>) {
  const before = get().chats.find((c) => c.id === chatId)?.messages
  if (!before || !ids.length) return
  const gone = new Set(ids)
  const lang = resolveLanguage(get().settings.language)
  const noticeId = `undo-${uid('del')}`
  const held = holdDelete(chatId, ids, async () => {
    try {
      for (const [id, scope] of cuts) {
        await j(`/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(id)}?scope=${scope}`, { method: 'DELETE', ungated: true, keepalive: true })
      }
    } catch (e) {
      // the engine kept them: show what is really there
      if (!(e instanceof ApiError && e.status === 404)) toast.error(String((e as Error).message ?? e))
      setTimeout(() => void refreshChat(set, get, chatId), 0)
      return
    }
    // the next reply waits for this, so it reads the world as it is without these messages
    await rollbackWorld(chatId)
    void refreshLists(set, get)
  }, () => toast.dismiss(noticeId))
  const show = (fn: (msgs: Message[]) => Message[]) => {
    bumpMutate()
    set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? { ...c, messages: fn(c.messages) } : c)) }))
  }
  show((msgs) => msgs.filter((m) => !gone.has(m.id)))
  toast(ids.length === 1 ? t('msg.deletedOne', lang) : t('msg.deletedMany', lang, { n: ids.length }), {
    id: noticeId,
    duration: UNDO_MS,
    // at the bottom right it would cover Send for its ten seconds
    position: 'top-center',
    action: { label: t('msg.undoDelete', lang), onClick: () => { if (held.undo()) show((msgs) => putBack(before, msgs, gone)) } },
    onAutoClose: held.commit,
    onDismiss: held.commit,
  })
}

/** A server answer that may be one page of a chat (lib/chat-page.ts). */
type PageReply = { messages?: EngineMessage[]; firstIndex?: number; total?: number; older?: Chat['olderUse'] }

async function refreshChat(set: SetFn, get: GetFn, chatId: ID) {
  const seqAtStart = mutateSeq
  try {
    // the newest messages only (Molfar.Vertep#537): the older pages the reader loaded stay (mergeTail)
    const r = await j<PageReply & { meta: EngineChatMeta }>(`/chats/${encodeURIComponent(chatId)}?tail=${chatTail(get().settings.messagesToLoad || 50)}`)
    if (mutateSeq !== seqAtStart) return // an optimistic mutation is ahead of this snapshot
    // a transcript read mid-write parses as empty: keep what is loaded (chat-snapshot.ts)
    set((s) => ({
      chats: s.chats.map((c) => {
        if (c.id !== chatId || keepShownTranscript(c, (r.messages ?? []).length)) return c
        const fresh = { ...uiChat(get, r.meta, r.messages ?? []), ...pageFields(r, (r.messages ?? []).length) }
        return c.messages.length ? mergeTail(c, fresh) : fresh
      }),
    }))
  } catch { /* chat may be gone */ }
  void refreshLists(set, get)
}

/** Every message of a chat, when an older page no longer fits what is held. */
async function loadWhole(set: SetFn, get: GetFn, chatId: ID) {
  const seqAtStart = mutateSeq
  try {
    const r = await j<{ meta: EngineChatMeta; messages: EngineMessage[] }>(`/chats/${encodeURIComponent(chatId)}`)
    if (mutateSeq !== seqAtStart) return
    set((s) => ({ chats: s.chats.map((c) => (c.id === chatId ? { ...uiChat(get, r.meta, r.messages ?? []), firstIndex: 0, total: (r.messages ?? []).length } : c)) }))
  } catch { /* chat may be gone */ }
}

async function refreshLists(set: SetFn, get: GetFn) {
  const seqAtStart = mutateSeq
  try {
    const metas = await j<{ chats: EngineChatMeta[] }>('/chats')
    if (mutateSeq !== seqAtStart) return
    set((s) => {
      const byId = new Map(s.chats.map((c) => [c.id, c]))
      // keep loaded transcripts; update order/metas; carry messageCount/preview for unloaded
      const merged = metas.chats.map((m) => {
        const existing = byId.get(m.id)
        if (existing && existing.messages.length > 0) return { ...existing, updatedAt: m.updatedAt ?? existing.updatedAt, title: m.title }
        return uiChat(get, m, [])
      })
      const added = s.chats.filter((c) => !metas.chats.some((m) => m.id === c.id))
      return { chats: attachBranches([...merged, ...added]) }
    })
  } catch { /* offline */ }
}

/** branch metadata: forks record parentChatId/parentMessageId on the engine */
function attachBranches(all: Chat[]): Chat[] {
  // one entry per id, the first wins: newChat/forkChat prepend after several awaits, and a hydrate
  // that ran meanwhile may already hold the same chat (React then sees two children with one key)
  const seen = new Set<ID>()
  const chats = all.filter((c) => !seen.has(c.id) && (seen.add(c.id), true))
  return chats.map((c) => ({
    ...c,
    branches: chats
      .filter((x) => x.parentChatId === c.id)
      .map((x): ChatBranch => ({
        id: x.id, name: x.title, parentMessageId: x.parentMessageId ?? '',
        createdAt: x.createdAt, messageCount: messageTotal(x),
      })),
  }))
}

/**
 * The REAL generation driver.
 *  - stages a pending assistant bubble (id pending-*) so the streaming UI has
 *    a target before the server message exists
 *  - pushes lorebook scope (global + character-linked) onto the chat meta so
 *    the engine's world-info pass sees exactly what the UI's lorebook view
 *    says is active
 *  - keeps the POST open (the kernel runs the model inside the request;
 *    app_stream deltas arrive over WS meanwhile) and replaces local state
 *    with the committed transcript afterwards
 */
async function runGeneration(
  set: SetFn, get: GetFn, chatId: ID, op: 'send' | 'swipe' | 'continue' | 'next',
  body: Record<string, unknown>,
  opts?: { userText?: string; attachments?: Message['attachments']; regenerateInto?: ID },
): Promise<boolean> {
  // a rollback of the World DM still going (a reply deleted or swiped just now): the lorebook it writes is read by this request
  const settling = worldSettling(chatId)
  // Swipe/regenerate stream IN PLACE on the target message — a new bubble
  // appended at the bottom (then vanishing on commit) reads as a glitch.
  const inPlaceId = opts?.regenerateInto
  const ctrl = new AbortController()
  let early = false
  if (settling && inPlaceId) {
    // the rollback can take seconds: the Stop button shows at once, not when the request starts (#382). A Stop in
    // this window aborts ctrl; the run then ends here, before any request is sent
    if (get().streaming?.chatId === chatId || !get().chats.some((c) => c.id === chatId)) return false
    early = true
    activeGens.set(chatId, ctrl)
    set(() => ({ streaming: { chatId, messageId: inPlaceId, full: '', shown: 0, startedAt: Date.now() } }))
    await settling
    if (ctrl.signal.aborted) {
      if (activeGens.get(chatId) === ctrl) activeGens.delete(chatId)
      if (get().streaming?.chatId === chatId && get().streaming?.messageId === inPlaceId) set({ streaming: null })
      return false
    }
  } else if (settling) await settling
  if (!early && get().streaming?.chatId === chatId) return false
  const chat = get().chats.find((c) => c.id === chatId)
  if (!chat) {
    if (early) { activeGens.delete(chatId); set({ streaming: null }) }
    return false
  }

  // world-info scope for this generation (studio semantics)
  const bookIds = scopeBookIds(get().lorebooks, chat, get().characters)
  if (!early) activeGens.set(chatId, ctrl)

  if (inPlaceId) {
    if (!early) set(() => ({ streaming: { chatId, messageId: inPlaceId, full: '', shown: 0, startedAt: Date.now() } }))
    return runStream(set, get, chatId, op, body, ctrl, chat, bookIds)
  }
  const pendingId = `pending-${uid('reply')}`
  // the staged bubble already reads the way the engine will store it: the words, with [[directions]] cut out
  const staged = splitDirections(opts?.userText ?? '')
  const stageUser = opts?.userText?.trim()
    ? { id: `pending-${uid('user')}`, role: 'user' as const, characterId: null,
        swipes: [{ id: uid('sw'), content: staged.text, model: 'user', genTimeMs: 0, timestamp: Date.now() }],
        ...(staged.directions.length ? { directions: staged.directions } : {}),
        activeSwipe: 0, timestamp: Date.now(), edited: false, hidden: false, bookmarked: false,
        // staged under the persona active at send time (matches the engine commit)
        authorName: get().personas.find((p) => p.id === chat.personaId)?.name
          ?? get().personas.find((p) => p.isDefault)?.name,
        personaId: get().personas.find((p) => p.id === chat.personaId)?.id
          ?? get().personas.find((p) => p.isDefault)?.id,
        ...(opts.attachments?.length ? { attachments: opts.attachments } : {}) }
    : null
  const pendingMsg: Message = {
    id: pendingId, role: 'assistant',
    characterId: op === 'next' ? String(body.charId ?? '') : chat.characterId,
    swipes: [{ id: uid('sw'), content: '', model: '', genTimeMs: 0, timestamp: Date.now() }],
    activeSwipe: 0, timestamp: Date.now(), edited: false, hidden: false, bookmarked: false,
  }
  // a group where only the user picks who speaks: the send stores the user's
  // message and nobody answers, so no reply bubble is staged
  const gs = chat.groupSettings
  const waitsForPick = op === 'send' && gs?.activation === 'manual' && gs.generationMode !== 'narrator'
  bumpMutate() // staged bubbles must survive any in-flight hydrate
  set((s) => ({
    streaming: { chatId, messageId: pendingId, full: '', shown: 0, startedAt: Date.now() },
    chats: s.chats.map((c) => (c.id === chatId ? {
      ...c,
      messages: [...c.messages, ...(stageUser ? [stageUser] : []), ...(waitsForPick ? [] : [pendingMsg])],
    } : c)),
  }))
  // the agents set to run beside the reply start with it, on what the user wrote
  if (op === 'send' && staged.text.trim()) void triggerParallelAgents(chatId, staged.text.trim())
  return runStream(set, get, chatId, op, body, ctrl, chat, bookIds)
}

/** The engine's limit on one app request body (1.0.7: 8 MB; 1 MB before). */
/** Regex scripts sent to the engine per call when a preset is imported. */
const REGEX_BATCH = 100
const APP_BODY_CAP = 8 * 1024 * 1024

const LANDED = Symbol('landed')

/** Is the engine generating for this chat right now? null = cannot tell (an engine before 1.0.7
 *  has no such route, or the request failed). */
async function engineGenerating(chatId: ID): Promise<boolean | null> {
  try {
    const r = await j<{ generating?: unknown }>(`/__generating?chatId=${encodeURIComponent(chatId)}`)
    return r.generating === true
  } catch {
    return null
  }
}

function dropAdopted(set: SetFn, get: GetFn, chatId: ID, messageId: ID) {
  set((s) => ({
    ...(s.streaming?.messageId === messageId ? { streaming: null } : {}),
    chats: s.chats.map((c) => (c.id === chatId ? { ...c, messages: c.messages.filter((m) => m.id !== messageId) } : c)),
  }))
}

/** The engine is still writing a reply no request of this page waits for (the page was reloaded
 *  mid-reply, or opened while another tab sent): show "Writing" with the live text, and pick up
 *  the commit once the run ends. Before, the reply looked lost and popped up later (GitHub #13). */
const adopting = new Set<ID>()
async function adoptRunningGeneration(set: SetFn, get: GetFn, chatId: ID) {
  if (adopting.has(chatId) || activeGens.has(chatId) || get().streaming) return
  adopting.add(chatId)
  try {
    if ((await engineGenerating(chatId)) !== true) return
    const chat = get().chats.find((c) => c.id === chatId)
    if (!chat || activeGens.has(chatId) || get().streaming) return
    const pendingId = `pending-${uid('reply')}`
    const pendingMsg: Message = {
      id: pendingId, role: 'assistant', characterId: chat.characterId,
      swipes: [{ id: uid('sw'), content: '', model: '', genTimeMs: 0, timestamp: Date.now() }],
      activeSwipe: 0, timestamp: Date.now(), edited: false, hidden: false, bookmarked: false,
    }
    bumpMutate()
    set((s) => ({
      streaming: { chatId, messageId: pendingId, full: '', shown: 0, startedAt: Date.now(), adopted: true },
      chats: s.chats.map((c) => (c.id === chatId ? { ...c, messages: [...c.messages, pendingMsg] } : c)),
    }))
    // the live text arrives over the socket as for any reply; this loop only waits for the end
    // waits on after a Stop too (Stop only hides the bubble), so the saved reply still shows up
    const until = Date.now() + 15 * 60_000
    let unknown = 0
    while (Date.now() < until) {
      await new Promise((r) => setTimeout(r, 2000))
      const g = await engineGenerating(chatId)
      if (g === false || (g === null && ++unknown >= 5)) break
    }
    // the engine counts a run until its route ends, so the reply is saved by now
    if (get().streaming?.messageId === pendingId) dropAdopted(set, get, chatId, pendingId)
    await refreshChat(set, get, chatId)
  } finally {
    adopting.delete(chatId)
  }
}

/** The transcript before a generation: a committed reply differs from it.
 *  `inPlaceId` is the message a swipe, regenerate or continue writes into. */
function commitBaseline(chat: Chat, inPlaceId: ID | null) {
  const target = inPlaceId ? chat.messages.find((m) => m.id === inPlaceId) : undefined
  return {
    ids: new Set(chat.messages.map((m) => m.id)),
    target: target ? { id: target.id, swipes: target.swipes.length, active: target.activeSwipe, text: target.swipes[target.activeSwipe]?.content ?? '' } : null,
  }
}

function hasLanded(base: ReturnType<typeof commitBaseline>, msgs: EngineMessage[]): boolean {
  const t = base.target
  if (t) {
    const m = msgs.find((x) => x.id === t.id)
    if (!m) return false
    // read the way engineMessageToUI reads it, so an untouched message compares equal
    const raw = m.swipes?.length ? m.swipes : [m.text]
    const active = Math.min(m.swipe ?? 0, raw.length - 1)
    return raw.length !== t.swipes || active !== t.active || (m.text || raw[active]) !== t.text
  }
  return msgs.some((m) => m.role === 'char' && !base.ids.has(m.id))
}

/** After the page was hidden or offline mid-generation, look at the stored
 *  transcript on return and every few seconds after: a phone often leaves the
 *  open request hanging while the engine has long saved the reply. */
function watchForCommit(chatId: ID, base: ReturnType<typeof commitBaseline>, onLanded: () => void, onGone: () => void): () => void {
  let lost = document.visibilityState === 'hidden'
  let stopped = false
  let timer: ReturnType<typeof setInterval> | null = null
  // checks in a row that found no reply saved and no generation running on the engine
  let idle = 0
  const check = async () => {
    if (stopped || document.visibilityState !== 'visible') return
    try {
      const r = await j<{ messages: EngineMessage[] }>(`/chats/${encodeURIComponent(chatId)}?tail=20`)
      if (stopped) return
      if (hasLanded(base, r.messages ?? [])) return onLanded()
      // the run ended without a reply (failed, or the server restarted): "Writing" used to
      // count forever (GitHub #13). Twice, since the commit lands just after the run ends.
      const running = await engineGenerating(chatId)
      if (stopped) return
      if (running === false) { if (++idle >= 2) onGone() } else idle = 0
    } catch { /* offline still: the next tick tries again */ }
  }
  const onChange = () => {
    if (document.visibilityState === 'hidden' || !navigator.onLine) { lost = true; return }
    if (!lost) return
    void check()
    timer ??= setInterval(() => void check(), 5000)
  }
  document.addEventListener('visibilitychange', onChange)
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    stopped = true
    if (timer) clearInterval(timer)
    document.removeEventListener('visibilitychange', onChange)
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

/** Fetch + commit half of a generation; the staging half decided where the
 *  stream renders (in-place for swipe/regenerate, staged bubble for sends). */
async function runStream(
  set: SetFn, get: GetFn, chatId: ID, op: 'send' | 'swipe' | 'continue' | 'next',
  body: Record<string, unknown>, ctrl: AbortController, chat: Chat, bookIds: ID[],
): Promise<boolean> {
  let committed = false
  let committedRes: Record<string, unknown> | null = null
  const runStartedAt = Date.now()
  try {
    // keep the engine's chat meta in sync with the UI's lorebook bindings, an
    // empty scope too (a book unlinked from the card must stop firing); the
    // engine skips the write when nothing changed
    await j(`/chats/${encodeURIComponent(chatId)}`, { method: 'PATCH', body: JSON.stringify({ lorebookIds: bookIds }), signal: ctrl.signal })
    const model = get().modelFor(chatId)
    // the POST can hang after the phone suspends the page (the engine still
    // commits the reply): a watcher that sees the commit ends the wait
    const inner = new AbortController()
    ctrl.signal.addEventListener('abort', () => inner.abort(), { once: true })
    const limits = modelLimits(model, get().models, get().modelParams)
    const post = j<Record<string, unknown>>(`/chats/${encodeURIComponent(chatId)}/${op}${ceilingQuery(chatId, limits.contextWindow)}`, {
      method: 'POST',
      // the model's context window and max output budget the prompt (engine plugin limitsOf)
      body: JSON.stringify({ ...body, ...(model ? { model } : {}), ...limits }),
      signal: inner.signal,
    })
    let stopWatch = () => {}
    const landedLate = new Promise<typeof LANDED>((resolve, reject) => {
      stopWatch = watchForCommit(
        chatId,
        commitBaseline(chat, get().streaming?.chatId === chatId ? get().streaming!.messageId : null),
        () => resolve(LANDED),
        () => reject(new Error('The reply was lost on the way: the server finished without saving one. Try again.')),
      )
    })
    let res: Record<string, unknown> | typeof LANDED
    try {
      res = await Promise.race([post, landedLate])
    } catch (e) {
      // the watcher gave up on a run that ended without a reply: drop the hung request
      post.catch(() => {})
      inner.abort()
      throw e
    } finally {
      stopWatch()
      landedLate.catch(() => {})
    }
    if (res === LANDED) {
      post.catch(() => {}) // the abandoned request rejects on abort
      inner.abort()
      res = {}
    }
    // Fast local models can beat the fetch: if the runtime answered with the
    // pending marker (shouldn't normally escape), poll once for the commit.
    if (res && res.__llmPending === true) {
      await new Promise((r) => setTimeout(r, 600))
    }
    committedRes = res
    await refreshChat(set, get, chatId)
    committed = true
    noticeContextTooSmall((res as Record<string, unknown>)?.tooSmall, get().model, resolveLanguage(get().settings.language))
  } catch (e) {
    if ((e as Error).name === 'AbortError') {
      return false // stopped by the user
    }
    // the engine answers a cancelled run with a failure; the user pressed Stop, so that is not an error to report
    if ((userStoppedAt.get(chatId) ?? 0) >= runStartedAt) {
      await refreshChat(set, get, chatId)
      return false
    }
    toastGenerationError(e, resolveLanguage(get().settings.language), () => get().setView('extensions'))
    // a model that refused (or never answered) a prompt that did not fit its window: explain why, next to the error
    noticeContextTooSmall((e as { data?: Record<string, unknown> }).data?.tooSmall, get().model, resolveLanguage(get().settings.language))
    await refreshChat(set, get, chatId)
  } finally {
    activeGens.delete(chatId)
    const st = get().streaming
    if (st?.chatId === chatId) {
      // a staged reply commits under a server id: carry the row's reasoning
      // open/closed state across so a box the user closed mid-stream stays
      // closed, and drop the now-dead staging key
      const prefs = get().thinkOpen[st.messageId]
      if (prefs && st.messageId.startsWith('pending-')) {
        const landed = get().chats.find((c) => c.id === chatId)?.messages.at(-1)
        set((s) => {
          const next = { ...s.thinkOpen }
          delete next[st.messageId]
          if (landed && landed.role === 'assistant') next[landed.id] = prefs
          return { thinkOpen: next }
        })
      }
      set({ streaming: null })
    }
    // automation hooks fire only after the streaming lock is released
    if (committed) get().runAutoExecutes('onAi', chatId)
    if (committed) void noticeInsertTrim(chatId, resolveLanguage(get().settings.language))
    if (committed) void checkSoulProposals(chatId)
    // the Library writes its chapter (and its proposals) a little after the reply
    if (committed) setTimeout(() => pollNeedsYou(), 20_000)
    // pictures the reply asked for through the drawing tool
    if (committed && op !== 'continue') {
      const replied = get().chats.find((c) => c.id === chatId)?.messages.filter((m) => m.role === 'assistant' && !m.picture).at(-1)
      const asks = (replied?.swipes[replied.activeSwipe]?.tools ?? [])
        .filter((t) => t.name === 'generate_image' && !t.isError && typeof t.args.prompt === 'string')
        .map((t) => String(t.args.prompt))
      if (asks.length) void drawRequested(get, chatId, asks)
    }
    // the rest of a group turn: each queued member answers in order; Stop
    // (or a failed reply) ends the turn
    const queue = Array.isArray(committedRes?.queue) ? (committedRes.queue as unknown[]).filter((x): x is string => typeof x === 'string') : []
    // the dashboard reads the newest reply once the turn is over (not between group members)
    // then the World DM, if this chat's is due, then the chat's agents (one model call at a time: free models limit the rate)
    if (committed && queue.length === 0) {
      const busy = () => get().streaming?.chatId === chatId
      // Direction first (#496): a small call whose report the next turn reads; a chat that is not a group makes none
      const chatChar = get().characters.find((c) => c.id === get().chats.find((x) => x.id === chatId)?.characterId)
      void triggerDirection(chatId, !!chatChar?.isGroup, busy).then(() => triggerDashUpdate(chatId, op, busy)).then(() => applySceneBackground(chatId, get())).then(() => triggerWorldUpdate(chatId, busy, LANG_ENGLISH[resolveLanguage(get().settings.language)])).then(() => triggerMeanwhile(chatId, busy)).then(() => triggerAgentsRun(chatId, busy))
    }
    if (committed && queue.length) {
      // `chain`: follow-up replies this turn already has (members answering each other), `more`: others of the turn still wait
      const chain = Number(committedRes?.chain) || 0
      void (async () => {
        for (const [i, charId] of queue.entries()) {
          if (get().streaming?.chatId === chatId || !get().chats.some((c) => c.id === chatId)) return
          const ok = await runGeneration(set, get, chatId, 'next', { charId, ...(chain ? { chain } : {}), ...(i < queue.length - 1 ? { more: true } : {}) })
          if (!ok) return
        }
      })()
    }
    // auto-translate: incoming (AI replies) / both translate the
    // newest message inline once it has committed
    if (committed) {
      const mode = get().settings.translation.autoMode
      if (mode === 'responses' || mode === 'both') {
        const chat = get().chats.find((c) => c.id === chatId)
        const last = chat?.messages[chat.messages.length - 1]
        if (last && last.role === 'assistant' && !last.translation) {
          void (async () => {
            try {
              const r = await j<{ text: string }>('/translate', {
                method: 'POST',
                body: JSON.stringify({ text: last.swipes[last.activeSwipe]?.content ?? '', target: translationTarget(get().settings), provider: get().settings.translation.provider, deeplKey: get().settings.translation.deeplKey }),
              })
              get().setMessageTranslation(chatId, last.id, r.text)
            } catch { /* silent — auto features never nag */ }
          })()
        }
      }
    }
  }
  return committed
}

/** Draw what a reply asked for with its drawing tool and post each picture. */
async function drawRequested(get: GetFn, chatId: ID, prompts: string[]) {
  const ig = get().settings.imageGen
  if (!ig?.enabled) {
    toast.error(tNow('st.drawOff'), { description: tNow('st.drawOffHint') })
    return
  }
  for (const prompt of prompts) {
    const t = toast.loading(tNow('st.drawing'))
    try {
      const img = await generateImage({
        prompt: buildImagePrompt(ig, prompt),
        negativePrompt: ig.negativePrompt,
        model: ig.model || undefined,
      })
      await get().postPicture(chatId, img)
      toast.dismiss(t)
    } catch (e) {
      toast.error(tNow('st.drawFailed'), { id: t, description: String((e as Error).message ?? e) })
    }
  }
}

// helper selectors
export const useChat = (chatId: ID | null) => useApp((s) => s.chats.find((c) => c.id === chatId) ?? null)
/** Optimistic write-through. The UI has already moved by the time the request
 *  goes out, so a rejected write leaves the screen and the disk disagreeing,
 *  and the user only finds out on the next reload, as lost work. Say it
 *  instead. `what` names the thing that did not save. */
/** A shortcut set to run itself on an event can name a command auto-execute
 *  can't run (UI-only ones like /help, or a typo). Silently skipping it looks
 *  identical to a shortcut that ran and did nothing, so say it — once per
 *  command per session, since these fire on every chat change. */
const warnedShortcuts = new Set<string>()
function warnUnrunnableShortcut(label: string, command: string): void {
  const key = command.split(/\s/)[0] ?? command
  if (warnedShortcuts.has(key)) return
  warnedShortcuts.add(key)
  toast.error(tNow('st.shortcutNo', undefined, { name: label, cmd: key }), {
    description: tNow('st.shortcutHint'),
  })
}

/** `base`, or "base 2", "base 3"… the first one no name in `taken` has (case-blind). */
export function uniqueName(base: string, taken: readonly string[]): string {
  const have = new Set(taken.map((n) => n.trim().toLowerCase()))
  if (!have.has(base.toLowerCase())) return base
  for (let i = 2; ; i++) if (!have.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`
}

type Saved = 'lorebook' | 'persona' | 'preset' | 'regex' | 'settings' | 'chats' | 'bank' | 'group' | 'sprite' | 'wardrobe' | 'collections' | 'chat'
function writeThrough(what: Saved, req: Promise<unknown>): void {
  void req.catch((e: unknown) => {
    toast.error(tNow('st.saveFailed', undefined, { what: tNow(`st.what.${what}`) }), { description: e instanceof Error ? e.message : String(e) })
  })
}

export const useCharacter = (charId: ID | null) => useApp((s) => s.characters.find((c) => c.id === charId) ?? null)

// ── whole cards on demand ────────────────────────────────────────────────────
// The start-up list holds summaries (`stub`): a whole card per character ran the plugin out of
// memory at ~700 characters (#46). The whole card comes when something needs it: the open chat's
// character and a group's members, the character open in the editor or profile (the subscription below).

/** Fields a summary carries as they are on disk: a change to them alone is safe on a summary
 *  (the save sends only what changed). Anything else needs the whole card first. */
const STUB_SAFE_KEYS = new Set<keyof Character>([
  'name', 'avatar', 'tags', 'favorite', 'folderId', 'createdAt', 'lastChatAt', 'embeddedLorebookId', 'linkedLorebookIds',
  'colors', 'stats', 'defaultExpression', 'characterRegexIds', 'voiceProvider', 'voiceId', 'creator', 'version',
])

const cardLoads = new Map<ID, Promise<Character | null>>()
/** Fetch one whole card and put it in place of what the list holds. One request per id at a time. */
function reloadCharacter(set: SetFn, get: GetFn, id: ID): Promise<Character | null> {
  const running = cardLoads.get(id)
  if (running) return running
  const p = (async () => {
    try {
      const card = await fetchCharacterCard(id)
      const prev = get().characters.find((c) => c.id === id)
      if (!prev) return null // deleted meanwhile
      const full = cardToCharacter(card, id, prev.lastChatAt)
      full.lastChatAt = Math.max(full.lastChatAt, prev.lastChatAt)
      set((s) => {
        const characters = s.characters.map((c) => (c.id === id ? full : c))
        // a group shows its first member's portrait
        return { characters: characters.map((c) => (c.isGroup && c.group?.memberIds.includes(id) ? groupToCharacter(c.group, characters) : c)) }
      })
      // the hydrate-time repair, now that the card is here
      const patch = adoptMarkedSections(full) ?? compileIfWrittenElsewhere(full)
      if (patch) get().updateCharacter(id, patch)
      return get().characters.find((c) => c.id === id) ?? null
    } catch (e) {
      console.error(`[roleplay] could not load the card ${id}`, e)
      return get().characters.find((c) => c.id === id) ?? null
    } finally {
      cardLoads.delete(id)
    }
  })()
  cardLoads.set(id, p)
  return p
}

/** After start: the characters the index had no time for, then the portraits the summaries left
 *  out. Both run in the background; the list fills in as they land. */
async function finishRoster(set: SetFn, get: GetFn, pending: number) {
  wantStartAvatars(get)
  for (let round = 0; pending > 0 && round < 30; round++) {
    try {
      const r = await fetchCharacterSummaries()
      pending = r.pending
      set({ rosterPending: pending })
      mergeSummaries(set, get, r.characters)
    } catch (e) {
      console.error('[roleplay] could not list the remaining characters', e)
      set({ rosterPending: 0 })
      break
    }
  }
  // characters that joined the list since may have chats too
  if (pending === 0) wantStartAvatars(get)
}

/** Portraits the start screens show (characters with recent chats, favorites); the rest come
 *  when a list shows them (wantAvatars). All 2,000 of a big library took ~50 s, every start. */
function wantStartAvatars(get: GetFn) {
  const st = get()
  const first: ID[] = []
  const add = (id: ID | undefined) => { if (id && !first.includes(id)) first.push(id) }
  for (const ch of [...st.chats].sort((a, b) => b.updatedAt - a.updatedAt)) {
    const owner = st.characters.find((c) => c.id === ch.characterId)
    if (owner?.isGroup) for (const m of owner.members ?? []) add(m)
    else add(ch.characterId)
    if (first.length >= START_AVATARS) break
  }
  for (const c of st.characters) if (c.favorite && first.length < START_AVATARS * 2) add(c.id)
  st.wantAvatars(first)
}

const START_AVATARS = 150
const avatarQueue = new Set<ID>()
/** Portraits fetched this page load: a later hydrate brings summaries without them again. */
const avatarCache = new Map<ID, string>()
const withCachedAvatar = (c: Character): Character => {
  const avatar = c.avatarLazy ? avatarCache.get(c.id) : undefined
  return avatar ? { ...c, avatar, avatarLazy: undefined } : c
}
/** Ids asked for already (with or without a portrait): never asked again this page load. */
const avatarDone = new Set<ID>()
let avatarsRunning = false
async function drainAvatars(set: SetFn, get: GetFn) {
  if (avatarsRunning) return
  avatarsRunning = true
  try {
    while (avatarQueue.size) {
      const batch = [...avatarQueue].slice(0, 80)
      let r: { avatars: Record<string, string>; rest: string[] }
      try {
        r = await fetchCharacterAvatars(batch)
      } catch (e) {
        console.error('[roleplay] could not load portraits', e)
        break
      }
      const got = r.avatars
      const left = new Set(r.rest)
      for (const id of batch) {
        if (left.has(id)) continue
        avatarQueue.delete(id)
        avatarDone.add(id)
      }
      for (const [id, a] of Object.entries(got)) avatarCache.set(id, a)
      if (Object.keys(got).length) {
        set((s) => {
          const characters = s.characters.map((c) => {
            const avatar = c.avatarLazy ? got[c.id] : undefined
            return avatar ? { ...c, avatar, avatarLazy: undefined } : c
          })
          return { characters: characters.map((c) => (c.isGroup && c.group?.memberIds.some((m) => got[m]) ? groupToCharacter(c.group, characters) : c)) }
        })
      } else if (left.size >= batch.length) {
        break // an answer that brought nothing and kept everything would loop
      }
    }
  } finally {
    avatarsRunning = false
  }
}

/** Summaries that came after start join the list; a card already there is left as it is. */
function mergeSummaries(set: SetFn, get: GetFn, cards: EngineCard[]) {
  const have = new Set(get().characters.map((c) => c.id))
  const fresh = cards.map((c) => withCachedAvatar(cardToCharacter(c, c.id ?? ''))).filter((c) => c.id && !have.has(c.id))
  if (!fresh.length) return
  set((s) => {
    const lastAt = new Map<ID, number>()
    for (const ch of s.chats) if (ch.updatedAt > (lastAt.get(ch.characterId) ?? 0)) lastAt.set(ch.characterId, ch.updatedAt)
    const added = fresh.map((c) => ({ ...c, lastChatAt: Math.max(c.lastChatAt, lastAt.get(c.id) ?? 0) }))
    const characters = [...s.characters.filter((c) => !c.isGroup), ...added, ...s.characters.filter((c) => c.isGroup)]
    return { characters: characters.map((c) => (c.isGroup && c.group ? groupToCharacter(c.group, characters) : c)) }
  })
}

// ── whole lorebooks on demand ────────────────────────────────────────────────
// Same idea as the cards above: the start-up list holds summaries (`stub`, no entries) because a
// library that came over from SillyTavern has a book per character and every book whole ran the
// plugin out of memory. The whole book comes when a screen needs its entries (`loadBook`). A
// summary is NEVER written: `lorebookToEngine` refuses it, and so does the engine (409).

const bookLoads = new Map<ID, Promise<Lorebook | null>>()
/** Fetch one whole book and put it in place of what the list holds. One request per id at a time.
 *  `fresh`: the book is held whole already and only checked against the disk, so a change made while
 *  the answer was on its way wins (the answer is dropped). `rev`: the summary's, kept on the book. */
function reloadBook(set: SetFn, get: GetFn, id: ID, rev: string | undefined, fresh: boolean): Promise<Lorebook | null> {
  const running = bookLoads.get(id)
  if (running) return running
  const seq = mutateSeq
  const p = (async () => {
    try {
      const raw = await fetchBook(id)
      const prev = get().lorebooks.find((b) => b.id === id)
      if (!prev) return null // deleted meanwhile
      if (fresh && mutateSeq !== seq) return prev // edited meanwhile: the next hydrate checks again
      const stamp = rev ?? prev.rev
      const full: Lorebook = { ...engineLorebookToUI(raw, id), ...(stamp ? { rev: stamp } : {}) }
      set((s) => ({ lorebooks: s.lorebooks.map((b) => (b.id === id ? full : b)) }))
      return full
    } catch (e) {
      console.error(`[roleplay] could not load the lorebook ${id}`, e)
      return null
    } finally {
      bookLoads.delete(id)
    }
  })()
  bookLoads.set(id, p)
  return p
}

/** The list the engine sent (summaries) against what the store holds. A book held whole stays whole:
 *  the summary replaces it only when it is a whole book too. `stale`: held whole, but the file changed
 *  on disk (Molfar, a sync, an undo, or our own save) or the engine gave no rev to compare: fetch it again.
 *  `replaceMissing` false (the index is still being built): books the list does not hold yet stay. */
export function reconcileBooks(current: Lorebook[], incoming: Lorebook[], replaceMissing: boolean): { books: Lorebook[]; stale: Lorebook[] } {
  const held = new Map(current.filter((b) => !b.stub).map((b) => [b.id, b]))
  const stale: Lorebook[] = []
  const books = incoming.map((b) => {
    const whole = b.stub ? held.get(b.id) : undefined
    if (!whole) return b
    if (!b.rev || b.rev !== whole.rev) stale.push(b)
    return whole
  })
  if (!replaceMissing) {
    const seen = new Set(incoming.map((b) => b.id))
    for (const b of current) if (!seen.has(b.id)) books.push(b)
  }
  return { books, stale }
}

/** After start: the books the index had no time for. Runs in the background; the list fills in as it goes. */
async function finishBooks(set: SetFn, get: GetFn, pending: number) {
  for (let round = 0; pending > 0 && round < 30; round++) {
    try {
      const r = await fetchBookSummaries()
      pending = r.pending
      const have = new Set(get().lorebooks.map((b) => b.id))
      const fresh = libraryBooks(r.items).map((b) => engineLorebookToUI(b as never, String(b.id ?? ''))).filter((b) => b.id && !have.has(b.id))
      if (fresh.length) set((s) => ({ lorebooks: [...s.lorebooks, ...fresh.filter((b) => !s.lorebooks.some((x) => x.id === b.id))] }))
    } catch (e) {
      console.error('[roleplay] could not list the remaining lorebooks', e)
      break
    }
  }
}

/** The copy of a whole book under a new id, written to the engine. */
function duplicateWhole(set: SetFn, get: GetFn, b: Lorebook, newId: ID) {
  bumpMutate()
  const copy: Lorebook = { ...b, id: newId, name: `${b.name} (copy)`, globalActive: false, isEmbedded: false,
    entries: b.entries.map((e) => ({ ...e, id: uid('entry') })) }
  delete copy.rev // the copy is a new file: the next list brings its own
  set((s) => ({ lorebooks: [...s.lorebooks, copy] }))
  writeThrough('lorebook', j(`/lorebooks/${encodeURIComponent(newId)}`, { method: 'PUT', body: JSON.stringify({ ...lorebookToEngine(copy), id: newId }) }))
}

/** Runs `fn` over `items` a few at a time: a library-wide export must not open a thousand requests at once. */
async function inPool<T>(items: T[], size: number, fn: (item: T) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn))
}

/** The whole books for these cards' own lorebooks, loaded: what an export needs before it builds the card
 *  (`characterToExportCard` refuses a summary rather than leave the book out). Returns the store's books.
 *  Throws when a book cannot be loaded: an export must not be silently thinner. */
export async function loadOwnBooks(cards: Pick<Character, 'embeddedLorebookId'>[]): Promise<Lorebook[]> {
  const ids = [...new Set(cards.map((c) => c.embeddedLorebookId).filter((x): x is ID => !!x))]
  await inPool(ids, 6, (id) => useApp.getState().loadBook(id))
  const books = useApp.getState().lorebooks
  for (const id of ids) {
    const b = books.find((x) => x.id === id)
    if (b?.stub) throw new Error(tNow('lib.loadFailed', undefined, { name: b.name }))
  }
  return books
}

/** The whole cards of these characters (a group is left out) and the books their exports carry, ready for
 *  `characterToExportCard`. A card or book that cannot be loaded throws: an export must not be silently thinner. */
export async function loadForExport(ids: ID[]): Promise<{ cards: Character[]; books: Lorebook[] }> {
  const cards: Character[] = []
  await inPool(ids, 6, async (id) => {
    const c = await useApp.getState().loadCharacter(id)
    if (!c || c.isGroup) return
    if (c.stub) throw new Error(tNow('lib.loadFailed', undefined, { name: c.name }))
    cards.push(c)
  })
  const books = await loadOwnBooks(cards)
  // in the order asked for
  return { cards: ids.map((id) => cards.find((c) => c.id === id)).filter((c): c is Character => !!c), books }
}

/** The whole cards the screen needs now: the open chat's character (a group: its members) and
 *  the character open in the editor or profile. */
function wantedCards(s: AppState): ID[] {
  const out = new Set<ID>()
  const add = (id: ID | null | undefined) => {
    if (!id) return
    const c = s.characters.find((x) => x.id === id)
    if (!c) return
    if (c.isGroup) for (const m of c.members ?? []) out.add(m)
    else out.add(c.id)
  }
  add(s.activeCharacterId)
  add(s.chats.find((c) => c.id === s.activeChatId)?.characterId)
  return [...out].filter((id) => s.characters.find((c) => c.id === id)?.stub)
}
useApp.subscribe((s, prev) => {
  if (s.activeCharacterId === prev.activeCharacterId && s.activeChatId === prev.activeChatId && s.characters === prev.characters) return
  for (const id of wantedCards(s)) void s.loadCharacter(id)
})

// ── library write-through ────────────────────────────────────────────────────
// The local collections (quick replies, themes, tags, folders, backgrounds,
// data bank, achievements) persist to data/library.json so agents can read
// and edit EVERYTHING in one file next to settings.json. One subscription
// catches every mutation path; hydrate overwrites are no-ops (same data in,
// same data out).
const LIB_KEYS = ['qrSets', 'themes', 'backgrounds', 'tags', 'folders', 'connectionProfiles'] as const
const libraryJson = (): string =>
  JSON.stringify(Object.fromEntries(LIB_KEYS.map((k) => [k, useApp.getState()[k]])))
/** Last library content known to be on disk. Hydrate REPLACES collection
 *  references every run, so a reference-based listener would see a phantom
 *  "change" per hydrate → PUT → look_changed → hydrate → … an infinite
 *  refresh loop. Content comparison breaks the cycle: identical data never
 *  writes. */
let libraryOnDisk: string | null = null
let libraryTimer: ReturnType<typeof setTimeout> | undefined
/** The themes written at once, with the rest of the library as it is: the store changes only after the disk has them. */
async function putThemes(themes: ThemePreset[]): Promise<boolean> {
  clearTimeout(libraryTimer)
  const body = JSON.stringify(Object.fromEntries(LIB_KEYS.map((k) => [k, k === 'themes' ? themes : useApp.getState()[k]])))
  try {
    await j('/library', { method: 'PUT', body })
  } catch (e) {
    toast.error(String((e as Error).message ?? e))
    return false
  }
  libraryOnDisk = body
  useApp.setState({ themes })
  return true
}
useApp.subscribe((s, prev) => {
  if (!LIB_KEYS.some((k) => s[k] !== prev[k])) return
  clearTimeout(libraryTimer)
  libraryTimer = setTimeout(() => {
    const next = libraryJson()
    if (next === libraryOnDisk) return // hydrate echo — nothing to write
    libraryOnDisk = next
    writeThrough('collections', j('/library', { method: 'PUT', body: next }))
  }, 500)
})

/**
 * Once per workspace (0.9.2): the old connection profiles (library.json) become the engine's quick
 * switch, appended after what is already starred, under their names. Needs an engine with favourites
 * and an official install (the route is for trusted apps); otherwise it tries again next start.
 */
async function moveProfilesToFavorites(get: () => AppState, set: (p: Partial<AppState>) => void): Promise<void> {
  const st = get()
  if (st.settings.profilesMovedToFavorites || !st.connectionProfiles.length) return
  const have = new Set(st.favorites.map((f) => f.ref))
  const add: ModelFavorite[] = []
  for (const p of st.connectionProfiles) {
    const m = st.models.find((x) => x.ref === p.modelId || x.id === p.modelId)
    const ref = m?.ref ?? (p.modelId.includes('/') ? p.modelId : null)
    if (!ref || have.has(ref)) continue
    have.add(ref)
    add.push({ ref, ...(p.name ? { name: p.name } : {}) })
  }
  try {
    if (add.length) {
      const r = await fetch('/v1/models/favorites', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ items: [...st.favorites, ...add] }),
      })
      if (!r.ok) return
      const body = (await r.json()) as { favorites?: ModelFavorite[] }
      set({ favorites: body.favorites ?? [...st.favorites, ...add] })
    }
    get().updateSettings({ profilesMovedToFavorites: true })
  } catch {
    // an older engine: the profiles stay where they are
  }
}
