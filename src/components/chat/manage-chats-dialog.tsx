
import { beginImport, forEachImport } from "@/lib/import-progress"
import { relativeTime, t as tNow } from "@/lib/i18n"
import { useEffect, useMemo, useRef, useState } from "react"
import { cleanPreview } from '@/lib/preview'
import { Check, Flag, GitBranch, ChatCenteredText, PencilSimple, Trash, ArrowElbowDownRight, BookmarkSimple, FileText, FileCode, BoxArrowUp, ClipboardText, ArrowSquareIn } from '@phosphor-icons/react'
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { useApp } from "@/lib/store"
import { saveFile } from "@/lib/export"
import { j } from "@/lib/engine"
import { ChatLogImportDialog } from "@/components/chat/chat-log-import-dialog"
import { parseChatLog } from "@/lib/chat-log-text"
import { importBackupFile } from "@/lib/backup-assets"
import type { Chat, ID } from "@/lib/types"
import { cn } from "@/lib/utils"
import { messageTotal } from '@/lib/chat-page'
import { useT } from "@/hooks/use-t"

function downloadText(text: string, filename: string, mime = "text/plain") {
  saveFile(new Blob([text], { type: mime }), filename)
}

const safeName = (name: string) => name.replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "") || "chat"

/** Plain-text transcript: speaker-labeled blocks separated by blank lines. */
function chatToText(chat: Chat, charName: string, userName: string): string {
  const body = chat.messages
    .map((m) => `${m.role === "user" ? userName : charName}: ${m.swipes[m.activeSwipe]?.content ?? ""}`)
    .join("\n\n")
  return `# ${chat.title}\n\n${body}\n`
}

/** Interchange JSONL: a header line with both names, then one object per
 *  message (swipes carried, hidden messages flagged as system) — the same
 *  shape the importer rebuilds from. */
function chatToJsonl(chat: Chat, charName: string, userName: string): string {
  const lines = [
    JSON.stringify({ user_name: userName, character_name: charName }),
    ...chat.messages.map((m) => JSON.stringify({
      name: m.role === "user" ? userName : charName,
      is_user: m.role === "user",
      is_system: m.hidden === true,
      mes: m.swipes[m.activeSwipe]?.content ?? "",
      send_date: m.timestamp,
      swipes: m.swipes.map((sw) => sw.content),
      swipe_id: m.activeSwipe,
    })),
  ]
  return lines.join("\n") + "\n"
}

function previewLine(chat: Chat): string {
  const last = [...chat.messages].reverse().find((m) => !m.hidden) ?? chat.messages[chat.messages.length - 1]
  // a chat whose transcript is not loaded falls back to the list meta's preview
  const text = last?.swipes[last.activeSwipe]?.content ?? chat.preview ?? ""
  return cleanPreview(text, 110)
}

/** Transcript length, or the list meta's count when it is not loaded. */
function msgCount(chat: Chat): number {
  return messageTotal(chat)
}

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
}

/** Size of the chat's JSONL export — the real byte count of what
 *  "Export JSONL" downloads, not an estimate. */
function fmtSize(chat: Chat, charName: string, userName: string): string {
  const bytes = new Blob([chatToJsonl(chat, charName, userName)]).size
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function ChatRow({
  chat,
  depth,
  isCurrent,
  childCount,
  onOpen,
}: {
  chat: Chat
  depth: number
  isCurrent: boolean
  childCount: number
  onOpen: () => void
}) {
  const t = useT()
  const updateChat = useApp((s) => s.updateChat)
  const deleteChat = useApp((s) => s.deleteChat)
  const forkAndOpen = useApp((s) => s.forkAndOpen)
  const confirmDeletions = useApp((s) => s.settings.confirmDeletions)
  const characters = useApp((s) => s.characters)
  const personas = useApp((s) => s.personas)
  const personaName =
    personas.find((p) => p.id === chat.personaId)?.name ?? personas.find((p) => p.isDefault)?.name ?? "You"
  const charName = characters.find((c) => c.id === chat.characterId)?.name ?? "Character"
  const [renaming, setRenaming] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [draft, setDraft] = useState(chat.title)

  const commitRename = () => {
    const title = draft.trim()
    if (title && title !== chat.title) updateChat(chat.id, { title })
    setRenaming(false)
  }

  const lastMessage = chat.messages[chat.messages.length - 1]
  const branchCount = chat.branches.length
  const lastVisible = [...chat.messages].reverse().find((m) => !m.hidden) ?? lastMessage
  const lastSpeaker = !lastVisible
    ? null
    : lastVisible.role === "user"
      ? personaName
      : characters.find((c) => c.id === (lastVisible.characterId ?? chat.characterId))?.name ?? null

  return (
    <div
      className={cn(
        "group flex items-start gap-2 rounded-md border px-2.5 py-2 transition-colors",
        isCurrent ? "border-primary/50 bg-accent/60" : "border-transparent hover:bg-accent/40",
      )}
      style={{ marginLeft: depth * 20 }}
    >
      {depth > 0 && <ArrowElbowDownRight className="mt-1 size-3.5 shrink-0 text-muted-foreground" aria-hidden />}
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left" aria-label={`${t('u.manageChatsDialog.openChat')} ${chat.title}`}>
        <div className="flex items-center gap-1.5">
          {renaming ? (
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return
                if (e.key === "Enter") commitRename()
                if (e.key === "Escape") { setDraft(chat.title); setRenaming(false) }
              }}
              onClick={(e) => e.stopPropagation()}
              autoFocus
              className="h-6 w-48 text-xs"
              aria-label={t('u.manageChatsDialog.renameChat')}
            />
          ) : (
            <span className="truncate text-sm font-medium">{chat.title}</span>
          )}
          {isCurrent && (
            <Badge variant="default" className="h-5 gap-0.5 px-1 text-caption">
              <Check className="size-2.5" /> {t('u.manageChatsDialog.current')}
            </Badge>
          )}
          {chat.parentChatId && (
            <Badge variant="secondary" className="h-5 gap-0.5 px-1 text-caption">
              <GitBranch className="size-2.5" /> {t('u.manageChatsDialog.branch')}
            </Badge>
          )}
          {childCount > 0 && (
            <Badge variant="outline" className="h-5 gap-0.5 px-1 text-caption">
              <Flag className="size-2.5" /> {t('u.manageChatsDialog.forks', { n: childCount })}
            </Badge>
          )}
          {chat.temporary && <Badge variant="outline" className="h-5 px-1 text-caption">{t('u.manageChatsDialog.temp')}</Badge>}
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {lastSpeaker && <span className="font-medium text-foreground/80">{lastSpeaker}: </span>}
          {previewLine(chat) || t('u.manageChatsDialog.emptyChat')}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-caption text-muted-foreground/70">
          <span>{t('u.manageChatsDialog.messagesCount', { n: msgCount(chat) })}</span>
          <span aria-hidden="true">·</span>
          <span>{fmtSize(chat, charName, personaName)}</span>
          <span aria-hidden="true">·</span>
          <span title={fmtDate(chat.updatedAt)}>{relativeTime(chat.updatedAt)}</span>
          {branchCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{t('u.manageChatsDialog.checkpointsCount', { n: branchCount })}</span>
            </>
          )}
        </p>
      </button>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 max-md:opacity-100">
        <Button
          variant="ghost"
          size="icon"
          className="size-6"
          onClick={() => { setDraft(chat.title); setRenaming(true) }}
          aria-label={t('mc.rename', { title: chat.title })}
          title={t('u.manageChatsDialog.rename')}
        >
          <PencilSimple className="size-3" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-6"
          onClick={() => downloadText(chatToText(chat, charName, personaName), `${safeName(chat.title)}.txt`)}
          aria-label={t('mc.exportTxt', { title: chat.title })}
          title={t('u.manageChatsDialog.exportTxt')}
        >
          <FileText className="size-3" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-6"
          onClick={() => downloadText(chatToJsonl(chat, charName, personaName), `${safeName(chat.title)}.jsonl`, "application/x-ndjson")}
          aria-label={t('mc.exportJsonl', { title: chat.title })}
          title={t('u.manageChatsDialog.exportJsonl')}
        >
          <FileCode className="size-3" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-6"
          onClick={() => {
            if (!lastMessage) return
            void forkAndOpen(chat.id, lastMessage.id)
            toast.success(t('u.manageChatsDialog.checkpointCreated'))
          }}
          aria-label={`${t('u.manageChatsDialog.createCheckpointFrom')} ${chat.title}`}
          title={t('u.manageChatsDialog.checkpointForkTitle')}
        >
          <BookmarkSimple className="size-3" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-6 text-muted-foreground hover:text-destructive"
          onClick={() => {
            // Respect the "confirm deletions" setting, but always through an
            // in-app AlertDialog rather than a native window.confirm.
            if (confirmDeletions) { setConfirmOpen(true); return }
            deleteChat(chat.id)
            toast.success(t('u.manageChatsDialog.chatDeleted'))
          }}
          aria-label={t('mc.delete', { title: chat.title })}
          title={t('u.manageChatsDialog.delete')}
        >
          <Trash className="size-3" />
        </Button>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('u.manageChatsDialog.deleteTitle', { title: chat.title })}</AlertDialogTitle>
            <AlertDialogDescription>
              {childCount > 0 ? t('mc.goneForks', { n: msgCount(chat), forks: childCount }) : t('mc.gone', { n: msgCount(chat) })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('u.manageChatsDialog.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => { deleteChat(chat.id); toast.success(t('u.manageChatsDialog.chatDeleted')) }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t('u.manageChatsDialog.deleteChat')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export function ManageChatsDialog({
  open,
  onOpenChange,
  characterId,
  currentChatId,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  characterId: ID
  currentChatId: ID
}) {
  const t = useT()
  const chats = useApp((s) => s.chats)
  const characters = useApp((s) => s.characters)
  const startChatAndOpen = useApp((s) => s.startChatAndOpen)
  const openChat = useApp((s) => s.openChat)
  const hydrate = useApp((s) => s.hydrate)
  const chatFileRef = useRef<HTMLInputElement>(null)
  const backupFileRef = useRef<HTMLInputElement>(null)
  // a chat kept as plain text (#291): chosen as a file here or pasted in the dialog
  const [logOpen, setLogOpen] = useState(false)
  const [logInitial, setLogInitial] = useState<{ text: string; name: string } | null>(null)

  const character = characters.find((c) => c.id === characterId)

  // This tree shows real previews, message counts and export sizes, all of
  // which need the transcripts — and chats arrive unloaded now. Pull this
  // character's when the dialog opens; ensureChatMessages is a no-op for any
  // chat already loaded, so reopening costs nothing.
  const ensureChatMessages = useApp((s) => s.ensureChatMessages)
  useEffect(() => {
    if (!open) return
    for (const c of useApp.getState().chats) {
      if (c.characterId === characterId) void ensureChatMessages(c.id, { whole: true })
    }
  }, [open, characterId, ensureChatMessages])

  // JSONL transcripts attach to THIS character (the importer links by name)
  const importChats = async (files: FileList | null) => {
    if (!files || !character) return
    // one file that is no JSONL but reads as "Name: text" lines is a text chat log: it goes to its own dialog (what was found, who is you, the memory cost)
    const only = files.length === 1 ? files[0] : null
    if (only && !/\.jsonl$/i.test(only.name)) {
      const txt = await only.text()
      const firstLine = txt.split(/\r?\n/).find((l) => l.trim()) ?? ""
      let isJson = false
      try { isJson = !!firstLine && typeof JSON.parse(firstLine) === "object" } catch { /* not JSON */ }
      if (!isJson && parseChatLog(txt).messages.length) {
        setLogInitial({ text: txt, name: only.name })
        setLogOpen(true)
        return
      }
    }
    await forEachImport(tNow("imp.title.chats"), Array.from(files), (f) => f.name, async (file, run) => {
      try {
        const lines = (await file.text())
          .split("\n").filter((l) => l.trim())
          .map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
        if (!lines.length) throw new Error("no messages found")
        run.step(tNow("imp.step.saving"), 0.5)
        const r = await j<{ chats: string[] }>("/import/batch", {
          method: "POST",
          body: JSON.stringify({ chats: [{ character: character.name, file: file.name.replace(/\.jsonl$/i, ""), lines }] }),
        })
        toast.success(`${t('u.manageChatsDialog.importedTo')} ${character.name} (${r.chats.length})`)
        return true
      } catch (e) { throw new Error((e as Error).message || "could not parse JSONL") }
    })
    await hydrate()
  }

  const importBackup = async (files: FileList | null) => {
    const f = files?.[0]
    if (!f) return
    const run = beginImport(tNow("imp.title.backup"), 1)
    run.start(f.name, tNow("imp.step.reading"))
    try {
      run.step(tNow("imp.step.pictures"), 0.15)
      const { summary: r, failed } = await importBackupFile(f, (body) => j<Record<string, unknown>>("/import/zip", { method: "POST", body: JSON.stringify(body) }), (i, n) => run.step(tNow("imp.step.unpacking"), 0.3 + 0.6 * (i / n)))
      if (failed) toast.error(tNow("backup.picturesFailed", undefined, { n: failed }))
      const parts = Object.entries(r)
        .filter(([, v]) => Array.isArray(v) && v.length)
        .map(([k, v]) => `${(v as unknown[]).length} ${k}`)
      toast.success(parts.length ? t('u.manageChatsDialog.imported', { parts: parts.join(", ") }) : t('u.manageChatsDialog.nothingRecognized'))
      run.step(tNow("imp.step.refreshing"), 0.9)
      await hydrate()
      run.finish(true)
      run.end(parts.length ? t('u.manageChatsDialog.imported', { parts: parts.join(", ") }) : t('u.manageChatsDialog.nothingRecognized'))
    } catch (e) {
      toast.error(String((e as Error).message ?? e))
      run.finish(false, String((e as Error).message ?? e))
      run.end()
    }
  }

  // Build root list + fork tree for this character
  const { roots, childrenOf } = useMemo(() => {
    const mine = chats.filter((c) => c.characterId === characterId)
    const ids = new Set(mine.map((c) => c.id))
    const childrenOf = new Map<ID, Chat[]>()
    const roots: Chat[] = []
    for (const c of mine) {
      if (c.parentChatId && ids.has(c.parentChatId)) {
        const arr = childrenOf.get(c.parentChatId) ?? []
        arr.push(c)
        childrenOf.set(c.parentChatId, arr)
      } else {
        roots.push(c)
      }
    }
    roots.sort((a, b) => b.updatedAt - a.updatedAt)
    for (const arr of childrenOf.values()) arr.sort((a, b) => a.createdAt - b.createdAt)
    return { roots, childrenOf }
  }, [chats, characterId])

  const renderTree = (chat: Chat, depth: number): React.ReactNode => {
    const kids = childrenOf.get(chat.id) ?? []
    return (
      <div key={chat.id} className="flex flex-col gap-1">
        <ChatRow
          chat={chat}
          depth={depth}
          isCurrent={chat.id === currentChatId}
          childCount={kids.length}
          onOpen={() => { openChat(chat.id); onOpenChange(false) }}
        />
        {kids.map((k) => renderTree(k, depth + 1))}
      </div>
    )
  }

  const total = chats.filter((c) => c.characterId === characterId).length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-3 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {t('u.manageChatsDialog.chatFiles')}{character ? ` · ${character.name}` : ""}
            <Badge variant="secondary" className="text-caption">{total}</Badge>
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            className="justify-start gap-2"
            onClick={() => {
              void startChatAndOpen(characterId)
              onOpenChange(false)
            }}
          >
            <ChatCenteredText className="size-4" /> {t('u.manageChatsDialog.startNewChat')}
          </Button>
          <input
            ref={chatFileRef}
            type="file"
            accept=".jsonl,.txt"
            multiple
            className="sr-only"
            onChange={(e) => { void importChats(e.target.files); e.target.value = "" }}
            aria-label={t('u.manageChatsDialog.importChatFiles')}
          />
          <Button variant="outline" size="sm" className="justify-start gap-2" onClick={() => chatFileRef.current?.click()}>
            <ArrowSquareIn className="size-4" /> {t('u.manageChatsDialog.importChat')}
          </Button>
          <Button variant="outline" size="sm" className="justify-start gap-2" onClick={() => { setLogInitial(null); setLogOpen(true) }}>
            <ClipboardText className="size-4" /> {t('u.manageChatsDialog.pasteChatLog')}
          </Button>
          <input
            ref={backupFileRef}
            type="file"
            accept=".zip"
            className="sr-only"
            onChange={(e) => { void importBackup(e.target.files); e.target.value = "" }}
            aria-label={t('u.manageChatsDialog.importBackupZip')}
          />
          <Button variant="outline" size="sm" className="justify-start gap-2" onClick={() => backupFileRef.current?.click()}>
            <BoxArrowUp className="size-4" /> {t('u.manageChatsDialog.restoreBackup')}
          </Button>
        </div>
        {/* max-h ON THE ROOT (not just the dialog): the dialog's height is
            content-sized up to a cap, and a percentage viewport height can't
            resolve against that — the viewport goes content-sized and never
            scrolls. A definite max-h here caps the viewport (max-h-[inherit])
            and scrolls; flex-1 keeps it shrinking with the dialog. */}
        <ScrollArea className="-mx-2 min-h-0 max-h-[62dvh] flex-1 px-2">
          <div className="flex flex-col gap-1 pb-1">
            {roots.map((c) => renderTree(c, 0))}
            {roots.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">{t('u.manageChatsDialog.noChatsYet')}</p>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
      {character && <ChatLogImportDialog open={logOpen} onOpenChange={setLogOpen} characterName={character.name} initial={logInitial} />}
    </Dialog>
  )
}
