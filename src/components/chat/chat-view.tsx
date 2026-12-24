
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Archive, PaintBrush, Stack, Question, ArrowLeft, MagnifyingGlass, Note, Lightning, GitBranch, GearSix, X, CaretUp, CaretDown, CaretRight, BookmarkSimple, Brain, UserPlus, DotsThree, DotsThreeVertical, DownloadSimple, Info, PencilSimple, ImageSquare, MapTrifold, UserSquare, Trash, ArrowRight, ChatCenteredText, FolderOpen, GlobeHemisphereWest, List, Palette, LinkSimple, Gauge, type Icon as PhosphorIcon } from '@phosphor-icons/react'
import { ColorMenu, type ColorAction, type ColorSection } from '@/components/ui/color-menu'
import { LayoutBar, useLayoutMode } from '@/components/ui/layout-grid'
import { AddDivider } from '@/components/ui/sortable-row'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { estimateTokens, formatCost, knownCost } from '@/lib/tokens'
import { modelLimits, UNKNOWN_WINDOW } from '@/lib/model-params'
import { storeBackground } from '@/lib/webp'
import { formatBytes, uniqueName } from '@/lib/world-backgrounds'
import { AutoBackground } from '@/components/world/world-auto-bg'
import { FiredPanel } from '@/components/chat/fired-panel'
import type { FiredTab } from '@/components/chat/fired-tabs'
import { useApp, useChat, useCharacter, checkSoulProposals } from '@/lib/store'
import { checkChatProposals } from '@/lib/proposal-toasts'
import { speakText, voiceFor } from '@/lib/tts'
import { ChatQuickSwitch } from '@/components/chat/chat-quick-bar'
import { ChatsView } from '@/components/views/chats-view'
import { CHAT_MENU_TILES, itemId, prepareItem } from '@/components/shell/sections'
import { useCanvasBoard } from '@/lib/canvas-board'
import { useWorldTop } from '@/lib/world-nav'
import { RAIL_HUES } from '@/components/shell/rail-hues'
import { useStoryRead } from '@/hooks/use-story-read'
import { useT } from '@/hooks/use-t'
import { resolveLanguage, type MsgKey } from '@/lib/i18n'
import { cleanPreview } from '@/lib/preview'
import type { ID } from '@/lib/types'
import { DEFAULT_AVATAR, cn, readableNameColor } from '@/lib/utils'
import { headerTint } from '@/components/chat/header-tint'
import { useAvatarExtra } from '@/components/chat/use-avatar-extra'
import type { ToneName } from '@/components/ui/tone'
import { cssAttrValue, scopeChatCss, scopeCss } from '@/lib/scope-css'
import { ChatCssSheet } from '@/components/chat/chat-css-sheet'
import { toast } from 'sonner'
import { MessageRow } from './message-row'
import { ArchivedBanner, ArchivedFooter } from './archived-banner'
import { ArchiveDialog } from '@/components/chats/archive-dialog'
import { isArchived } from '@/lib/archive'
import { Composer } from './composer'
import { GroupPicker } from './group-member-bar'
import { GroupBars } from './director-bar'
import { ChatRecordSheet } from '@/components/library/chat-record-sheet'
import { WorldSheet } from '@/components/chat/world-sheet'
import { rememberWorldTab } from '@/lib/world-nav'
import { WorldStatusButton, useWorldDot } from '@/components/world/world-status'
import { useGuidePlace } from '@/components/guide/place'
import { GUIDE_MENU_EVENT, guideTarget } from '@/components/guide/events'
import { ExpressionPanel } from './expression-panel'
import { PlaceMap } from './place-map'
import { ConvertToGroupDialog } from './convert-to-group-dialog'
import { FieldVariantPicker } from './field-variant-picker'
import { PresetNoteLine } from './preset-note'
import { AgentNotes } from './agent-notes'
import { DiceNote } from './dice-note'
import { MeanwhileWindow } from '@/components/world/meanwhile-window'
import { newsDue, useMeanwhile } from '@/lib/meanwhile'
import { DirectionNote } from './direction-note'
import { LeakNote } from './leak-note'
import { refreshDice } from '@/lib/world'
import { DiceToss } from './dice-toss'
import { AgentBars, AgentChoices, AgentFloat } from './agent-panels'
import { AgentBlock } from './agent-block'
import { WindowUnknownNote } from './window-unknown-note'
import { ensureAgentRuns } from '@/lib/agents'
import type { PresetNote } from '@/lib/types'
import { VoiceColorsDialog } from '@/components/chat/voice-colors-dialog'
import { useLoadChatVoices } from '@/lib/chat-voices'
import { DashPhoneMount, DashProvider, DashStripMount } from '@/components/dashboard/dash-mount'
import { CarriesPanel, useCarries } from '@/components/chat/carries-panel'
import { OpeningHint } from '@/components/chat/opening-hint'
import { RequestSizeButton, RequestSizeDialog, useRequestSize } from '@/components/chat/request-size'
import { shortTokens } from '@/lib/long-chat'
import { continueInNewChat } from '@/lib/continue-chat'
import { BackstagePhoneBlock } from '@/components/chat/backstage-menu'
import { MenuTile } from '@/components/chat/menu-tile'
import { TONES } from '@/components/ui/tone'
import { WorldBackgrounds } from '@/components/world/world-backgrounds'
import { ChatHeaderMenus } from './chat-header-menus'
import { ChatToolTiles, TOOL_KEYS, type ToolHandlers, type ToolState } from '@/components/chat/chat-tools'
import { DashLiveLine } from '@/components/dashboard/dash-live-line'
import { AvatarMenu } from './avatar-menu'
import { ManageChatsDialog } from './manage-chats-dialog'
import { MarqueeText } from '@/components/ui/marquee-text'
import { ChatDetailsButton, type ChatCache } from './chat-details'
import { ChatTitleLine, ChatTitlePhone, DeleteChatDialog, RenameChatDialog, exportWholeChat } from './chat-header-title'
import { replyRef } from '@/lib/reply-model'
import { SceneBefore } from './scene-heading'
import { hasOlder, messageTotal } from '@/lib/chat-page'
import { chatNameOf } from '@/lib/nickname'

/** The chat look. Only 'stage' exists today; a later 'vn' look switches the class and the markup here. */
const look: 'stage' | 'vn' = 'stage'

interface ChatAction { key: string; icon: PhosphorIcon; label: string; onSelect: () => void; disabled?: boolean }

/** Where the reader is: the topmost message still in view and how far its top
 *  sits above the fold. The log is measured from the top and opts out of the
 *  browser's own scroll anchoring, so anything that inserts or resizes rows
 *  ABOVE the reader — entering selection mode, the pagination window sliding
 *  back over older messages, a deletion — slides the page under them unless
 *  the offset is restored by hand. */
interface ScrollAnchor {
  id: ID
  offset: number
}

/** One find hit: the message and which of its occurrences (0-based). */
interface FindMatch {
  id: ID
  n: number
}

/** Rendered hits of `needle` (lowercased) in a message's reply text, in
 *  reading order. Thinking blocks are skipped: find counts the reply only. */
function findRanges(msgEl: HTMLElement, needle: string): Range[] {
  const out: Range[] = []
  for (const box of msgEl.querySelectorAll<HTMLElement>('.mes_text')) {
    if (box.closest('.think-text') || box.parentElement?.closest('.mes_text')) continue
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = (node.nodeValue ?? '').toLowerCase()
      for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + needle.length)) {
        const range = document.createRange()
        range.setStart(node, at)
        range.setEnd(node, at + needle.length)
        out.push(range)
      }
    }
  }
  return out
}

/** `doomed` ids are about to be removed; anchoring to one would restore
 *  nothing, so the first survivor in view takes the anchor instead. */
function captureAnchor(el: HTMLElement | null, doomed?: Set<ID>): ScrollAnchor | null {
  if (!el) return null
  const fold = el.getBoundingClientRect().top
  for (const row of el.querySelectorAll<HTMLElement>('[id^="msg-"]')) {
    const box = row.getBoundingClientRect()
    if (box.bottom <= fold) continue
    const id = row.id.slice(4)
    if (doomed?.has(id)) continue
    return { id, offset: box.top - fold }
  }
  return null
}

export function ChatView() {
  const activeChatId = useApp((s) => s.activeChatId)
  const chat = useChat(activeChatId)
  const character = useCharacter(chat?.characterId ?? null)
  const chats = useApp((s) => s.chats)
  const characters = useApp((s) => s.characters)
  const closeChat = useApp((s) => s.closeChat)
  const openCard = useApp((s) => s.openCard)
  // primitives only: subscribing to the streaming OBJECT re-rendered this
  // whole view (and every visible row with it) on every token
  const isStreaming = useApp((s) => s.streaming !== null)
  const streamingMessageId = useApp((s) => s.streaming?.messageId ?? null)
  const tickStream = useApp((s) => s.tickStream)
  // the dice marks under the replies: read when the chat opens, and again when a reply is done
  const diceChatId = chat?.id ?? null
  const meanwhile = useMeanwhile(diceChatId ?? '')
  useEffect(() => {
    if (diceChatId) void refreshDice(diceChatId, true)
  }, [diceChatId])
  useEffect(() => {
    if (diceChatId && !isStreaming) void refreshDice(diceChatId)
  }, [diceChatId, isStreaming])
  const settings = useApp((s) => s.settings)
  const updateChat = useApp((s) => s.updateChat)
  const openChat = useApp((s) => s.openChat)
  const backgrounds = useApp((s) => s.backgrounds)
  const updateCharacter = useApp((s) => s.updateCharacter)
  const addBackground = useApp((s) => s.addBackground)
  const updateBackground = useApp((s) => s.updateBackground)
  const drawer = useApp((s) => s.drawer)
  const setView = useApp((s) => s.setView)
  const closeDrawer = useApp((s) => s.closeDrawer)
  // "Go to" opens DM and Agents on their tab and board, as the rail does
  const canvasBoard = useCanvasBoard()
  const worldTop = useWorldTop()
  const t = useT()
  const bgFileRef = useRef<HTMLInputElement>(null)

  const [findOpen, setFindOpen] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [findIndex, setFindIndex] = useState(0)
  const [notesOpen, setNotesOpen] = useState(false)
  // "What fired" (#253): open, and the tab asked for by whoever opened it
  const [loreOpen, setLoreOpen] = useState(false)
  const [firedTab, setFiredTab] = useState<FiredTab | null>(null)
  const [branchesOpen, setBranchesOpen] = useState(false)
  // a proposal for souls may have been written while the chat was closed or idle
  useEffect(() => {
    if (!activeChatId) return
    void checkSoulProposals(activeChatId)
    const id = setInterval(() => { if (document.visibilityState === 'visible') void checkSoulProposals(activeChatId) }, 60_000)
    return () => clearInterval(id)
  }, [activeChatId])
  // what the story proposed (a portrait block, a habit, a quest) is told in the chat in the colour of its block: when the
  // chat opens, a few seconds after each reply (the agents run after it) and every minute
  useEffect(() => {
    if (!activeChatId) return
    void checkChatProposals(activeChatId)
    const id = setInterval(() => { if (document.visibilityState === 'visible') void checkChatProposals(activeChatId) }, 60_000)
    return () => clearInterval(id)
  }, [activeChatId])
  useEffect(() => {
    if (!activeChatId || isStreaming) return
    const id = setTimeout(() => { void checkChatProposals(activeChatId) }, 6000)
    return () => clearTimeout(id)
  }, [activeChatId, isStreaming])
  // the agents' notes under the replies need the chat's agents and their runs, once per chat
  useEffect(() => { if (activeChatId) void ensureAgentRuns(activeChatId) }, [activeChatId])
  // Home's "Branches" button opens the chat and asks for its tree
  const branchTreeFor = useApp((s) => s.branchTreeFor)
  useEffect(() => {
    if (branchTreeFor && branchTreeFor === chat?.id) {
      setBranchesOpen(true)
      useApp.setState({ branchTreeFor: null })
    }
  }, [branchTreeFor, chat?.id])
  const [displayOpen, setDisplayOpen] = useState(false)
  const [voicesOpen, setVoicesOpen] = useState(false)
  const [cssOpen, setCssOpen] = useState(false)

  const [backgroundsOpen, setBackgroundsOpen] = useState(false)
  /** the CSS being typed in the Chat CSS sheet, shown in the chat before it is saved (null = what is saved) */
  const [cssDraft, setCssDraft] = useState<string | null>(null)
  useLoadChatVoices(chat?.id ?? '')
  const [bookmarksOpen, setBookmarksOpen] = useState(false)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [worldOpen, setWorldOpen] = useState(false)
  const [meanwhileOpen, setMeanwhileOpen] = useState(false)
  const [convertOpen, setConvertOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [removeOpen, setRemoveOpen] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  // the desktop kebab is controlled so the guide's "Show me" can open it
  const [kebabOpen, setKebabOpen] = useState(false)
  const headerLayout = useLayoutMode('chat.header')
  useGuidePlace('chat.menu', kebabOpen || menuOpen)
  useEffect(() => {
    const open = () => {
      if (window.matchMedia('(min-width: 768px)').matches) setKebabOpen(true)
      else setMenuOpen(true)
    }
    window.addEventListener(GUIDE_MENU_EVENT, open)
    return () => window.removeEventListener(GUIDE_MENU_EVENT, open)
  }, [])
  const [manageOpen, setManageOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [portraitOpen, setPortraitOpen] = useState(false)
  const startChatAndOpen = useApp((s) => s.startChatAndOpen)
  // group auto mode: keep the scene moving while this chat is open — a bare
  // send (continue) fires every N seconds when nothing is generating and the
  // user isn't typing; any activity re-arms the timer
  // (not when only the user picks who speaks: a bare send would make nobody answer)
  const gsNow = chat?.groupSettings
  const autoMode = (gsNow?.autoMode ?? false) && !(gsNow?.activation === 'manual' && gsNow.generationMode !== 'narrator')
  const autoDelaySec = Math.max(2, chat?.groupSettings?.autoDelaySec ?? 5)
  // the whole chat's count (a long chat holds only its newest messages, lib/chat-page.ts)
  const msgCount = chat ? messageTotal(chat) : 0
  // where the first message held stands in the whole chat: numbers on screen count from the chat's start
  const base = chat?.firstIndex ?? 0
  const ensureChatMessages = useApp((s) => s.ensureChatMessages)
  const loadEarlierMessages = useApp((s) => s.loadEarlierMessages)
  // what the chat carries and the counters of the header's story tools (#109); the width decides how much of them the header shows
  const carries = useCarries(chat?.id ?? '', chat?.authorNote.text ?? '', msgCount)
  const worldDot = useWorldDot(chat?.id ?? '')
  useStoryRead(chat, useApp((s) => resolveLanguage(s.settings.language)))
  const sendMessage = useApp((s) => s.sendMessage)
  useEffect(() => {
    if (!autoMode || !chat || isStreaming) return
    const t = setTimeout(() => {
      const el = document.activeElement
      const typing = el instanceof HTMLElement && !!el.closest('textarea, input[type="text"], [contenteditable="true"]')
      if (!typing) sendMessage(chat.id, '')
    }, autoDelaySec * 1000)
    return () => clearTimeout(t)
  }, [autoMode, autoDelaySec, isStreaming, msgCount, chat, sendMessage])
  const pageSize = Math.max(10, settings.messagesToLoad || 50)
  const [visibleCount, setVisibleCount] = useState(pageSize)
  // Message-deletion mode (entered from the composer's plus menu).
  const deleteMode = useApp((s) => s.deleteMode)
  const setDeleteMode = useApp((s) => s.setDeleteMode)
  const deleteMessages = useApp((s) => s.deleteMessages)
  // Deleting from the middle of a chat is a *truncation*, not a pick-and-choose:
  // an LLM reply is conditioned on everything before it, so removing message N
  // while keeping N+1 leaves the tail talking about events that no longer
  // happened. Selection is therefore a single cutoff index — choosing a message
  // marks it and EVERYTHING BELOW it for deletion.
  const [cutoffId, setCutoffId] = useState<ID | null>(null)
  const cutoffIdx = cutoffId ? chat?.messages.findIndex((m) => m.id === cutoffId) ?? -1 : -1
  const selectedIds = useMemo(
    () => (cutoffIdx < 0 || !chat ? [] : chat.messages.slice(cutoffIdx).map((m) => m.id)),
    [chat, cutoffIdx],
  )
  // Clicking the current cutoff clears it; clicking anything else moves it.
  const toggleSelected = (id: ID) => setCutoffId((prev) => (prev === id ? null : id))
  // Leaving the mode must never leave a stale selection behind.
  useEffect(() => { if (!deleteMode) setCutoffId(null) }, [deleteMode])
  // Switching chats invalidates any cutoff held from the previous one.
  useEffect(() => { setCutoffId(null) }, [activeChatId])
  // Exiting the chat should also exit delete mode.
  useEffect(() => () => setDeleteMode(false), [setDeleteMode])
  const pinnedRef = useRef(true)
  const scrollRef = useRef<HTMLDivElement>(null)
  useAvatarExtra(scrollRef, look === 'stage', chat?.id ?? '')
  // Rows compensate their own height changes (swipe swaps, streaming commits)
  // and need to know whether the reader is following the bottom. Measuring it
  // themselves mid-stream reads a scrollTop that is one frame behind, so the
  // pin is published here, where it is actually decided.
  const setPinned = (v: boolean) => {
    pinnedRef.current = v
    if (scrollRef.current) scrollRef.current.dataset.pinned = String(v)
  }
  const presets = useApp((s) => s.presets)

  // ── swipe transition clock ──
  // One clock for the whole chat: the swiped row AND every row below it slide
  // out (0 → ±range), the content swaps, then everything slides back in from
  // the opposite side (±range → 0). Rapid consecutive swipes accelerate with
  // a sigmoid falloff — spamming through greetings gets progressively snappier.
  const [swipeFx, setSwipeFx] = useState<{ index: number; dir: 1 | -1; range: number; dur: number; phase: 'out' | 'in' } | null>(null)
  const swipeStats = useRef({ now: 0, dir: 0, count: 0 })
  const swipeTimers = useRef<ReturnType<typeof setTimeout>[]>([])
  const onSwipeFx = useCallback((index: number, dir: 1 | -1, range: number) => {
    const stats = swipeStats.current
    const base = 125
    const now = performance.now()
    if (now - stats.now >= base * 2 + 300 || dir !== stats.dir) stats.count = 0
    stats.now = now
    stats.dir = dir
    stats.count++
    const dur = Math.round(base / (1 + Math.exp(stats.count - 4)))
    for (const t of swipeTimers.current) clearTimeout(t)
    swipeTimers.current = []
    if (dur <= 50) {
      // too fast to read as motion — land the swap instantly
      setSwipeFx({ index, dir, range, dur: 0, phase: 'in' })
      swipeTimers.current.push(setTimeout(() => setSwipeFx(null), 40))
      return
    }
    setSwipeFx({ index, dir, range, dur, phase: 'out' })
    swipeTimers.current.push(
      setTimeout(() => setSwipeFx((f) => (f ? { ...f, phase: 'in' } : null)), dur),
      setTimeout(() => setSwipeFx(null), dur * 2),
    )
  }, [])
  useEffect(() => () => { for (const t of swipeTimers.current) clearTimeout(t) }, [])

  // reset pagination + pinning when switching chats
  useEffect(() => { setVisibleCount(pageSize); setPinned(true) }, [activeChatId, pageSize]) // eslint-disable-line react-hooks/exhaustive-deps

  // streaming typewriter tick
  useEffect(() => {
    if (!isStreaming) return
    const iv = setInterval(tickStream, Math.max(16, 1000 / settings.streamingFps))
    return () => clearInterval(iv)
  }, [isStreaming, tickStream, settings.streamingFps])

  // ── sticky-bottom following ──
  // A pinned ref + a 5px at-bottom threshold: programmatic scrolls land at
  // exactly 0px offset, so the FIRST pixel of user scrolling up un-pins and
  // the next stream tick stops yanking — no threshold to fight through. A
  // wider threshold lets gentle drags stay "at bottom" while every tick
  // snaps back, which is the mobile rubber-band. Scroll writes are
  // coalesced to one per animation frame so rapid tokens never thrash
  // layout.
  const scrollRaf = useRef<number | null>(null)
  const scrollToBottom = (waitForFrame = true) => {
    if (!useApp.getState().settings.autoScroll) return
    // a queued callback must NOT be cancelled and rescheduled: fast streams
    // tick faster than frames render, and the perpetual cancel starved the
    // write entirely — the reply grew away below the viewport instead of
    // being followed. One write per frame, never starved.
    if (scrollRaf.current !== null) return
    const doScroll = () => {
      const el = scrollRef.current
      if (el) el.scrollTop = el.scrollHeight
      scrollRaf.current = null
    }
    if (!waitForFrame) { doScroll(); return }
    scrollRaf.current = requestAnimationFrame(doScroll)
  }
  useEffect(() => () => { if (scrollRaf.current !== null) cancelAnimationFrame(scrollRaf.current) }, [])

  // ── keeping the reader's place ──
  // Taken in the handler that is about to change the layout, spent on the
  // very next commit. A reader following the bottom wants the bottom, not
  // the message that happened to be at the top of the fold.
  const anchorRef = useRef<ScrollAnchor | null>(null)
  const keepPlace = (doomed?: Set<ID>) => { anchorRef.current = captureAnchor(scrollRef.current, doomed) }
  useLayoutEffect(() => {
    const anchor = anchorRef.current
    if (!anchor) return
    anchorRef.current = null
    const el = scrollRef.current
    if (!el) return
    // the bottom is a place too, and it is the one a pinned reader is in.
    // Written straight rather than through scrollToBottom: the auto-scroll
    // setting governs following a stream, not holding your position.
    if (pinnedRef.current) { el.scrollTop = el.scrollHeight; return }
    const row = document.getElementById(`msg-${anchor.id}`)
    if (!row) {
      // the log is empty for a moment (a transcript read mid-write): the place waits for the
      // commit that brings the messages back, or the reader lands on the oldest message
      if (!el.querySelector('[id^="msg-"]')) anchorRef.current = anchor
      return
    }
    el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top - anchor.offset
  })
  // A background refresh (look_changed after a sidecar wrote its files, a reply landing for
  // the agents, Litopys or the Dashboard) replaces the open chat's messages. A reader away
  // from the bottom keeps the message they are reading where it is: taken here, in the store
  // update, the last look at the layout before React re-renders the rows.
  useEffect(() => useApp.subscribe((s, prev) => {
    if (s.chats === prev.chats || pinnedRef.current || anchorRef.current || !s.activeChatId) return
    if (s.activeChatId !== prev.activeChatId) return
    const now = s.chats.find((c) => c.id === s.activeChatId)
    const was = prev.chats.find((c) => c.id === s.activeChatId)
    if (now && was && now !== was && now.messages !== was.messages) keepPlace()
  }), [])
  // a place held for one chat means nothing in the next
  useEffect(() => { anchorRef.current = null }, [activeChatId])
  // Selection mode rebuilds every row (checkbox column) and swaps the composer
  // for the bulk bar. The store update lands before React re-renders, so this
  // is the last look at the layout the reader is actually looking at.
  useEffect(() => useApp.subscribe((s, prev) => {
    if (s.deleteMode !== prev.deleteMode && !anchorRef.current) keepPlace()
  }), [])

  // a committed turn lands: follow it while pinned (by the newest message: an older page put in front is no turn)
  const newestId = chat?.messages[chat.messages.length - 1]?.id
  useEffect(() => {
    if (pinnedRef.current) scrollToBottom(true)
  }, [newestId, chat?.messages.length === 0]) // eslint-disable-line react-hooks/exhaustive-deps
  // Stream growth follows through a STORE subscription rather than a render
  // dependency: a token delta then costs one scrollTop write instead of a
  // re-render of the header, the composer and every visible row. Thinking
  // growth pins too (the pending bubble must stay in view while the model
  // reasons), and so do tool marks — a tool row or a second think block grows
  // the message while the text counter stands still.
  const followScrollRef = useRef(scrollToBottom)
  followScrollRef.current = scrollToBottom
  useEffect(() => useApp.subscribe((s, prev) => {
    const now = s.streaming
    const was = prev.streaming
    if (now === was) return
    if (now?.shown === was?.shown && now?.thinking?.length === was?.thinking?.length && now?.marks === was?.marks) return
    if (pinnedRef.current) followScrollRef.current(true)
  }), [])

  // TTS auto-play: speak each NEW assistant message once (not while streaming),
  // in the voice of whoever spoke it — a group turn is a different card than
  // the chat's own, and a per-character voice has to hold here too
  const spokenRef = useRef<string | null>(null)
  useEffect(() => {
    if (!settings.tts.autoPlay || settings.tts.provider === 'None' || isStreaming || !chat) return
    const last = chat.messages[chat.messages.length - 1]
    if (!last || last.role !== 'assistant' || spokenRef.current === last.id) return
    spokenRef.current = last.id
    const speaker = characters.find((c) => c.id === (last.characterId ?? chat.characterId))
    speakText(last.swipes[last.activeSwipe]?.content ?? '', voiceFor(settings.tts, speaker), `${chat.id}:${last.id}`)
      .catch((e: Error) => toast.error(t('ce.ttsFailed', { why: e.message })))
  }, [chat, characters, isStreaming, settings.tts])

  const onScroll = () => {
    const el = scrollRef.current
    if (!el) return
    // an empty log (messages gone for a moment) is "at the bottom" by arithmetic only: the
    // reader did not move, so the pin stays as it was
    if (!el.querySelector('[id^="msg-"]')) return
    const atBottom = Math.abs(el.scrollHeight - el.clientHeight - el.scrollTop) < 5
    if (atBottom !== pinnedRef.current) setPinned(atBottom)
  }

  // A generation START or a fresh user turn re-arms following (and scrolls —
  // the user asked for that reply), until they scroll away again. Completion
  // must NOT re-arm: the streaming key falling back to the user-turn key is
  // not a "new" anchor, or a reader scrolled up mid-generation gets yanked to
  // the bottom the moment the reply commits. Also covers switching chats.
  /** The key agents file their runs under for the last message, when it is a reply (`<id>#<swipe>`). */
  const lastAgentKey = (() => {
    const m = chat?.messages[chat.messages.length - 1]
    return m && m.role === 'assistant' ? `${m.id}#${m.activeSwipe}` : null
  })()
  const lastUserMsgId = chat ? ([...chat.messages].reverse().find((m) => m.role === 'user')?.id ?? null) : null
  const followRef = useRef<string | null>(null)
  const followedUserRef = useRef<string | null>(null)
  useEffect(() => {
    if (streamingMessageId) {
      if (followRef.current !== streamingMessageId) {
        followRef.current = streamingMessageId
        setPinned(true)
        scrollToBottom(true)
      }
      // the user turn that started this generation is already followed —
      // its key must not re-fire as new when streaming ends
      followedUserRef.current = lastUserMsgId
      return
    }
    if (lastUserMsgId && lastUserMsgId !== followedUserRef.current) {
      followedUserRef.current = lastUserMsgId
      followRef.current = lastUserMsgId
      setPinned(true)
      scrollToBottom(true)
    }
  }, [streamingMessageId, lastUserMsgId]) // eslint-disable-line react-hooks/exhaustive-deps

  const charChats = useMemo(
    () => chats.filter((c) => c.characterId === chat?.characterId).sort((a, b) => a.createdAt - b.createdAt),
    [chats, chat?.characterId],
  )
  const chatIndex = charChats.findIndex((c) => c.id === chat?.id)

  // find and the bookmarks look through every message: a chat held by its newest ones loads the rest first
  const wantsWhole = !!chat && hasOlder(chat) && ((findOpen && !!findQuery.trim()) || bookmarksOpen)
  useEffect(() => { if (wantsWhole && chat) void ensureChatMessages(chat.id, { whole: true }) }, [wantsWhole, chat?.id, ensureChatMessages]) // eslint-disable-line react-hooks/exhaustive-deps
  // every occurrence, not every message: the counter and the arrows step
  // word by word the way browser find does
  const matches = useMemo(() => {
    if (!chat || !findQuery.trim()) return []
    const q = findQuery.toLowerCase()
    const out: FindMatch[] = []
    for (const m of chat.messages) {
      const text = m.swipes[m.activeSwipe]?.content.toLowerCase() ?? ''
      for (let at = text.indexOf(q), n = 0; at !== -1; at = text.indexOf(q, at + q.length), n++) out.push({ id: m.id, n })
    }
    return out
  }, [chat, findQuery])

  // ── find navigation ──
  // Stepping through matches must BRING the match into view. A match above
  // the pagination window isn't mounted at all, so the window grows to cover
  // it first and the scroll rides the next render.
  const pendingMatch = useRef<FindMatch | null>(null)
  // Centers the match's rendered word. The count comes from the raw text,
  // which markdown can render with fewer hits (a match split across styling),
  // so the index clamps; with no rendered hit (collapsed) the message centers.
  const scrollToMatch = (msgEl: HTMLElement, q: string, n: number) => {
    const ranges = findRanges(msgEl, q.toLowerCase())
    const range = ranges[Math.min(n, ranges.length - 1)]
    const scroller = scrollRef.current
    if (range && scroller) {
      scroller.scrollTop += range.getBoundingClientRect().top - scroller.getBoundingClientRect().top - scroller.clientHeight / 2
      return
    }
    msgEl.scrollIntoView({ block: 'center' })
  }
  useEffect(() => {
    const match = matches[findIndex]
    if (!match || !chat) { pendingMatch.current = null; return }
    const el = document.getElementById(`msg-${match.id}`)
    if (el) { pendingMatch.current = null; scrollToMatch(el, findQuery, match.n); return }
    const idx = chat.messages.findIndex((m) => m.id === match.id)
    if (idx >= 0) { pendingMatch.current = match; setVisibleCount((c) => Math.max(c, chat.messages.length - idx)) }
  }, [findIndex, matches, chat, findQuery])
  useEffect(() => {
    const match = pendingMatch.current
    if (!match) return
    const el = document.getElementById(`msg-${match.id}`)
    if (el) { pendingMatch.current = null; scrollToMatch(el, findQuery, match.n) }
  }, [visibleCount, findQuery])

  // Paints every rendered hit, and the current one brighter, as CSS custom
  // highlights: ranges over the text, so the markdown DOM is never rewritten.
  // Repaints whenever the log's text changes (pagination, streaming, a block
  // expanding) so the marks never point at stale nodes.
  useEffect(() => {
    const scroller = scrollRef.current
    const registry = typeof CSS !== 'undefined' && 'highlights' in CSS ? CSS.highlights : null
    if (!findOpen || !scroller || !registry) return
    const needle = findQuery.toLowerCase()
    const current = matches[findIndex]
    let frame = 0
    const paint = () => {
      frame = 0
      const all: Range[] = []
      let cur: Range | undefined
      if (needle.trim()) {
        for (const el of scroller.querySelectorAll<HTMLElement>('[id^="msg-"]')) {
          const ranges = findRanges(el, needle)
          all.push(...ranges)
          if (current && el.id === `msg-${current.id}`) cur = ranges[Math.min(current.n, ranges.length - 1)]
        }
      }
      registry.set('chat-find', new Highlight(...all))
      if (cur) {
        const hl = new Highlight(cur)
        hl.priority = 1
        registry.set('chat-find-current', hl)
      } else registry.delete('chat-find-current')
    }
    paint()
    const observer = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(paint) })
    observer.observe(scroller, { subtree: true, childList: true, characterData: true })
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      registry.delete('chat-find')
      registry.delete('chat-find-current')
    }
  }, [findOpen, findQuery, matches, findIndex])

  // Ctrl+F / Cmd+F toggles the find bar while a chat is open — the label
  // on the header button promises it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setFindOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 'none' = the user explicitly picked None for THIS chat — it must beat the
  // global active background (plain null just means "never chose": global wins)
  const bg = chat?.backgroundId === 'none'
    ? undefined
    : backgrounds.find((b) => b.id === (chat?.backgroundId ?? settings.activeBackgroundId))

  // the window the reply request budgets with: the model's when the engine
  // knows it (as the Samplers panel shows), else the preset's Context size
  const defaultModel = useApp((s) => s.modelFor(chat?.id))
  const models = useApp((s) => s.models)
  const modelParams = useApp((s) => s.modelParams)
  const chatPreset = presets.find((p) => p.id === chat?.presetId) ?? presets.find((p) => p.isDefault) ?? presets[0]
  const limits = modelLimits(defaultModel || null, models, modelParams)
  // the window is the model's alone (Settings, Models); unknown, replies budget against UNKNOWN_WINDOW and a note says so
  const windowKnown = !!limits.contextWindow
  const contextSize = limits.contextWindow ?? UNKNOWN_WINDOW
  const replyMax = (!chatPreset?.samplersOverrideModel && limits.maxOutput) || (chatPreset?.samplers.maxTokens ?? 512)

  // memory cutoff: walk from newest message backwards, accumulate token estimate against the context size
  // The newest message that no longer fits the window (-1 = all fit): the last prompt's real start when
  // there is one, else an estimate. Litopys's cut
  // is a ceiling: of the messages its chapters cover, only those the window has no room for leave
  // the prompt, so a chat that fits keeps every message.
  const windowEstimate = useMemo(() => {
    if (!chat) return -1
    const budget = contextSize - replyMax - 800 // reserve for system/response
    let used = 0
    for (let i = chat.messages.length - 1; i >= 0; i--) {
      const m = chat.messages[i]
      if (!m || m.hidden) continue
      used += estimateTokens(m.swipes[m.activeSwipe]?.content) + 8
      if (used > budget) return i // messages at index <= i are out of context
    }
    return -1
  }, [chat, contextSize, replyMax])
  // the engine records where the last real prompt's history began; before any prompt, the estimate stands
  const lastPromptIndex = !chat?.promptCut ? null : chat.promptCut.upTo ? chat.messages.findIndex((m) => m.id === chat.promptCut!.upTo) : -1
  const windowIndex = lastPromptIndex !== null && (lastPromptIndex >= 0 || chat?.promptCut?.count === 0) ? lastPromptIndex : windowEstimate
  const litCeiling = chat?.litopysCut?.upTo ? chat.messages.findIndex((m) => m.id === chat.litopysCut!.upTo) : -1
  // out of the window and not held by a chapter: forgotten. The last prompt says which those are (the window may cut deeper
  // than the ceiling and still have a chapter for all of it); before any prompt, whatever lies past the ceiling
  const lost = lastPromptIndex !== null && windowIndex === lastPromptIndex ? chat?.promptCut?.lost : undefined
  const lostIndex = lost?.upTo ? chat!.messages.findIndex((m) => m.id === lost.upTo) : -1
  const cutoffIndex = lost ? lostIndex : windowIndex > litCeiling ? windowIndex : -1

  // Actual spend: sum the REAL per-generation costs the engine reported on
  // each swipe. No pricing table is guessed client-side — messages generated
  // before usage tracking simply don't contribute, and if nothing reported
  // cost the badge stays hidden rather than claiming "free".
  const { chatCost, costMsgs, chatModel, tokensIn, tokensOut, lastInput, cache } = useMemo(() => {
    if (!chat) return { chatCost: null as number | null, costMsgs: 0, chatModel: '', tokensIn: null as number | null, tokensOut: null as number | null, lastInput: null as number | null, cache: null as ChatCache | null }
    // the ACTIVE swipe of the last reply — swipes can come from different
    // models, so the first swipe's model would mislabel the badge
    const lastAssistant = [...chat.messages].reverse().find((m) => m.role === 'assistant')
    const lastModel = lastAssistant?.swipes[lastAssistant.activeSwipe]?.model ?? ''
    let cost = 0
    let n = 0
    let tin = 0
    let tout = 0
    let usageN = 0
    let cachedAll = 0
    for (const m of chat.messages) {
      const usage = m.swipes[m.activeSwipe]?.usage
      const c = knownCost(usage)
      if (c != null) { cost += c; n++ }
      if (usage) { tin += usage.input; tout += usage.output; cachedAll += usage.cacheRead ?? 0; usageN++ }
    }
    // the messages before the first one held, from the server's totals (lib/chat-page.ts)
    const older = chat.olderUse
    if (older) { cost += older.cost; n += older.costN; tin += older.tin; tout += older.tout; cachedAll += older.cached; usageN += older.n }
    const lastUsage = lastAssistant?.swipes[lastAssistant.activeSwipe]?.usage
    // the engine's input leaves out what the provider read from its cache, so the prompt is the sum
    const cache: ChatCache | null = lastUsage
      ? { last: lastUsage.cacheRead ?? 0, prompt: lastUsage.input + (lastUsage.cacheRead ?? 0) + (lastUsage.cacheWrite ?? 0), total: cachedAll }
      : null
    return { chatCost: n > 0 ? cost : null, costMsgs: n, chatModel: lastModel, tokensIn: usageN > 0 ? tin : null, tokensOut: usageN > 0 ? tout : null, lastInput: cache ? cache.prompt : null, cache }
  }, [chat])
  // the request-size alarm (#261): the header button, the popup, and the phone menu row all read this
  const requestSize = useRequestSize(chat ?? undefined, chatModel || defaultModel || null, windowKnown ? contextSize : null, isStreaming)

  const startIdx = chat ? Math.max(0, chat.messages.length - visibleCount) : 0
  // the newest real turn owns the swipe controls; a picture posted after a
  // reply does not take them over
  const lastReplyIndex = chat ? chat.messages.reduce((at, m, i) => (m.picture ? at : i), -1) : -1
  // preset notes by the message they follow; one whose message is gone follows the last one
  const notesAfter = useMemo(() => {
    const out = new Map<string, PresetNote[]>()
    if (!chat?.presetNotes?.length || !chat.messages.length) return out
    const ids = new Set(chat.messages.map((m) => m.id))
    const lastId = chat.messages[chat.messages.length - 1].id
    const older = hasOlder(chat)
    for (const n of chat.presetNotes) {
      if (older && n.after && !ids.has(n.after)) continue
      const k = n.after && ids.has(n.after) ? n.after : lastId
      out.set(k, [...(out.get(k) ?? []), n])
    }
    return out
  }, [chat?.presetNotes, chat?.messages])
  // out of the window and held by a chapter: older in the record
  const summaryCutIndex = lost && windowIndex > lostIndex ? windowIndex : Math.min(litCeiling, windowIndex)

  // A dead 'chat' state (stale persisted id, the chat deleted from another
  // client mid-view) used to dead-end on "No chat selected" — fall back to
  // the chat list instead: show it immediately, and fix the actual view so
  // the shell/nav treat this as the list (mobile tab bar included).
  useEffect(() => {
    if (!chat || !character) closeChat()
  }, [chat, character, closeChat])

  if (!chat || !character) {
    return <ChatsView />
  }

  // One shared column width for the log AND the composer, so a narrower chat
  // stays centred in the pane instead of hugging a screen corner. The
  // spans the window; here the boundary is centred at every width setting.
  const chatMax =
    settings.chatWidth === 'full' ? '100%' :
    settings.chatWidth === 'comfortable' ? (look === 'stage' ? '72rem' : '48rem') :
    settings.chatWidth === 'compact' ? '36rem' :
    `${settings.chatWidthCustom}px`

  // one set of chat tools for the desktop kebab and the phone chat menu
  const chatActions: ChatAction[] = [
    { key: 'note', icon: Note, label: t('chat.menu.authorNote'), onSelect: () => setNotesOpen(true) },
    { key: 'lore', icon: Lightning, label: t('fired.title'), onSelect: () => { setFiredTab(null); setLoreOpen(true) } },
    { key: 'record', icon: Brain, label: t('lit.recordTitle'), onSelect: () => setSummaryOpen(true) },
    { key: 'world', icon: GlobeHemisphereWest, label: t('world.menu'), onSelect: () => setWorldOpen(true) },
    ...(carries.result.visible ? [{ key: 'carries', icon: Stack, label: t('carries.title'), onSelect: () => carries.setOpen(true) }] : []),
    ...(!character.isGroup && !isArchived(chat) ? [{ key: 'convert', icon: UserPlus, label: t('chat.menu.convert'), onSelect: () => setConvertOpen(true) }] : []),
    { key: 'branches', icon: GitBranch, label: t('chat.menu.branches'), onSelect: () => setBranchesOpen(true) },
    { key: 'bookmarks', icon: BookmarkSimple, label: t('chat.menu.bookmarks'), onSelect: () => setBookmarksOpen(true) },
    { key: 'voices', icon: Palette, label: t('voices.chat.menu'), onSelect: () => setVoicesOpen(true) },
    { key: 'css', icon: PaintBrush, label: t('chatCss.menu'), onSelect: () => setCssOpen(true) },
    { key: 'backgrounds', icon: ImageSquare, label: t('world.tab.backgrounds'), onSelect: () => setBackgroundsOpen(true) },
    { key: 'display', icon: GearSix, label: t('chat.menu.display'), onSelect: () => setDisplayOpen(true) },
  ]
  // the chat as a whole (were in the composer's plus menu)
  const chatManage: ChatAction[] = [
    { key: 'new', icon: ChatCenteredText, label: t('chat.menu.newChat'), onSelect: () => void startChatAndOpen(chat.characterId), disabled: isStreaming },
    { key: 'continue', icon: LinkSimple, label: t('chat.continueNew'), onSelect: () => void continueInNewChat(chat.id), disabled: isStreaming },
    { key: 'rename', icon: PencilSimple, label: t('chats.renameTitle'), onSelect: () => setRenameOpen(true) },
    { key: 'export', icon: DownloadSimple, label: t('chat.menu.export'), onSelect: () => {} },
    ...(isArchived(chat)
      ? []
      : [
          { key: 'archive', icon: Archive, label: t('chat.archive.menu'), onSelect: () => setArchiveOpen(true), disabled: isStreaming },
          { key: 'delete', icon: Trash, label: t('chat.menu.deleteMessages'), onSelect: () => setDeleteMode(true), disabled: isStreaming },
        ]),
    { key: 'files', icon: FolderOpen, label: t('chat.menu.files'), onSelect: () => setManageOpen(true) },
    { key: 'removeChat', icon: Trash, label: t('chat.menu.removeChat'), onSelect: () => setRemoveOpen(true), disabled: isStreaming },
  ]
  // the story tools sit in the header (desktop, when it is wide enough) or on top of the phone menu; the lists keep the rest
  const inHeader = (a: ChatAction) => a.key === 'carries' || TOOL_KEYS.some((k) => k === a.key)
  const remainingActions = chatActions.filter((a) => !inHeader(a))
  const toolState: ToolState = {
    noteWritten: chat.authorNote.text.trim() !== '',
    loreFired: carries.loreFired,
    chapters: carries.chapters,
    world: worldDot,
    ...(meanwhile ? { meanwhile: { on: meanwhile.config.enabled, news: newsDue(meanwhile) !== null } } : {}),
    total: carries.result.visible ? carries.result.total : null,
  }
  const toolHandlers: ToolHandlers = { note: () => setNotesOpen(true), lore: () => { setFiredTab(null); setLoreOpen(true) }, record: () => setSummaryOpen(true), world: () => setWorldOpen(true), meanwhile: () => setMeanwhileOpen(true), carries: () => carries.setOpen(true) }
  // the desktop kebab: a popup with one colour per kind of action
  const colorAction = (a: ChatAction): ColorAction => ({
    key: a.key, label: a.label, hint: t(('chat.more.' + a.key) as MsgKey), icon: <a.icon className={a.key === 'removeChat' ? 'text-destructive' : undefined} />, onSelect: a.onSelect, disabled: a.disabled,
    ...(a.key === 'export' ? { choices: (['JSONL', 'TXT'] as const).map((kind) => ({ key: kind, label: kind, onSelect: () => void exportWholeChat(chat.id, kind, t('chat.exported', { kind })) })) } : {}),
  })
  const looks = ['voices', 'css', 'backgrounds', 'display']
  const removing = ['archive', 'delete', 'removeChat']
  // what floats over the chat can be put away from here (the same switches as in Settings)
  const onScreen: ColorAction[] = ([['sprites', 'showExpressionSprites', <UserSquare key="i" />], ['map', 'showPlaceMap', <MapTrifold key="i" />]] as const).map(([key, setting, icon]) => {
    const on = settings[setting] !== false
    return {
      key, icon, label: t(('chat.show.' + key) as MsgKey), hint: t(('chat.more.' + key) as MsgKey), onSelect: () => useApp.getState().updateSettings({ [setting]: !on }),
      note: <span className={cn('mt-0.5 shrink-0 rounded-full border px-1.5 text-[11px] font-semibold', on ? TONES.emerald.chip : TONES.neutral.chip)}>{t(on ? 'chat.show.on' : 'chat.show.off')}</span>,
    }
  })
  const chatSections: ColorSection[] = [
    { guide: 'menu.tools', groups: [
      { id: 'story', title: t('chat.menu.group.story'), tone: 'violet', actions: remainingActions.filter((a) => !looks.includes(a.key)).map(colorAction) },
      { id: 'look', title: t('chat.menu.group.look'), tone: 'pink', actions: [
        ...remainingActions.filter((a) => looks.includes(a.key)).map(colorAction),
        ...onScreen,
      ] },
    ] },
    { guide: 'menu.manage', groups: [
      { id: 'manage', title: t('chat.menu.group.manage'), tone: 'teal', actions: chatManage.filter((a) => !removing.includes(a.key)).map(colorAction) },
      { id: 'remove', title: t('chat.menu.group.remove'), tone: 'amber', actions: chatManage.filter((a) => removing.includes(a.key)).map(colorAction) },
    ] },
  ]
  // the phone menu: the same groups as the desktop ⋮ menu, a tile each; an action closes the menu, then acts
  const phoneAction = (a: ColorAction): ColorAction => ({ ...a, onSelect: () => { setMenuOpen(false); a.onSelect?.() } })
  const nextChat: ColorAction[] = charChats.length > 1 ? [{
    key: 'next', icon: <ArrowRight />, label: t('chat.menu.nextChat', { i: ((chatIndex + 1) % charChats.length) + 1, n: charChats.length }),
    onSelect: () => { const next = charChats[(chatIndex + 1) % charChats.length]; if (next) openChat(next.id) },
  }] : []
  const groupsOf = (i: number) => chatSections[i]!.groups.map((g) => ({
    ...g, actions: [...(g.id === 'manage' ? nextChat : []), ...g.actions].map(phoneAction),
  }))
  const [storyGroup, lookGroup] = groupsOf(0)
  const manage = groupsOf(1)
  const phoneGroups = [
    { id: 'story', tile: { testId: 'phone-story', tone: 'violet' as const, icon: <GitBranch />, title: storyGroup!.title, sections: [{ groups: [storyGroup!] }] } },
    { id: 'look', tile: { testId: 'phone-look', tone: 'pink' as const, icon: <Palette />, title: lookGroup!.title, sections: [{ groups: [lookGroup!] }] } },
    { id: 'manage', tile: { testId: 'phone-manage', tone: 'teal' as const, icon: <ChatCenteredText />, title: manage[0]!.title, sections: [{ groups: manage }] } },
  ]
  const chatContext = lastInput != null && windowKnown ? { used: lastInput, total: contextSize } : null

  // what "Chat info" shows, here and in the header
  const details = {
    title: chat.title, chatIndex, chatCount: charChats.length, model: chatModel || replyRef(defaultModel, models),
    cost: chatCost, costMsgs, tokensIn, tokensOut, cache, context: chatContext,
  }

  return (
    <DashProvider chatId={chat.id}>
    <div className="relative flex h-full min-h-0 flex-col" data-chat-id={chat.id} style={{ '--chat-max': chatMax } as React.CSSProperties}>
      {bg && (
        <div
          aria-hidden="true"
          className="chat-bg-layer"
          style={{
            backgroundImage: `url(${bg.url})`,
            backgroundSize: bg.fitting === 'stretch' ? '100% 100%' : bg.fitting,
            opacity: settings.backgroundOpacity / 100,
          }}
        />
      )}

      {/* Header + group bar PINNED above the message log — the one view where
          the top row stays visible at all times (back, name, search, preset
          switcher are crucial chrome). `text-sm` & co are rem-based, so the
          log's fontScale doesn't resize them. */}
      <div className="flex shrink-0 flex-col-reverse">
        <header className="@container/chatbar relative z-10 flex shrink-0 items-center gap-2 border-b border-border bg-card px-1 max-md:hidden md:h-14 md:px-3">
          <div className="hidden min-w-0 [flex:0_100_auto] items-center gap-2 md:flex">
          <Button variant="ghost" size="icon-sm" onClick={closeChat} aria-label={t('chat.header.back')}>
            <ArrowLeft aria-hidden="true" />
          </Button>
          <AvatarMenu characterId={character.id} align="start" onViewPortrait={() => setPortraitOpen(true)}>
            <button type="button" className="shrink-0 rounded-md transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Avatar className="size-10 rounded-lg">
                <AvatarImage src={character.avatar || DEFAULT_AVATAR} alt="" />
                <AvatarFallback>{character.name.slice(0, 2)}</AvatarFallback>
              </Avatar>
            </button>
          </AvatarMenu>
          <div className="min-w-0 flex-1">
            {character.isGroup ? (
              <button
                type="button"
                onClick={() => openCard(character.id)}
                aria-label={t('dir.title.open', { name: character.name })}
                title={t('dir.title.open', { name: character.name })}
                data-testid="chat-title-group"
                className="-mx-1 flex max-w-full items-center gap-0.5 rounded-md px-1 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="truncate font-heading text-title" style={{ color: readableNameColor(character.colors.name) }}>{character.name}</span>
                <CaretRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            ) : (
              <p className="truncate font-heading text-title" style={{ color: readableNameColor(character.colors.name) }}>
                {chatNameOf(character, settings.nicknameMacroOnly)}
              </p>
            )}
            <ChatTitleLine chats={charChats} chat={chat} onOpen={openChat} onRename={() => setRenameOpen(true)} />
          </div>
          </div>
          <ChatHeaderMenus
            row={{ scope: headerLayout.id, editing: headerLayout.editing, arrange: headerLayout.toggle, extra: [
              { id: 'find', label: t('chat.menu.find'), node: (
                <span className="max-md:hidden">
                  <HeaderIcon label="Find in chat (Ctrl+F)" tone="teal" onClick={() => setFindOpen((o) => !o)}>
                    <MagnifyingGlass aria-hidden="true" />
                  </HeaderIcon>
                </span>
              ) },
              // all chat tools behind one kebab
              { id: 'menu', label: t('chat.header.tools'), node: (
                <span className="max-md:hidden">
                  <ColorMenu
                    testId="chat-menu-popup"
                    title={t('chat.header.tools')}
                    open={kebabOpen}
                    onOpenChange={setKebabOpen}
                    sections={chatSections}
                    trigger={
                      <Button data-guide="chat.menu" variant="outline" size="icon-sm" aria-label={t('chat.header.tools')}>
                        <DotsThreeVertical aria-hidden="true" />
                      </Button>
                    }
                  />
                </span>
              ) },
            ] }}
            chatId={chat.id}
            character={character}
            preset={chatPreset}
            state={toolState}
            on={toolHandlers}
            request={requestSize}
            details={details}
          />
      </header>
      {headerLayout.editing && <LayoutBar mode={headerLayout}><AddDivider id="chat.header" scope={headerLayout.id} /></LayoutBar>}

      {/* Phone header: who and which chat, how full the context is, and one
          labelled Menu. The preset, persona and model switch, the chat's
          tools and the other sections live in the menu (a sheet from the
          right). The portrait opens the card, the soul and the full picture. */}
      <nav aria-label={t('chat.header.nav')} className="relative z-10 flex h-12 shrink-0 items-center gap-1 border-b border-border bg-card px-1 md:hidden">
        <Button variant="ghost" size="icon" className="size-10 shrink-0" onClick={() => { if (drawer) closeDrawer(); else closeChat() }} aria-label={t(drawer ? 'nav.backToChat' : 'chat.header.back')}>
          <ArrowLeft aria-hidden="true" />
        </Button>
        <AvatarMenu characterId={character.id} align="start" onViewPortrait={() => setPortraitOpen(true)}>
          <button type="button" className="shrink-0 rounded-full p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Avatar className="size-9 rounded-full">
              <AvatarImage src={character.avatar || DEFAULT_AVATAR} alt="" />
              <AvatarFallback>{character.name.slice(0, 2)}</AvatarFallback>
            </Avatar>
          </button>
        </AvatarMenu>
        <div className="min-w-0 flex-1 pl-1">
          {character.isGroup ? (
            <button
              type="button"
              onClick={() => openCard(character.id)}
              aria-label={t('dir.title.open', { name: character.name })}
              data-testid="chat-title-group"
              className="-ml-1 flex max-w-full items-center gap-0.5 rounded-md pl-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <MarqueeText className="min-w-0 flex-1 font-heading text-[15px] leading-tight" style={{ color: readableNameColor(character.colors.name) }}>
                {character.name}
              </MarqueeText>
              <CaretRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          ) : (
            <MarqueeText className="font-heading text-[15px] leading-tight" style={{ color: readableNameColor(character.colors.name) }}>
              {chatNameOf(character, settings.nicknameMacroOnly)}
            </MarqueeText>
          )}
          <ChatTitlePhone chats={charChats} chat={chat} onOpen={openChat} onRename={() => setRenameOpen(true)} className={cn('min-h-5 after:-bottom-1', !character.isGroup && 'after:-top-5')} />
        </div>
        {requestSize.level === 'over' && <RequestSizeButton rs={requestSize} compact />}
        <WorldStatusButton phone chatId={chat.id} onClick={() => { closeDrawer(); setWorldOpen(true) }} />
        <Button variant="outline" className="h-10 shrink-0 gap-1.5 px-3" onClick={() => { closeDrawer(); setMenuOpen(true) }} aria-haspopup="dialog">
          <List className="size-4.5" aria-hidden="true" /> {t('chat.header.menu')}
        </Button>
      </nav>
      </div>

      {/* "Chat info" for the phone menu; the header's own window is opened by the header */}
      <ChatDetailsButton {...details} dialogOpen={detailsOpen} onOpenChange={setDetailsOpen} />
      <RenameChatDialog chat={chat} open={renameOpen} onOpenChange={setRenameOpen} />
      <DeleteChatDialog chatId={chat.id} open={removeOpen} onOpenChange={setRemoveOpen} />
      {/* what the chat carries into the prompt besides the history (#107): the panel behind the header's "~N tok" button and the phone menu's row */}
      <RequestSizeDialog rs={requestSize} />
      {/* the World's backgrounds for this chat, drawing tools unfolded: the same panel as World > Backgrounds */}
      <Dialog open={backgroundsOpen} onOpenChange={(o, d) => { if (!o && guideTarget(d?.event)) return; setBackgroundsOpen(o) }}>
        <DialogContent data-testid="chat-backgrounds-popup" className="max-h-[calc(var(--vvh,100dvh)-1rem)] max-w-[calc(100vw-1rem)] overflow-y-auto sm:max-w-3xl" aria-describedby={undefined}>
          <DialogTitle className="pr-10">{t('world.tab.backgrounds')}</DialogTitle>
          <WorldBackgrounds key={chat.id} openBulk wref={{ chatId: chat.id }} worldName={chat.title} />
        </DialogContent>
      </Dialog>
      <CarriesPanel chatId={chat.id} state={carries} onOpenNote={() => setNotesOpen(true)} onOpenFired={() => { setFiredTab('chron'); setLoreOpen(true) }} />

      <Sheet open={menuOpen} onOpenChange={(o, d) => { if (!o && guideTarget(d?.event)) return; setMenuOpen(o) }}>
        <SheetContent data-guide="chat.menu" side="right" className="w-[min(320px,88vw)] gap-0 p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>{t('chat.menu.title')}</SheetTitle>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
            <div data-guide="chat.switch" className="border-b border-border p-3 pr-12">
              <ChatQuickSwitch chatId={chat.id} variant="rows" onNavigate={() => setMenuOpen(false)} />
            </div>
            <div className="flex flex-col p-2">
              <p className="px-3 pt-1 pb-1 text-[11px] uppercase tracking-wider text-muted-foreground">{t('chat.header.story')}</p>
              {/* the header's "World" chip already opens a World DM that is on: no second button for it here */}
              <ChatToolTiles state={toolState} on={toolHandlers} closeMenu={() => setMenuOpen(false)} hideWorld={!!toolState.world} />
              <p className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wider text-muted-foreground">{t('chat.menu.thisChat')}</p>
              <div className="grid grid-cols-2 gap-1.5 px-1">
                <BackstagePhoneBlock character={character} preset={chatPreset} closeMenu={() => setMenuOpen(false)} />
                {phoneGroups.map((g) => <MenuTile key={g.id} {...g.tile} guide={g.id === 'story' ? 'menu.tools' : g.id === 'manage' ? 'menu.manage' : undefined} />)}
                <MenuTile testId="phone-find" tone="slate" icon={<MagnifyingGlass />} title={t('chat.menu.find')} onSelect={() => { setMenuOpen(false); setFindOpen(true) }} />
                <MenuTile testId="phone-request" tone={requestSize.level === 'over' ? 'orange' : 'amber'} icon={<Gauge />} title={t('req.label')}
                  value={requestSize.tokens > 0 ? `${shortTokens(requestSize.tokens)}${requestSize.level === 'over' ? ` (${t('req.over')})` : ''}` : undefined}
                  onSelect={() => { setMenuOpen(false); requestSize.setOpen(true) }} />
                <MenuTile testId="phone-details" tone="sky" icon={<Info />} title={t('details.open')} onSelect={() => { setMenuOpen(false); setDetailsOpen(true) }} />
              </div>
            </div>
            <div className="mt-auto border-t border-border p-2">
              <p className="px-1 pt-1 pb-1.5 text-caption uppercase tracking-wider text-muted-foreground">{t('chat.menu.goTo')}</p>
              <div className="grid grid-cols-3 gap-1">
                {CHAT_MENU_TILES.map((item) => (
                  <button
                    key={itemId(item)}
                    type="button"
                    data-guide={`menu.go.${itemId(item)}`}
                    onClick={() => { setMenuOpen(false); prepareItem(item, canvasBoard, worldTop); setView(item.key) }}
                    className="flex h-14 flex-col items-center justify-center gap-1 rounded-md text-caption text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    <item.icon className={cn('size-4.5', RAIL_HUES[item.hue])} aria-hidden="true" />
                    {t(item.labelKey)}
                  </button>
                ))}
                {/* the help list is reachable from a chat too: the phone tab bar is hidden here */}
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); useApp.getState().setGuideHelpOpen(true) }}
                  className="flex h-14 flex-col items-center justify-center gap-1 rounded-md text-caption text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <Question className={cn('size-4.5', RAIL_HUES.zinc)} aria-hidden="true" />
                  {t('guide.help')}
                </button>
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* relationship dashboard, below 1024 px: one bar that opens a bottom sheet */}
      <DashPhoneMount chatId={chat.id} />

      {/* the bars the chat's agents draw above the log */}
      <AgentBars chatId={chat.id} />

      {/* Find bar */}
      {findOpen && (
        <div className="relative z-10 flex items-center gap-2 border-b border-border bg-card px-3 py-1.5">
          <MagnifyingGlass className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <Input
            autoFocus
            value={findQuery}
            onChange={(e) => { setFindQuery(e.target.value); setFindIndex(0) }}
            placeholder="Find in chat…"
            className="h-7 max-w-xs text-sm"
            aria-label="Find in chat"
            onKeyDown={(e) => {
              if (e.key === 'Enter') setFindIndex((i) => (i + (e.shiftKey ? -1 : 1) + matches.length) % Math.max(1, matches.length))
              if (e.key === 'Escape') setFindOpen(false)
            }}
          />
          <span className="text-xs text-muted-foreground">
            {matches.length > 0 ? `${findIndex + 1}/${matches.length}` : findQuery ? '0 matches' : ''}
          </span>
          <Button variant="ghost" size="icon-sm" aria-label="Previous match" onClick={() => setFindIndex((i) => (i - 1 + matches.length) % Math.max(1, matches.length))}>
            <CaretUp aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Next match" onClick={() => setFindIndex((i) => (i + 1) % Math.max(1, matches.length))}>
            <CaretDown aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Close find" onClick={() => setFindOpen(false)}>
            <X aria-hidden="true" />
          </Button>
        </div>
      )}

      {/* per-character CSS — mounted only while this character's chat is open,
          scoped to this character's own message rows so a card cannot restyle
          the user's messages or the surrounding app chrome */}
      {character.css?.trim() ? <style dangerouslySetInnerHTML={{ __html: scopeCss(character.css, `[data-char-id="${cssAttrValue(character.id)}"]`) }} /> : null}
      {/* this chat's own CSS, after the character's: scoped to this chat's view, so it cannot restyle the app around it */}
      {(cssDraft ?? chat.css ?? '').trim() ? <style data-chat-css dangerouslySetInnerHTML={{ __html: scopeChatCss(cssDraft ?? chat.css ?? '', `[data-chat-id="${cssAttrValue(chat.id)}"]`) }} /> : null}

      {isArchived(chat) && <ArchivedBanner chat={chat} />}

      {/* Group member bar */}
      {character.isGroup && <GroupBars chat={chat} group={character} />}

      {/* log + composer in one column, the relationship dashboard strip beside both (≥ 1024 px) */}
      <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
      {/* `data-chat-log` lets the composer scroll-compensate this pane as the
          textarea grows upward, so the message you're reading stays put. */}
      <div ref={scrollRef} data-chat-log data-pinned="true" onScroll={onScroll} className="relative z-10 mb-[var(--stage-reserve,0px)] min-h-0 flex-1 overflow-y-auto overflow-x-clip overscroll-contain [overflow-anchor:none] [-webkit-overflow-scrolling:touch]" style={{ fontSize: `${settings.fontScale}%` }}>
        <div
          className={cn('chat-column flex flex-col gap-1 py-3', look === 'stage' ? 'look-stage px-3 sm:px-6 lg:px-8' : 'px-2 sm:px-4')}
          data-no-av={settings.hideAvatars ? '' : undefined}
          style={{
            // the ornament images, as CSS masks (a root url(/...) in the stylesheet breaks under a base path)
            '--orn-url': `url("${import.meta.env.BASE_URL}divider-mute.svg")`,
            '--stitch-a-url': `url("${import.meta.env.BASE_URL}ornament-stitch-a.svg")`,
            '--stitch-b-url': `url("${import.meta.env.BASE_URL}ornament-stitch-b.svg")`,
            ...(swipeFx ? {
              '--swipe-out-x': `${swipeFx.dir * swipeFx.range}px`,
              '--swipe-in-x': `${-swipeFx.dir * swipeFx.range}px`,
              '--swipe-dur': `${swipeFx.dur}ms`,
            } : {}),
          } as React.CSSProperties}
        >
          {(startIdx > 0 || hasOlder(chat)) && (
            <button
              type="button"
              data-testid="load-earlier"
              onClick={() => {
                if (startIdx > 0) { keepPlace(); setVisibleCount((c) => c + pageSize); return }
                // the held messages are all shown: the page before them comes from the server
                void loadEarlierMessages(chat.id).then((ok) => { if (ok) { keepPlace(); setVisibleCount((c) => c + pageSize) } })
              }}
              className="mx-auto mb-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              Load earlier messages ({base + startIdx} earlier)
            </button>
          )}
          {chat.messages.slice(startIdx).map((msg, sliceIdx) => {
            const i = startIdx + sliceIdx
            const prev = i > 0 ? chat.messages[i - 1] : null
            const showDay = settings.dayDividers && (!prev || new Date(prev.timestamp).toDateString() !== new Date(msg.timestamp).toDateString())
            return (
              <div key={msg.id} className="contents">
                {showDay && (
                  <div className="my-3 flex items-center gap-3" aria-hidden="true">
                    <div className="h-px flex-1 bg-border" />
                    <span className="text-caption font-medium uppercase tracking-wider text-muted-foreground">
                      {formatDay(msg.timestamp)}
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>
                )}
                {look === 'stage' && !deleteMode && <SceneBefore messageKey={`${msg.id}#${msg.activeSwipe}`} />}
                {cutoffIndex >= 0 && i === cutoffIndex + 1 && i > 0 && (
                  <div className="my-3 flex items-center gap-3">
                    <div className="h-px flex-1 bg-destructive/40" />
                    <span className="rounded-full border border-destructive/40 px-2.5 py-0.5 text-caption font-medium uppercase tracking-wider text-destructive">
                      {lost ? t('chat.lostAbove', { n: lost.count }) : t('chat.forgottenAbove')}
                    </span>
                    <div className="h-px flex-1 bg-destructive/40" />
                  </div>
                )}
                {i === summaryCutIndex + 1 && i > 0 && (
                  <div className="my-3 flex items-center gap-3">
                    <div className="h-px flex-1 bg-border" />
                    <span className="rounded-full border border-border px-2.5 py-0.5 text-caption font-medium uppercase tracking-wider text-muted-foreground">
                      {lost?.count ? t('lit.olderInRecordBut', { n: lost.count }) : t('lit.olderInRecord')}
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>
                )}
                {deleteMode ? (
                  // Delete mode: the whole row is a target so tapping anywhere
                  // sets the cutoff (message actions are suppressed while
                  // selecting). Everything from the cutoff down reads as doomed.
                  (() => {
                    const doomed = cutoffIdx >= 0 && i >= cutoffIdx
                    const isCutoff = i === cutoffIdx
                    return (
                      // The row handles the tap itself: a label's default
                      // forwards the click to its checkbox, which takes focus
                      // and the browser scrolls it (the top of the message)
                      // into view. Selecting must leave the reader in place.
                      <label
                        onClick={(e) => { e.preventDefault(); toggleSelected(msg.id) }}
                        className={cn(
                          'flex cursor-pointer items-start gap-2 px-1 py-0.5 transition-colors',
                          doomed
                            ? 'bg-destructive/10 ring-1 ring-destructive/40'
                            : 'rounded-lg hover:bg-accent/40',
                          // The run of doomed rows reads as one block: only the
                          // first gets a top radius, only the last a bottom one.
                          doomed && (isCutoff ? 'rounded-t-lg' : 'rounded-none'),
                          doomed && i === chat.messages.length - 1 && 'rounded-b-lg',
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={doomed}
                          readOnly
                          className="mt-3 size-4 shrink-0 accent-[var(--destructive)]"
                          aria-label={
                            isCutoff
                              ? `Message ${base + i + 1} is the delete cutoff, clear selection`
                              : `Delete message ${base + i + 1} and everything below it`
                          }
                        />
                        <div className="pointer-events-none min-w-0 flex-1 opacity-95">
                          <MessageRow chat={chat} message={msg} index={i} character={character} isLast={false} />
                        </div>
                      </label>
                    )
                  })()
                ) : (
                  <MessageRow
                    chat={chat}
                    message={msg}
                    index={i}
                    character={character}
                    isLast={i === lastReplyIndex}
                    summarized={i <= summaryCutIndex}
                    slidePhase={swipeFx && i >= swipeFx.index ? swipeFx.phase : null}
                    onSwipeFx={onSwipeFx}
                  />
                )}
                {!deleteMode && notesAfter.get(msg.id)?.map((n) => <PresetNoteLine key={n.id} note={n} />)}
                {!deleteMode && <AgentNotes chatId={chat.id} message={msg} last={i === chat.messages.length - 1} />}
                {!deleteMode && <DiceNote chatId={chat.id} message={msg} index={base + i} before={[chat.messages[i - 1]?.id ?? '', chat.messages[i - 2]?.id ?? '']} />}
                {!deleteMode && <DirectionNote chatId={chat.id} message={msg} />}
                {!deleteMode && <LeakNote chatId={chat.id} message={msg} last={i === chat.messages.length - 1} />}
                {base + i === 0 && !deleteMode && !msg.edited && <OpeningHint chatId={chat.id} opening={carries.mine?.carries?.opening} />}
                {i === chat.messages.length - 1 && !deleteMode && <DashLiveLine chatId={chat.id} />}
              </div>
            )
          })}
        </div>
      </div>

      {!deleteMode && !isArchived(chat) && <AgentBlock chatId={chat.id} />}
      {!deleteMode && !isArchived(chat) && <AgentChoices chatId={chat.id} msgKey={lastAgentKey} />}
      {!deleteMode && !windowKnown && defaultModel && <WindowUnknownNote model={defaultModel} assumed={UNKNOWN_WINDOW} />}
      {/* Composer — replaced by the bulk bar while selecting messages. */}
      <div className="relative z-10">
        {!deleteMode && !isArchived(chat) && <AgentFloat chatId={chat.id} msgKey={lastAgentKey} />}
        {!deleteMode && !isArchived(chat) && <DiceToss chatId={chat.id} active={isStreaming} />}
        {/* While selecting, `chat-column` keeps the bulk bar inset to the
            message column so it lines up with the composer it replaces. */}
        {isArchived(chat) ? (
          <ArchivedFooter chat={chat} />
        ) : deleteMode ? (
          <div className="chat-column mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
            <span className="text-sm font-medium">
              {selectedIds.length === 0
                ? 'Pick where to cut'
                : `${selectedIds.length} message${selectedIds.length === 1 ? '' : 's'} from here down`}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                if (cutoffIdx === 0 && !hasOlder(chat)) { setCutoffId(null); return }
                // all of it: a chat held by its newest messages loads the rest first
                if (hasOlder(chat)) await ensureChatMessages(chat.id, { whole: true })
                setCutoffId(useApp.getState().chats.find((c) => c.id === chat.id)?.messages[0]?.id ?? null)
              }}
              disabled={chat.messages.length === 0}
            >
              {cutoffIdx === 0 ? 'Clear' : 'Select all'}
            </Button>
            <div className="ml-auto flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setDeleteMode(false)}>Cancel</Button>
              <Button
                size="sm"
                disabled={selectedIds.length === 0}
                onClick={() => {
                  keepPlace(new Set(selectedIds))
                  deleteMessages(chat.id, selectedIds)
                  setDeleteMode(false)
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                <Trash className="size-4" aria-hidden="true" />
                Delete{selectedIds.length > 0 ? ` ${selectedIds.length}` : ''}
              </Button>
            </div>
          </div>
        ) : (
          <>
            {character.isGroup && <GroupPicker chat={chat} group={character} />}
            <Composer chatId={chat.id} />
          </>
        )}
      </div>
      </div>
      <DashStripMount chatId={chat.id} />
      </div>

      <ArchiveDialog ids={archiveOpen ? [chat.id] : null} onClose={() => setArchiveOpen(false)} />

      {chat.characterId && (
        <ManageChatsDialog open={manageOpen} onOpenChange={setManageOpen} characterId={chat.characterId} currentChatId={chat.id} />
      )}
      <Dialog open={portraitOpen} onOpenChange={setPortraitOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{character.name}</DialogTitle>
          </DialogHeader>
          <img src={character.avatar || DEFAULT_AVATAR} alt={character.name} className="max-h-[75dvh] w-full rounded-md object-contain" />
        </DialogContent>
      </Dialog>

      {/* Author's note sheet */}
      <Dialog open={notesOpen} onOpenChange={setNotesOpen}>
        <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="p-4 pr-12">
            <DialogTitle>{"Author's note"}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="an-text">Note ({estimateTokens(chat.authorNote.text)} tokens)</FieldLabel>
                <Textarea
                  id="an-text"
                  rows={5}
                  value={chat.authorNote.text}
                  onChange={(e) => updateChat(chat.id, { authorNote: { ...chat.authorNote, text: e.target.value } })}
                  placeholder="Steer the narrative from behind the curtain…"
                />
              </Field>
              <Field>
                <FieldLabel>Position</FieldLabel>
                <Select
                  value={chat.authorNote.position}
                  onValueChange={(v) => v && updateChat(chat.id, { authorNote: { ...chat.authorNote, position: v as never } })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="before-system">Before system prompt</SelectItem>
                      <SelectItem value="after-system">After system prompt</SelectItem>
                      <SelectItem value="in-chat">In-chat @ depth</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              {chat.authorNote.position === 'in-chat' && (
                <>
                  <Field>
                    <FieldLabel>Depth: {chat.authorNote.depth}</FieldLabel>
                    <Slider
                      value={[chat.authorNote.depth]}
                      min={0}
                      max={20}
                      step={1}
                      onValueChange={(v) => updateChat(chat.id, { authorNote: { ...chat.authorNote, depth: (Array.isArray(v) ? v[0] : (v as number)) } })}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Injected {chat.authorNote.depth} message{chat.authorNote.depth === 1 ? '' : 's'} from the end of the chat.
                    </p>
                  </Field>
                  <Field>
                    <FieldLabel>Role</FieldLabel>
                    <Select
                      value={chat.authorNote.role}
                      onValueChange={(v) => v && updateChat(chat.id, { authorNote: { ...chat.authorNote, role: v as never } })}
                    >
                      <SelectTrigger aria-label="Author's note role"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="system">System</SelectItem>
                          <SelectItem value="user">User</SelectItem>
                          <SelectItem value="assistant">Assistant</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                </>
              )}
              <Field>
                <FieldLabel>Insertion frequency (every N messages): {chat.authorNote.frequency}</FieldLabel>
                <Slider
                  value={[chat.authorNote.frequency]}
                  min={1}
                  max={10}
                  step={1}
                  onValueChange={(v) => updateChat(chat.id, { authorNote: { ...chat.authorNote, frequency: (Array.isArray(v) ? v[0] : (v as number)) } })}
                />
              </Field>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>
                  Include in World Info scan
                  <span className="block text-[11px] text-muted-foreground">Let the note text trigger lorebook entries.</span>
                </span>
                <Switch
                  checked={chat.authorNote.includeInWIScan}
                  onCheckedChange={(v) => updateChat(chat.id, { authorNote: { ...chat.authorNote, includeInWIScan: v } })}
                  aria-label="Include author's note in World Info scan"
                />
              </label>
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                <p className="text-sm font-medium">Card variants for this chat</p>
                <FieldVariantPicker chat={chat} character={character} />
              </div>
              <Field>
                <FieldLabel htmlFor="an-char">Depth prompt of the card: {character.name}</FieldLabel>
                <Textarea
                  id="an-char"
                  rows={3}
                  value={character.depthPrompt.text}
                  onChange={(e) => updateCharacter(character.id, { depthPrompt: { ...character.depthPrompt, text: e.target.value } })}
                  placeholder="A standing note placed inside the history, e.g. a speech habit to keep…"
                />
                <p className="text-[11px] text-muted-foreground">Saved in the card and exported with it (the same field as Advanced &gt; Depth prompt in the card editor), so it applies to every chat of this card. For this chat only, use the note above.</p>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-muted-foreground">@ depth</span>
                  <Input
                    type="number"
                    min={0}
                    max={20}
                    value={character.depthPrompt.depth}
                    onChange={(e) => updateCharacter(character.id, { depthPrompt: { ...character.depthPrompt, depth: Number(e.target.value) || 0 } })}
                    className="h-7 w-16"
                    aria-label="Character note depth"
                  />
                  <Select
                    value={character.depthPrompt.role}
                    onValueChange={(v) => v && updateCharacter(character.id, { depthPrompt: { ...character.depthPrompt, role: v as never } })}
                  >
                    <SelectTrigger className="h-7 w-32" aria-label="Character note role"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="system">System</SelectItem>
                        <SelectItem value="user">User</SelectItem>
                        <SelectItem value="assistant">Assistant</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </Field>
            </FieldGroup>
          </div>
        </DialogContent>
      </Dialog>

      {/* What fired (#253): the last reply's prompt and the whole chat, by source */}
      <FiredPanel
        chatId={chat?.id ?? null}
        title={chat?.title ?? ''}
        open={loreOpen}
        onOpenChange={setLoreOpen}
        wantTab={firedTab}
        onOpenCarries={() => carries.setOpen(true)}
      />

      {/* Branch tree */}
      <Sheet open={branchesOpen} onOpenChange={setBranchesOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Branch tree</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-1 px-4 pb-4">
            <div className="rounded-md border border-primary/60 bg-accent p-2.5 text-sm">
              <span className="font-medium">{chat.title}</span>
              <Badge variant="secondary" className="ml-2">current</Badge>
              <p className="text-xs text-muted-foreground">{messageTotal(chat)} messages</p>
            </div>
            {/* the current chat's branch neighborhood: its forks, its sibling
                branches (same fork point), and the chat it forked from */}
            {charChats
              .filter((c) =>
                c.parentChatId === chat.id ||
                (!!chat.parentChatId && (c.id === chat.parentChatId || (c.parentChatId === chat.parentChatId && c.id !== chat.id))),
              )
              .slice(0, 12)
              .map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => { openChat(c.id); setBranchesOpen(false) }}
                className={cn(
                  'flex items-center gap-2 rounded-md border border-border p-2.5 text-left text-sm hover:bg-accent',
                  c.parentChatId && 'ml-6',
                )}
              >
                {c.parentChatId && <GitBranch className="size-3.5 text-muted-foreground" aria-hidden="true" />}
                <span className="min-w-0 flex-1 truncate">{c.title}</span>
                <span className="text-xs text-muted-foreground">{messageTotal(c)} msgs</span>
              </button>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      {/* Bookmarks */}
      <Dialog open={bookmarksOpen} onOpenChange={setBookmarksOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Bookmarks</DialogTitle>
          </DialogHeader>
          {chat.messages.filter((m) => m.bookmarked).length === 0 ? (
            <p className="text-sm text-muted-foreground">No bookmarks yet. Use the bookmark action on any message.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {chat.messages.filter((m) => m.bookmarked).map((m) => (
                <li key={m.id} className="rounded-md border border-border p-2.5">
                  <p className="text-sm font-medium">{m.bookmarkLabel ?? 'Bookmark'}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{cleanPreview(m.swipes[m.activeSwipe]?.content ?? '')}</p>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <ChatCssSheet open={cssOpen} onOpenChange={setCssOpen} saved={chat.css ?? ''} onDraft={setCssDraft} onSave={(css) => updateChat(chat.id, { css })} />
      <VoiceColorsDialog chatId={chat.id} cardColor={!!character.colors?.dialogue} open={voicesOpen} onOpenChange={setVoicesOpen} />

      {/* Display settings */}
      <Sheet open={displayOpen} onOpenChange={setDisplayOpen}>
        <SheetContent side="right" className="w-full sm:max-w-sm">
          <SheetHeader>
            <SheetTitle>Chat display</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-2 px-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">Chat background</p>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => bgFileRef.current?.click()}
              >
                <ImageSquare className="size-3.5" aria-hidden="true" />
                Upload
              </Button>
            </div>
            <input
              ref={bgFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                // stored once as WebP in the asset store; the library keeps only the URL
                try {
                  const base = file.name.replace(/\.[^.]+$/, '')
                  const r = await storeBackground(file, base)
                  const id = addBackground(uniqueName(base, backgrounds.map((b) => b.name)), r.url)
                  updateChat(chat.id, { backgroundId: id })
                  toast.success(r.converted ? t('bg.tab.saved', { before: formatBytes(r.before), after: formatBytes(r.size) }) : 'Background added to your library')
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : String(err))
                }
              }}
            />
            <div className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2" data-testid="chat-bg-by-scene">
              <span className="min-w-0 text-xs">
                <span className="block font-medium">{t('chat.bg.byScene')}</span>
                <span className="block text-muted-foreground">{t('chat.bg.bySceneHint')}</span>
              </span>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0 text-xs max-md:h-10"
                onClick={() => { setDisplayOpen(false); rememberWorldTab('backgrounds'); useApp.getState().focusWorldChat(chat.id) }}
              >
                {t('chat.bg.byScene.open')}
              </Button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => updateChat(chat.id, { backgroundId: 'none' })}
                className={cn(
                  'flex aspect-video items-center justify-center rounded-md border text-[10px] text-muted-foreground',
                  chat.backgroundId === 'none' ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-muted-foreground',
                )}
              >
                None
              </button>
              {backgrounds.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => updateChat(chat.id, { backgroundId: b.id })}
                  className={cn(
                    'aspect-video overflow-hidden rounded-md border bg-cover bg-center',
                    chat.backgroundId === b.id ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-muted-foreground',
                  )}
                  style={{ backgroundImage: `url(${b.url})` }}
                  aria-label={`Use background ${b.name}`}
                  title={b.name}
                />
              ))}
            </div>
            <div className="border-t pt-3"><AutoBackground chatId={chat.id} compact /></div>
            {bg && (
              <div className="flex items-center gap-2 pt-1">
                <span className="text-xs text-muted-foreground">Fit</span>
                <Select value={bg.fitting} onValueChange={(v) => v && updateBackground(bg.id, { fitting: v as never })}>
                  <SelectTrigger className="h-7 flex-1" aria-label="Background fitting"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="cover">Cover</SelectItem>
                      <SelectItem value="contain">Contain</SelectItem>
                      <SelectItem value="stretch">Stretch</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DisplaySettings />
        </SheetContent>
      </Sheet>

      {/* Litopys record */}
      <ChatRecordSheet chat={chat} open={summaryOpen} onOpenChange={setSummaryOpen} />
      <WorldSheet chatId={chat.id} open={worldOpen} onOpenChange={setWorldOpen} />
      <MeanwhileWindow chatId={chat.id} open={meanwhileOpen} onOpenChange={setMeanwhileOpen} />

      {/* expression sprite for the latest speaker (emotion-detected) */}
      <ExpressionPanel chat={chat} />

      {/* the map of the chat's places (a chip until opened; only when the World book has places) */}
      <PlaceMap chat={chat} />

      {/* Convert solo chat to group */}
      {!character.isGroup && (
        <ConvertToGroupDialog chat={chat} character={character} open={convertOpen} onOpenChange={setConvertOpen} />
      )}
    </div>
    </DashProvider>
  )
}

function formatDay(ts: number) {
  const d = new Date(ts)
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() !== today.getFullYear() ? 'numeric' : undefined })
}

function HeaderIcon({ label, onClick, tone, children }: { label: string; onClick: () => void; tone?: ToneName; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button variant="ghost" size="icon-sm" onClick={onClick} aria-label={label} className={tone ? headerTint(tone) : undefined}>
            {children}
          </Button>
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function DisplaySettings() {
  const settings = useApp((s) => s.settings)
  const updateSettings = useApp((s) => s.updateSettings)
  const setSettingsSection = useApp((s) => s.setSettingsSection)
  return (
    <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-4">
      <FieldGroup>
        <Field>
          <FieldLabel>Chat width</FieldLabel>
          <Select value={settings.chatWidth} onValueChange={(v) => v && updateSettings({ chatWidth: v as never })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="full">Full</SelectItem>
                <SelectItem value="comfortable">Comfortable</SelectItem>
                <SelectItem value="compact">Compact</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel>Font scale: {settings.fontScale}%</FieldLabel>
          <Slider value={[settings.fontScale]} min={75} max={150} step={5} onValueChange={(v) => updateSettings({ fontScale: (Array.isArray(v) ? v[0] : (v as number)) })} />
        </Field>
        <Field>
          <FieldLabel>Background opacity: {settings.backgroundOpacity}%</FieldLabel>
          <Slider value={[settings.backgroundOpacity]} min={0} max={100} step={2} onValueChange={(v) => updateSettings({ backgroundOpacity: (Array.isArray(v) ? v[0] : (v as number)) })} />
        </Field>
        <Field>
          <FieldLabel>Show replies</FieldLabel>
          <Select value={settings.replyDisplay ?? 'live'} onValueChange={(v) => v && updateSettings({ replyDisplay: v as 'live' | 'whole' })}>
            <SelectTrigger className="w-full" aria-label="Show replies">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="live">As the model writes them</SelectItem>
              <SelectItem value="whole">When they are finished</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel>Streaming FPS: {settings.streamingFps}</FieldLabel>
          <Slider value={[settings.streamingFps]} min={5} max={60} step={5} onValueChange={(v) => updateSettings({ streamingFps: (Array.isArray(v) ? v[0] : (v as number)) })} />
        </Field>
      </FieldGroup>
      <Button variant="outline" size="sm" onClick={() => setSettingsSection('appearance')}>
        Open full appearance settings
      </Button>
    </div>
  )
}
