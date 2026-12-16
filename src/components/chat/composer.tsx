
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { PaperPlaneRight, Square, ArrowsClockwise, CaretDoubleRight, User, Paperclip, X, FileText, Plus, Image as ImageIcon, Lightning, ArrowsOut, MagicWand, CircleNotch, ChatTeardropText, Sparkle, Translate, FilmSlate, Clock } from '@phosphor-icons/react'
import { Button } from "@/components/ui/button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuSub, DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from "@/components/ui/dropdown-menu"
import { QuickReplyBar } from "@/components/chat/qr-bar"
import { StoryNudgeButton, StoryNudgeChip } from "@/components/chat/story-nudge"
import { PovSubmenu } from "@/components/chat/pov-menu"
import { useDashMaybe } from "@/components/dashboard/dash-context"
import { ExpandedEditor } from "@/components/chat/expanded-editor"
import { ImageGenDialog, type ImageGenStart } from "@/components/chat/image-gen-dialog"
import { GalleryDialog } from "@/components/chat/gallery-dialog"
import { IMAGE_MODES, buildImagePrompt, describeForImage, generateImage, parseImagineArg, resolvePromptStyle } from "@/lib/image-gen"
import {
  AutocompletePopup, detectTrigger, fuzzy, getSlashCommands, MACROS,
  type AcItem, type Trigger,
} from "@/components/chat/composer-autocomplete"
import { useT } from '@/hooks/use-t'
import { RegenerateHintDialog } from '@/components/chat/regenerate-hint-dialog'
import { TimeSkipDialog } from '@/components/chat/time-skip-dialog'
import { useApp } from "@/lib/store"
import { useFinePointer, useLastPointer, useTouchUi } from "@/hooks/use-touch-ui"
import { uid } from "@/lib/tokens"
import { splitDirections } from "@/lib/stage-directions"
import { fileToRawDataUrl, j, storeAttachmentAsset } from "@/lib/engine"
import { COMPOSER_INSERT } from "@/lib/agents"
import { cn } from "@/lib/utils"
import type { ID, Message, QuickReply } from "@/lib/types"
import { toast } from "sonner"
import { useGuidePlace } from '@/components/guide/place'
import { DEFAULT_AVATAR } from '../../lib/utils'
import { MAX_DRAFT_ATTACHMENTS, discardDraft, draftKey, fillAction, flushDraft, liveAttachments, readAttachmentDraft, readDraft, saveDraft, unsavedKeys, writeAttachmentDraft } from '@/lib/drafts'

type Attachment = NonNullable<Message["attachments"]>[number]

function ComposerActionItem({ label, hint, icon, onClick, disabled, shortcut, testId }: { label: string; hint: string; icon: ReactNode; onClick: () => void; disabled?: boolean; shortcut?: ReactNode; testId?: string }) {
  const hintId = useId()
  return (
    <DropdownMenuItem aria-label={label} aria-describedby={hintId} data-testid={testId} onClick={onClick} disabled={disabled} className="min-h-11 items-center gap-2 py-1">
      {icon}
      <span className="flex min-w-0 flex-1 flex-col">
        <span>{label}</span>
        <span id={hintId} className="text-[11px] font-normal leading-snug text-muted-foreground">{hint}</span>
      </span>
      {shortcut}
    </DropdownMenuItem>
  )
}

// Unsent text is saved per chat (lib/drafts). Attachments are saved as small
// handles to the engine's asset store (#31); data-URL bytes would blow the
// storage quota, so a file the store refused stays in memory only.

// Touch devices (phones, tablets): Enter inserts a newline — sending is the
// send button, the mobile chat convention; "send on Enter" stays a desktop
// behavior where a hardware Enter key exists. Live-subscribed so DevTools
// device emulation toggled after load switches too, and the last real pointer
// overrules the media queries: a phone whose build advertises a fine pointer
// reports a desktop, but a finger tap says otherwise.

/**
 * Minimal composer: one menu button, the input, one send button.
 * Everything else (regenerate / continue / impersonate / images / persona /
 * quick replies / chat files) lives inside the menu so the row never clutters.
 */
export function Composer({ chatId }: { chatId: ID }) {
  useGuidePlace('chat') // the composer tour starts here
  const touchUi = useTouchUi()
  const finePointer = useFinePointer()
  const lastPointer = useLastPointer()
  const sendMessage = useApp((s) => s.sendMessage)
  const stopStreaming = useApp((s) => s.stopStreaming)
  const regenerate = useApp((s) => s.regenerate)
  const continueReply = useApp((s) => s.continueReply)
  const impersonate = useApp((s) => s.impersonate)
  const polishDraft = useApp((s) => s.polishDraft)
  const addSwipe = useApp((s) => s.addSwipe)
  const sendOnEnter = useApp((s) => s.settings.sendOnEnter)
  const upArrowEditLast = useApp((s) => s.settings.upArrowEditLast)
  // Settings > Chat Behavior: the box is plain text unless the user switches these on
  const spellCheck = useApp((s) => s.settings.spellCheck === true)
  const autoCorrect = useApp((s) => s.settings.autoCorrect === true)
  const chatWidth = useApp((s) => s.settings.chatWidth)
  const pushInputHistory = useApp((s) => s.pushInputHistory)
  const inputHistory = useApp((s) => s.inputHistory)
  const fill = useApp((s) => s.composerDrafts[chatId])
  const dropComposerDraft = useApp((s) => s.dropComposerDraft)
  const qrSets = useApp((s) => s.qrSets)
  const characters = useApp((s) => s.characters)
  const setHelpOpen = useApp((s) => s.setHelpOpen)
  const imageGen = useApp((s) => s.settings.imageGen)
  const postPicture = useApp((s) => s.postPicture)
  const chatModel = useApp((s) => s.modelFor(chatId))
  const t = useT()
  const chat = useApp((s) => s.chats.find((c) => c.id === chatId))
  const characterId = chat?.characterId ?? null
  const character = characters.find((c) => c.id === characterId)
  const isGroup = !!character?.isGroup

  const [draft, setDraft] = useState(() => ({ chatId, text: readDraft(chatId) }))
  const value = draft.chatId === chatId ? draft.text : readDraft(chatId)
  const setValue = useCallback((text: string) => {
    saveDraft(chatId, text) // after a pause, not on every key (#418)
    setDraft({ chatId, text })
  }, [chatId])
  // leaving the box or the chat writes what is waiting
  useEffect(() => () => flushDraft(), [chatId])
  const valueRef = useRef(value)
  valueRef.current = value
  const [historyIdx, setHistoryIdx] = useState(-1)
  const [expandOpen, setExpandOpen] = useState(false)
  const [hintOpen, setHintOpen] = useState(false)
  const [timeSkipOpen, setTimeSkipOpen] = useState(false)
  // a hint regenerates the newest reply, so there must be one
  const hasReply = !!chat?.messages.some((m) => m.role === 'assistant' && !m.picture)
  const [qrOpen, setQrOpen] = useState(false)
  const [attached, setAttached] = useState<{ chatId: ID; list: Attachment[] }>(() => ({ chatId, list: readAttachmentDraft(chatId) }))
  const attachments = attached.chatId === chatId ? attached.list : readAttachmentDraft(chatId)
  const setAttachments = useCallback((change: (prev: Attachment[]) => Attachment[]) => {
    setAttached((cur) => {
      const list = change(cur.chatId === chatId ? cur.list : readAttachmentDraft(chatId))
      writeAttachmentDraft(chatId, list)
      return { chatId, list }
    })
  }, [chatId])
  // a saved handle whose asset the engine no longer has is dropped
  useEffect(() => {
    const saved = readAttachmentDraft(chatId)
    if (!saved.length) return
    let live = true
    void liveAttachments(saved).then((ok) => {
      if (!live || ok.length === saved.length) return
      const kept = new Set(ok.map((a) => a.id))
      setAttachments((prev) => prev.filter((a) => kept.has(a.id) || !saved.some((x) => x.id === a.id)))
      toast(t('composer.attachmentGone'))
    })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId])
  const [acIndex, setAcIndex] = useState(0)
  const [acDismissed, setAcDismissed] = useState(false)
  const [imgOpen, setImgOpen] = useState(false)
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [imgStart, setImgStart] = useState<ImageGenStart>({ mode: 'scene' })
  const [imgBusy, setImgBusy] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  // an agent panel's button puts its text in the box; the user decides whether to send it
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ chatId: string; text: string }>).detail
      if (!d || d.chatId !== chatId || !d.text) return
      const cur = valueRef.current
      setValue(cur.trim() ? `${cur.replace(/\s+$/, '')}\n${d.text}` : d.text)
      textareaRef.current?.focus()
    }
    window.addEventListener(COMPOSER_INSERT, on)
    return () => window.removeEventListener(COMPOSER_INSERT, on)
  }, [chatId, setValue])
  // A draft that wrapped gets the whole row and the buttons move under it:
  // beside it they left about four words per line on a phone and empty
  // columns down both sides on desktop (GitHub #20).
  // It goes back only when the box is empty: the wider box would fit the text
  // on fewer lines and flip the layout back and forth while typing.
  const [wide, setWide] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const imageRef = useRef<HTMLInputElement>(null)

  const isStreaming = useApp((s) => s.streaming?.chatId === chatId)
  // An empty box sends too (it becomes a bare continue turn), so
  // the send button stays live even with nothing typed.
  const canSend = !isStreaming
  const dashCtx = useDashMaybe()
  const nudgeArmed = !!(dashCtx?.view?.nudge ?? dashCtx?.data?.nudge)

  /**
   * Auto-fit: collapse to 1px so `scrollHeight`
   * reports the true content height, then grow to exactly that, capped at 50dvh
   * by CSS. The chat log is scroll-compensated by the same delta the box grew,
   * so the message you were reading never slides behind the composer
   * (user: "when it expands up it has to move the chat up with it").
   */
  const autoFit = () => {
    const el = textareaRef.current
    if (!el) return
    const before = el.offsetHeight
    el.style.height = '1px'
    el.style.height = `${el.scrollHeight}px`
    const after = el.offsetHeight
    if (!el.value) setWide(false)
    else if (after > 44) setWide(true)
    // Most keystrokes do not change the box height at all; when nothing moved
    // there is nothing to compensate, and the chat log is never measured.
    if (after === before) return
    // The log's own content height is unchanged — only its viewport grew or
    // shrank — so shifting the scroll by the same delta keeps the line you
    // were reading in place instead of sliding it behind the composer.
    const log = document.querySelector<HTMLElement>('[data-chat-log]')
    if (log) log.scrollTop += after - before
  }

  // Re-fit whenever the text changes from anywhere (typing, drafts, slash
  // insertions, quick replies, clearing after send). Layout effect, not a
  // passive one: resizing after paint shows a frame at the old height.
  useLayoutEffect(autoFit, [value, wide])

  // Text waiting for this chat: a "Write for me" result, or a message that was
  // not sent. It goes in only while the draft still reads what it read when the
  // request started; text typed since is never overwritten, the fill is offered
  // instead (GitHub #29, #30). A replaced draft is kept for one Undo.
  useEffect(() => {
    if (!fill) return
    dropComposerDraft(chatId, fill.id)
    const now = readDraft(chatId)
    const put = () => {
      const before = readDraft(chatId)
      setValue(fill.text)
      if (fill.attachments?.length) setAttachments((prev) => [...prev, ...fill.attachments!])
      textareaRef.current?.focus()
      if (before.trim() && before !== fill.text) {
        toast(t('composer.draftReplaced'), { action: { label: t('composer.undo'), onClick: () => setValue(before) } })
      }
    }
    if (fillAction(fill.base, now) === 'put') {
      put()
      if (fill.kind === 'unsent') toast(t('composer.unsentBack'))
    } else {
      toast(t(fill.kind === 'unsent' ? 'composer.unsentOffer' : fill.kind === 'polish' ? 'composer.polishOffer' : fill.kind === 'letter' ? 'composer.letterOffer' : 'composer.writeForMeOffer'), {
        duration: 20000,
        action: { label: t('composer.putIn'), onClick: put },
      })
    }
  }, [fill, chatId, dropComposerDraft, setValue, t])
  const writeForMe = () => {
    void impersonate(chatId)
  }
  const canPolish = !!value.trim()
  // Translate what is typed, in place, into the language the model reads (Settings, Translation: "Model language").
  // The original comes back with Undo; a draft that changed while the request ran is left alone.
  const translation = useApp((s) => s.settings.translation)
  const [translating, setTranslating] = useState(false)
  const translateDraft = async () => {
    const original = value
    if (!original.trim() || translating) return
    setTranslating(true)
    try {
      const r = await j<{ text: string }>('/translate', {
        method: 'POST',
        body: JSON.stringify({ text: original, target: translation.internalLanguage, provider: translation.provider, deeplKey: translation.deeplKey }),
      })
      const text = r.text.trim()
      if (!text || text === original.trim()) {
        toast.info(t('composer.translateSame', { lang: translation.internalLanguage }))
        return
      }
      if (valueRef.current !== original) {
        toast.info(t('composer.translateChanged'))
        return
      }
      setValue(text)
      toast(t('composer.translated', { lang: translation.internalLanguage }), {
        duration: 15000,
        action: { label: t('composer.translateUndo'), onClick: () => { if (valueRef.current === text) setValue(original) } },
      })
    } catch (e) {
      toast.error(String((e as Error).message ?? e))
    } finally {
      setTranslating(false)
    }
  }
  const polish = () => {
    if (canPolish) polishDraft(chatId, value)
  }

  // The shell refused to store this chat's draft (its storage is full): the
  // text is still here, but a reload of the whole page would lose it (GitHub #27).
  const [unsavedList, setUnsavedList] = useState<string[]>(() => unsavedKeys())
  useEffect(() => {
    const on = () => setUnsavedList(unsavedKeys())
    window.addEventListener('chrysalis:storage', on)
    return () => window.removeEventListener('chrysalis:storage', on)
  }, [])
  const draftUnsaved = !!value && unsavedList.includes(draftKey(chatId))
  const copyDraft = () => {
    void navigator.clipboard?.writeText(value).then(
      () => toast.success(t('composer.copied')),
      () => toast.error(t('composer.copyFailed')),
    )
  }

  const dropDraft = () => {
    discardDraft(chatId)
  }

  // ── Autocomplete ──
  const caret = textareaRef.current?.selectionStart ?? value.length
  const trigger: Trigger | null = acDismissed || expandOpen ? null : detectTrigger(value, caret, isGroup)

  const acItems: AcItem[] = useMemo(() => {
    if (!trigger) return []
    let pool: AcItem[] = []
    if (trigger.type === "slash") pool = getSlashCommands(qrSets, !!imageGen?.enabled)
    else if (trigger.type === "macro") pool = MACROS.map((m) => ({
      key: m.name, label: `{{${m.name}}}`, insert: `{{${m.name}}}`, hint: m.hint, kind: "macro" as const,
    }))
    else if (trigger.type === "mention" && character?.members) pool = character.members
      .map((id) => characters.find((c) => c.id === id))
      .filter((c): c is NonNullable<typeof c> => !!c)
      .map((c) => ({ key: c.id, label: `@${c.name}`, insert: `@${c.name} `, hint: "Address this member", kind: "slash" as const }))
    return pool
      .map((item) => ({ item, score: fuzzy(trigger.query, item.label) }))
      .filter((x): x is { item: AcItem; score: number } => x.score !== null)
      .sort((a, b) => a.score - b.score)
      .slice(0, 12)
      .map((x) => x.item)
  }, [trigger, qrSets, character, characters])

  useEffect(() => { setAcIndex(0) }, [trigger?.type, trigger?.query])
  useEffect(() => { setAcDismissed(false) }, [value])

  const runQuickReply = (r: QuickReply) => {
    if (r.mode === "insert") {
      insertAtCaret(r.message)
      return
    }
    executeSlashOrSend(r.message)
  }

  /**
   * `/imagine` with nothing or a mode word (you, me, face, scene, background)
   * has the chat model describe the picture; any other text is the
   * description itself. Interactive mode previews in a dialog first;
   * otherwise the picture is drawn and posted in one go.
   */
  const startImageGen = async (arg = "") => {
    if (!imageGen?.enabled) {
      toast.error("Image generation is off", { description: "Turn it on in Tools → Image Generation." })
      return
    }
    const start = parseImagineArg(arg)
    if (imageGen.interactive) {
      setImgStart(start)
      setImgOpen(true)
      return
    }
    setImgBusy(true)
    const toastId = toast.loading("mode" in start ? t("chat.img.reading") : t("chat.img.drawing"))
    try {
      const subject = "text" in start ? start.text : await describeForImage(chatId, start.mode, chatModel, resolvePromptStyle(imageGen), imageGen?.modelInstructions)
      toast.loading(t("chat.img.drawing"), { id: toastId })
      const img = await generateImage({
        prompt: buildImagePrompt(imageGen, subject),
        negativePrompt: imageGen.negativePrompt,
        model: imageGen.model || undefined,
      })
      await postPicture(chatId, img)
      toast.success(t("chat.img.posted"), { id: toastId })
    } catch (err) {
      toast.error(t("portraits.failed"), { id: toastId, description: (err as Error).message })
    } finally {
      setImgBusy(false)
    }
  }

  /** Runs a slash command, or sends plain text. Returns false for an
   *  unknown command so the caller can keep the typed text. */
  const executeSlashOrSend = (text: string): boolean => {
    const line = text.trim()
    if (line === "/continue") { void continueReply(chatId); return true }
    if (line === "/impersonate") { void impersonate(chatId); return true }
    if (line === "/regenerate" || line === "/regen") { void regenerate(chatId); return true }
    if (line === "/swipe") { void addSwipe(chatId); return true }
    // /help and /gallery open UI only — never sent to the model
    if (line === "/help") { setHelpOpen(true); return true }
    if (line === "/gallery") { setGalleryOpen(true); return true }
    // `/imagine` reads the chat; `/imagine <words>` draws exactly those words
    const imagine = line.match(/^\/(?:imagine|image|gen)\b\s*(.*)$/s)
    if (imagine) { void startImageGen(imagine[1]); return true }
    if (line.startsWith("/")) {
      toast.error(t('composer.unknownCommand', { cmd: line.split(/\s/)[0] }), { description: t('composer.helpHint') })
      return false
    }
    if (!isStreaming) sendMessage(chatId, line)
    return true
  }

  // [[stage directions]] in the draft: how many complete ones there are, for the hint line
  const directionCount = useMemo(() => splitDirections(value).directions.length, [value])
  /** The + menu's "Stage direction": [[ ]] at the caret (around the selection), the caret between the brackets. */
  const insertDirection = () => {
    const el = textareaRef.current
    const from = el?.selectionStart ?? value.length
    const to = el?.selectionEnd ?? from
    const lead = from > 0 && !/s/.test(value[from - 1] ?? "") ? " " : ""
    const picked = value.slice(from, to)
    const open = from + lead.length + 2
    setValue(`${value.slice(0, from)}${lead}[[${picked}]]${value.slice(to)}`)
    // after the menu has closed and handed the focus back, put it in the box
    setTimeout(() => {
      el?.focus()
      el?.setSelectionRange(open, open + picked.length)
    }, 60)
  }

  /** "Continue from someone's view > Someone else": the direction in the box, the caret where the name goes. */
  const insertPovDirection = () => {
    const open = '[[Continue the story from the point of view of '
    const next = value.trim() ? `${value.trimEnd()} ${open}]]` : `${open}]]`
    setValue(next)
    setTimeout(() => {
      const el = textareaRef.current
      el?.focus()
      el?.setSelectionRange(next.length - 2, next.length - 2)
    }, 60)
  }

  const insertAtCaret = (text: string) => {
    const el = textareaRef.current
    const pos = el?.selectionStart ?? value.length
    const next = value.slice(0, pos) + text + value.slice(pos)
    setValue(next)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(pos + text.length, pos + text.length)
    })
  }

  const applyAcItem = (item: AcItem) => {
    if (!trigger) return
    // Argument-taking commands are typed out and left for the user to finish;
    // everything else fires the moment it is picked.
    if (trigger.type === "slash" && item.takesArgs) {
      const next = `${item.label} `
      setValue(next)
      requestAnimationFrame(() => {
        textareaRef.current?.focus()
        textareaRef.current?.setSelectionRange(next.length, next.length)
      })
      return
    }
    if (trigger.type === "slash" && item.action && item.action !== "send" && item.insert === "") {
      setValue("")
      executeSlashOrSend(item.label)
      return
    }
    if (trigger.type === "slash" && item.action === "send") {
      setValue("")
      executeSlashOrSend(item.insert)
      return
    }
    const before = value.slice(0, trigger.start)
    const after = value.slice(caret)
    const insert = item.insert || item.label
    const next = before + insert + after
    setValue(next)
    const newPos = before.length + insert.length
    requestAnimationFrame(() => {
      textareaRef.current?.focus()
      textareaRef.current?.setSelectionRange(newPos, newPos)
    })
  }

  const handleFiles = async (files: FileList | null) => {
    if (!files) return
    // attachments persist on the engine's message records and in the unsent draft: they go into the
    // asset store and are kept by URL (object URLs die with the page); when the store refuses, the
    // bytes ride along as a data URL for this page only
    const next: Attachment[] = []
    for (const f of Array.from(files)) {
      if (f.size > 2 * 1024 * 1024) {
        toast.error(`${f.name} is too large`, { description: 'Attachments are capped at 2 MB.' })
        continue
      }
      if (attachments.length + next.length >= MAX_DRAFT_ATTACHMENTS) {
        toast.error(t('composer.attachmentsMax'))
        break
      }
      try {
        const url = await storeAttachmentAsset(f).catch(() => fileToRawDataUrl(f))
        next.push({ id: uid('att'), name: f.name, type: f.type || 'application/octet-stream', url })
      } catch {
        toast.error(`Could not read ${f.name}`)
      }
    }
    if (next.length) setAttachments((prev) => [...prev, ...next])
  }

  const handleSend = () => {
    const text = value.trim()
    if (isStreaming) return
    // An empty send submits LITERALLY empty text — the reply is generated with
    // no user turn added, and no hidden "[Continue the story naturally.]"
    // nudge is ever written into the message body.
    if (text.startsWith("/")) {
      const handled = executeSlashOrSend(text)
      if (handled) {
        setValue("")
        dropDraft()
        setExpandOpen(false)
      }
      return
    }
    // an armed "Story, move" with an empty box: the character carries on with no user turn at
    // all, even when the preset turns an empty send into text (a send_if_empty of "..." left a
    // "..." turn the nudge then had nothing to stand on)
    const sentAttachments = attachments
    void sendMessage(chatId, text, { attachments, ...(!text && nudgeArmed ? { noEmptySend: true } : {}) }).then((outcome) => {
      // not in the chat: the text and attachments come back (to an empty box, else offered)
      if (outcome !== 'not-sent' || (!text && !sentAttachments.length)) return
      useApp.setState((s) => ({ composerDrafts: { ...s.composerDrafts, [chatId]: { id: uid('fill'), chatId, text, base: '', kind: 'unsent', attachments: sentAttachments } } }))
    })
    if (text) pushInputHistory(text)
    setValue("")
    dropDraft()
    setAttachments(() => [])
    setHistoryIdx(-1)
    setExpandOpen(false)
    // Tapping send blurs the input, so refocusing here would reopen the
    // on-screen keyboard on touch — leave focus where it is on touch, keep
    // the desktop flow (cursor back in the box) as-is.
    if (!touchUi) textareaRef.current?.focus()
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    // Shift+Tab opens the full-height writing surface.
    if (e.key === "Tab" && e.shiftKey) {
      e.preventDefault()
      setExpandOpen(true)
      return
    }
    if (trigger && acItems.length > 0) {
      if (e.key === "ArrowDown") { e.preventDefault(); setAcIndex((i) => (i + 1) % acItems.length); return }
      if (e.key === "ArrowUp") { e.preventDefault(); setAcIndex((i) => (i - 1 + acItems.length) % acItems.length); return }
      if (e.key === "Tab" || e.key === "Enter") { e.preventDefault(); applyAcItem(acItems[acIndex] ?? acItems[0]!); return }
      if (e.key === "Escape") { e.preventDefault(); setAcDismissed(true); return }
    }
    if (e.key === "Enter" && !e.shiftKey && sendOnEnter && lastPointer !== "touch" && (!touchUi || finePointer)) {
      e.preventDefault()
      handleSend()
    } else if (e.key === "ArrowUp" && value === "" && inputHistory.length > 0 && upArrowEditLast) {
      e.preventDefault()
      const idx = historyIdx < 0 ? inputHistory.length - 1 : Math.max(0, historyIdx - 1)
      setHistoryIdx(idx)
      setValue(inputHistory[idx] ?? "")
    }
  }

  const spanFull = chatWidth === 'full'

  return (
    // Full width: the classic edge-to-edge bar. Narrower chat styles: the bar
    // is a floating card that matches the chat column, with rounded edges
    // (user feedback: the bar should end where the chat ends).
    <div
      data-chat-composer
      className={
        spanFull
          ? 'border-t border-border bg-card/80 px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-sm'
          : 'px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]'
      }
    >
      <div className={cn('chat-column', !spanFull && 'rounded-xl border border-border bg-card/80 px-2 py-2 shadow-sm backdrop-blur-sm')}>
      {/* Quick replies are opt-in from the menu so the default view stays clean. */}
      {qrOpen && (
        <div className="mb-1.5">
          <QuickReplyBar onRun={runQuickReply} onClose={() => setQrOpen(false)} />
        </div>
      )}

      {attachments.length > 0 && (
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
          {attachments.map((a) => (
            <div key={a.id} className="flex items-center gap-1.5 rounded-md border border-border bg-background p-1 pr-1.5">
              {a.type.startsWith("image/") && a.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.url || DEFAULT_AVATAR} alt={a.name} className="size-10 rounded object-cover" />
              ) : (
                <FileText className="size-5 text-muted-foreground" aria-hidden />
              )}
              <span className="max-w-32 truncate text-[11px]">{a.name}</span>
              <button
                type="button"
                onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== a.id))}
                aria-label={t('composer.removeAttachment', { name: a.name })}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {draftUnsaved && (
        <div role="status" className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-xs text-foreground">
          <span className="min-w-0 flex-1">{t('composer.unsaved')}</span>
          <Button type="button" variant="outline" size="sm" className="h-7 shrink-0" onClick={copyDraft}>
            {t('composer.copyDraft')}
          </Button>
        </div>
      )}

      {directionCount > 0 && (
        <p role="status" className="mb-1.5 flex items-start gap-1.5 text-xs text-muted-foreground">
          <FilmSlate className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0">{t('sd.hint', { n: directionCount })}</span>
        </p>
      )}

      <StoryNudgeChip chatId={chatId} />

      {/* Menu · input · "Story, move" (only with the dashboard plugin) · send. */}
      <div className="flex flex-wrap items-end gap-1.5">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button data-guide="composer.options" variant="ghost" size="icon" className="size-9 shrink-0" aria-label={t('composer.options')}>
                <Plus className="size-4.5" />
              </Button>
            }
          />
          <DropdownMenuContent align="start" side="top" className="w-64 max-w-[calc(100vw-1rem)]">
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t('composer.group.generate')}</DropdownMenuLabel>
              <ComposerActionItem label={t('composer.regenerate')} hint={t('actions.composer.regenerate')} icon={<ArrowsClockwise className="size-4" />} onClick={() => regenerate(chatId)} disabled={isStreaming} />
              <ComposerActionItem label={t('regen.hint.menu')} hint={t('actions.composer.hint')} icon={<ChatTeardropText className="size-4" />} onClick={() => setHintOpen(true)} disabled={isStreaming || !hasReply} />
              <ComposerActionItem label={t('composer.continue')} hint={t('actions.composer.continue')} icon={<CaretDoubleRight className="size-4" />} onClick={() => continueReply(chatId)} disabled={isStreaming} />
              <ComposerActionItem label={t('composer.impersonate')} hint={t('actions.composer.impersonate')} icon={<User className="size-4" />} onClick={() => impersonate(chatId)} disabled={isStreaming} />
              <PovSubmenu chatId={chatId} disabled={isStreaming} onSomeoneElse={insertPovDirection} />
              <ComposerActionItem label={t('timeskip.menu')} hint={t('actions.composer.timeSkip')} icon={<Clock className="size-4" />} onClick={() => setTimeSkipOpen(true)} disabled={isStreaming} testId="time-skip-menu" />
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
            <DropdownMenuLabel>{t('composer.group.compose')}</DropdownMenuLabel>
            <ComposerActionItem label={t('composer.polish')} hint={t('actions.composer.polish')} icon={<Sparkle className="size-4" />} onClick={polish} disabled={isStreaming || !canPolish} />
            <ComposerActionItem label={t('composer.expandEditor')} hint={t('actions.composer.expand')} icon={<ArrowsOut className="size-4" />} onClick={() => setExpandOpen(true)} shortcut={<span className="ml-auto shrink-0 text-[10px] text-muted-foreground">⇧Tab</span>} />
            <ComposerActionItem label={t('sd.menu')} hint={t('actions.composer.direction')} icon={<FilmSlate className="size-4" />} onClick={insertDirection} shortcut={<span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground" aria-hidden="true">[[ ]]</span>} />
            <ComposerActionItem label={t('composer.sendImage')} hint={t('actions.composer.sendImage')} icon={<ImageIcon className="size-4" />} onClick={() => imageRef.current?.click()} />
            {/* Only offered once the extension is switched on, so the menu does
                not advertise a feature that would just error. */}
            {imageGen?.enabled && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger disabled={imgBusy} className="min-h-11 items-start py-1">
                  {imgBusy ? <CircleNotch className="size-4 animate-spin" /> : <MagicWand className="size-4" />}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span>{t('composer.generateImage')}</span>
                    <span className="text-[11px] font-normal leading-snug text-muted-foreground">{t('actions.composer.generateImage')}</span>
                  </span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-48">
                  {IMAGE_MODES.map((m) => (
                    <DropdownMenuItem key={m.mode} onClick={() => void startImageGen(m.words[0])}>
                      {m.label}
                      <span className="ml-auto text-[10px] text-muted-foreground">/imagine {m.words[0]}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
            <ComposerActionItem label={t('composer.attachFiles')} hint={t('actions.composer.attachFiles')} icon={<Paperclip className="size-4" />} onClick={() => fileRef.current?.click()} />
            <ComposerActionItem label={qrOpen ? t('composer.hideShortcuts') : t('composer.shortcuts')} hint={t(qrOpen ? 'actions.composer.hideShortcuts' : 'actions.composer.shortcuts')} icon={<Lightning className="size-4" />} onClick={() => setQrOpen((v) => !v)} />
            {/* Dictate (STT) and draft translation need engine-side services
                that don't exist yet — the menu doesn't offer them rather than
                fake them. */}
            </DropdownMenuGroup>
            {/* Start a new chat, delete messages, manage chat files and the
                persona live in the chat menu: this menu keeps the quick
                actions on the message being written or the next reply. */}
          </DropdownMenuContent>
        </DropdownMenu>

        {characterId && (
          <>
            <GalleryDialog
              open={galleryOpen}
              onOpenChange={setGalleryOpen}
              characterId={characterId}
              // the same cap as a file picked from the disk (#306): a ninth picture is refused, not silently kept
              onAttach={(item) => {
                if (attachments.length >= MAX_DRAFT_ATTACHMENTS) { toast.error(t('composer.attachmentsMax')); return }
                setAttachments((prev) => [...prev, { id: uid('att'), ...item }])
              }}
            />
          </>
        )}

        <div className={cn("relative min-w-0 flex-1", wide && "order-first basis-full")}>
          {trigger && acItems.length > 0 && (
            <AutocompletePopup items={acItems} activeIndex={acIndex} onSelect={applyAcItem} onHover={setAcIndex} />
          )}
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={flushDraft}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder={t('composer.placeholder')}
            aria-label={t('composer.inputLabel')}
            data-guide="composer.input"
            aria-keyshortcuts="Shift+Tab"
            // mobile keyboards compose/highlight the word being typed and
            // fight asterisks/quotes/macros — off keeps plain text entry plain.
            // Both are the user's call (Settings > Chat Behavior), off by default.
            autoCorrect={autoCorrect ? "on" : "off"}
            autoCapitalize="sentences"
            spellCheck={spellCheck}
            // `block` is load-bearing: as an inline-block the textarea sits on
            // the text baseline, leaving ~6px of descender space beneath it in
            // the wrapper, which pushed the send button lower than the input
            // ("the send button is not aligned with the text box").
            // `h-9` matches the 36px buttons so the row lines up at rest;
            // `autoFit` overwrites the inline height as content grows, capped
            // at half the viewport. `leading-5`/`py-2` keep one line at 36px.
            className="block h-9 max-h-[50dvh] w-full resize-none overflow-y-auto rounded-md border border-border bg-background px-3 py-2 text-base leading-5 outline-none placeholder:text-muted-foreground focus:ring-1 focus:ring-ring sm:text-sm"
          />
        </div>

        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/*,.txt,.md,.pdf,.json"
          className="hidden"
          onChange={(e) => { handleFiles(e.target.files); e.target.value = "" }}
        />
        <input
          ref={imageRef}
          type="file"
          multiple
          accept="image/*"
          className="hidden"
          onChange={(e) => { handleFiles(e.target.files); e.target.value = "" }}
        />

        {/* in the two-row layout the space between "+" and send holds the moves
            people use most, out of the "+" menu; this pair sits at the right end.
            On a phone only Write for me and Polish (icon only; the big editor is in the "+" menu there, to leave room for Translate):
            Continue and Another stay in the "+" menu, so the composer keeps to two rows */}
        {wide && !isStreaming && (
          <div className="flex min-w-0 items-center gap-1" role="group" aria-label={t('composer.quickMoves')}>
            <Button variant="outline" size="sm" className="h-9 gap-1 max-sm:hidden border-primary/50 bg-primary/15 px-2.5 text-xs font-semibold text-primary hover:bg-primary/25 hover:text-primary" onClick={() => continueReply(chatId)} title={t('composer.continueTitle')}>
              <CaretDoubleRight className="size-4" aria-hidden="true" /><span className="max-[380px]:sr-only">{t('composer.continue')}</span>
            </Button>
            <Button variant="outline" size="sm" className="h-9 gap-1 border-group/50 bg-group/15 px-2.5 text-xs font-semibold text-group hover:bg-group/25 hover:text-group" onClick={writeForMe} title={t('composer.writeForMeTitle')}>
              <User className="hidden size-4 max-[380px]:block" aria-hidden="true" /><span className="max-[380px]:sr-only">{t('composer.writeForMe')}</span>
            </Button>
            <Button variant="outline" size="sm" className="h-9 gap-1 border-teal-500/50 bg-teal-500/15 px-2.5 text-xs font-semibold text-teal-700 hover:bg-teal-500/25 hover:text-teal-700 dark:text-teal-300 dark:hover:text-teal-300" onClick={polish} disabled={!canPolish} title={t('composer.polishTitle')} aria-label={t('composer.polish')}>
              <Sparkle className="size-4" aria-hidden="true" /><span className="max-sm:sr-only">{t('composer.polish')}</span>
            </Button>
            {hasReply && (
              <Button variant="outline" size="sm" className="h-9 gap-1 max-sm:hidden border-amber-500/50 bg-amber-500/15 px-2.5 text-xs font-semibold text-amber-700 hover:bg-amber-500/25 hover:text-amber-700 dark:text-amber-300 dark:hover:text-amber-300" onClick={() => regenerate(chatId)} title={t('composer.anotherTitle')}>
                <ArrowsClockwise className="size-4" aria-hidden="true" /><span className="max-[380px]:sr-only">{t('composer.another')}</span>
              </Button>
            )}
            <Button variant="outline" size="icon" className="size-9 shrink-0 max-sm:hidden" onClick={() => setExpandOpen(true)} aria-label={t('composer.biggerEditor')} title={t('composer.biggerEditor')}>
              <ArrowsOut className="size-4" aria-hidden="true" />
            </Button>
          </div>
        )}
        {wide && <span aria-hidden className="flex-1" />}
        <Button
          variant="outline"
          size="icon"
          className={cn("size-9 shrink-0", !canPolish && !translating && "max-sm:hidden")}
          onClick={() => void translateDraft()}
          disabled={!canPolish || translating || isStreaming}
          aria-label={t('composer.translate', { lang: translation.internalLanguage })}
          title={t('composer.translate', { lang: translation.internalLanguage })}
        >
          {translating ? <CircleNotch className="size-4 animate-spin" aria-hidden="true" /> : <Translate className="size-4" aria-hidden="true" />}
        </Button>
        <StoryNudgeButton chatId={chatId} isStreaming={isStreaming} />

        {isStreaming ? (
          <Button variant="destructive" size="icon" className="size-9 shrink-0" onClick={stopStreaming} aria-label={t('composer.stop')}>
            <Square className="size-4" />
          </Button>
        ) : (
          <Button
            size="icon"
            className="size-9 shrink-0"
            onClick={handleSend}
            disabled={!canSend}
            aria-label={t('composer.send')}
            data-guide="composer.send"
          >
            <PaperPlaneRight className="size-4" />
          </Button>
        )}
      </div>
      </div>

      <ExpandedEditor
        open={expandOpen}
        onOpenChange={setExpandOpen}
        value={value}
        onChange={setValue}
        onSend={handleSend}
        canSend={canSend}
        placeholder={t('composer.expandedPlaceholder')}
      />
      <RegenerateHintDialog chatId={chatId} open={hintOpen} onOpenChange={setHintOpen} />
      <TimeSkipDialog chatId={chatId} open={timeSkipOpen} onOpenChange={setTimeSkipOpen} />

      {imageGen?.enabled && (
        <ImageGenDialog
          open={imgOpen}
          onOpenChange={setImgOpen}
          settings={imageGen}
          chatId={chatId}
          chatModel={chatModel}
          start={imgStart}
          onAccept={(img) => postPicture(chatId, img)}
        />
      )}
    </div>
  )
}
