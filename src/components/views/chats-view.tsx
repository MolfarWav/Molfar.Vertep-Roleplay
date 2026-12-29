import { useEffect, useMemo, useState } from 'react'
import { MagnifyingGlass, Chats, User, Users, Plus, X, Folder as FolderIcon, PushPin, CheckSquare, Square, Trash, GitBranch } from '@phosphor-icons/react'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Archive, ArrowLeft, CaretRight } from '@phosphor-icons/react'
import { isArchived, suggestArchive } from '@/lib/archive'
import { rowPersonaName } from '@/lib/chat-persona'
import { ArchiveDialog } from '@/components/chats/archive-dialog'
import { useApp } from '@/lib/store'
import { useRelativeTime, useT } from '@/hooks/use-t'
import { ChatPreviewText } from '@/components/chat/chat-preview-text'
import { ALL, NO_FILTER, chatHasCharacter, filterChats, type ChatFilter } from '@/lib/chat-filters'
import { groupChats, sortChats, stackChats, type ChatKind, type ChatSort, type TimeGroup } from '@/lib/chat-list'
import { SectionPage } from '@/components/shell/section-page'
import { ChatAvatar } from '@/components/chats/chat-avatar'
import { ChatCover } from '@/components/chats/chat-cover'
import { ChatStackDialog } from '@/components/chats/chat-stack-dialog'
import { NewChatPicker } from '@/components/chats/new-chat-picker'
import { ChatsFilter } from '@/components/chats/chats-filter'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useAttention } from '@/lib/attention'
import { NeedsYouBadge } from '@/components/shell/needs-you-badge'
import type { Character, Chat } from '@/lib/types'
import { messageTotal } from '@/lib/chat-page'

const SORT_KEY = 'rp.chats.sort'
const readSort = (): ChatSort => {
  try {
    const v = localStorage.getItem(SORT_KEY)
    return v === 'messages' || v === 'name' ? v : 'recent'
  } catch { return 'recent' }
}

/** Each time group's heading takes its own hue (tokens in globals.css). */
const GROUP_TONE: Record<TimeGroup, string> = {
  pinned: 'text-when-pinned', today: 'text-when-today', week: 'text-when-week', earlier: 'text-when-earlier',
}
const GROUP_LINE: Record<TimeGroup, string> = {
  pinned: 'bg-when-pinned/40', today: 'bg-when-today/40', week: 'bg-when-week/40', earlier: 'bg-when-earlier/40',
}

export function ChatsView() {
  const t = useT()
  const ago = useRelativeTime()
  // #55: Library proposals waiting per chat
  const waiting = useAttention((s) => s.litopys)
  const chats = useApp((s) => s.chats)
  const characters = useApp((s) => s.characters)
  const deleteChat = useApp((s) => s.deleteChat)
  const updateChat = useApp((s) => s.updateChat)
  const folders = useApp((s) => s.folders)
  const addFolder = useApp((s) => s.addFolder)
  const deleteFolder = useApp((s) => s.deleteFolder)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<ChatKind>('all')
  // the Archive chip: shows only archived chats; everything else hides them
  const [showArchive, setShowArchive] = useState(false)
  const [archiveIds, setArchiveIds] = useState<string[] | null>(null)
  const [sort, setSortState] = useState<ChatSort>(readSort)
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null)
  const [filter, setFilter] = useState<ChatFilter>(NO_FILTER)
  // the cover whose popup is open, and the chat shown in it
  const [openOwner, setOpenOwner] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // "N chats" in a card's editor lands here: on that card's popup, or, when it also plays in groups, on all its covers
  const wantsCharacter = useApp((s) => s.chatsCharacterFilter)
  useEffect(() => {
    if (!wantsCharacter) return
    const st = useApp.getState()
    const owners = new Set(st.chats.filter((c) => !isArchived(c) && chatHasCharacter(c, st.characters, wantsCharacter)).map((c) => c.characterId))
    setQuery('')
    setActiveFolderId(null)
    setSelectedId(null)
    setShowArchive(false)
    if (owners.size === 1) { setFilter(NO_FILTER); setOpenOwner([...owners][0]!) } else setFilter({ ...NO_FILTER, characterId: wantsCharacter })
    useApp.setState({ chatsCharacterFilter: null })
  }, [wantsCharacter])
  // "N chats" on a persona lands here with only that persona's chats, until its chip is removed or Chats is left
  const personaOnly = useApp((s) => s.chatsPersonaFilter)
  const personas = useApp((s) => s.personas)
  useEffect(() => () => { useApp.setState({ chatsPersonaFilter: null }) }, [])
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null)
  const [renameId, setRenameId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  // in-app folder dialog: never a native window.prompt (user feedback)
  const [folderOpen, setFolderOpen] = useState(false)
  const [folderName, setFolderName] = useState('')

  const chatFolders = folders.filter((f) => f.scope === 'chats')
  const byId = useMemo(() => new Map(characters.map((c) => [c.id, c])), [characters])
  const ownerOf = (c: Chat) => byId.get(c.characterId)
  const sizeOf = (c: Chat) => messageTotal(c)
  const setSort = (s: ChatSort) => {
    setSortState(s)
    try { localStorage.setItem(SORT_KEY, s) } catch { /* storage blocked */ }
  }

  const createFolder = () => {
    const name = folderName.trim()
    if (!name) return
    setActiveFolderId(addFolder(name, 'chats'))
    setFolderName('')
    setFolderOpen(false)
    toast.success(t('u.chatsView.folderCreated', { name }))
  }

  const live = useMemo(() => chats.filter((c) => !isArchived(c)), [chats])
  const archivedCount = chats.length - live.length
  const counts = useMemo(() => {
    const groups = live.filter((c) => byId.get(c.characterId)?.isGroup).length
    return { all: live.length, group: groups, single: live.length - groups }
  }, [live, byId])
  // the Archive chip only appears once something is archived (or while it is open)
  useEffect(() => { if (showArchive && archivedCount === 0) setShowArchive(false) }, [showArchive, archivedCount])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = filterChats(chats.filter((c) => isArchived(c) === showArchive), characters, filter)
      .filter((c) => !personaOnly || c.personaId === personaOnly)
      .filter((c) => !activeFolderId || c.folderId === activeFolderId)
      .filter((c) => kind === 'all' || (kind === 'group') === !!byId.get(c.characterId)?.isGroup)
      .filter((c) => {
        if (!q) return true
        const owner = byId.get(c.characterId)
        return c.title.toLowerCase().includes(q) || !!owner?.name.toLowerCase().includes(q) || (c.preview ?? '').toLowerCase().includes(q)
      })
    return sortChats(list, sort, (c) => messageTotal(c), (c) => byId.get(c.characterId)?.name ?? '')
  }, [chats, characters, query, activeFolderId, filter, kind, sort, byId, personaOnly, showArchive])
  const stacks = useMemo(() => stackChats(filtered, (c) => c.characterId), [filtered])
  // the list with ticks, one row per chat: only while selecting
  const sections = useMemo(() => (selecting ? groupChats(filtered, sort) : []), [selecting, filtered, sort])

  // big portraits are sent when a screen asks for them
  const wantAvatars = useApp((s) => s.wantAvatars)
  useEffect(() => { wantAvatars(stacks.map((s) => s.ownerId)) }, [stacks, wantAvatars])

  // the popup lists every chat behind the cover, also those the search or a filter leaves out
  const openChats = useMemo(() => {
    const mine = openOwner === null ? [] : chats.filter((c) => c.characterId === openOwner && isArchived(c) === showArchive)
    return stackChats(sortChats(mine, 'recent', () => 0, () => ''), (c) => c.characterId)[0]?.chats ?? []
  }, [chats, openOwner, showArchive])

  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const stopSelecting = () => { setSelecting(false); setPicked(new Set()) }
  const membersOf = (owner: Character | undefined): Character[] => owner?.isGroup
    ? (owner.group?.memberIds ?? owner.members ?? []).map((id) => byId.get(id)).filter((c): c is Character => !!c)
    : []
  const [picking, setPicking] = useState(false)
  const narrowed = !!query.trim() || kind !== 'all' || !!activeFolderId || !!personaOnly || filter.characterId !== ALL || filter.personaId !== ALL

  // one chat or none: nothing to search, sort or filter yet (a folder or a set filter keeps its controls)
  const few = live.length < 2 && !narrowed && !showArchive && chatFolders.length === 0 && !selecting
  const none = live.length === 0 && !showArchive && !narrowed

  const row = (chat: Chat) => {
    const owner = ownerOf(chat)
    const isGroup = !!owner?.isGroup
    const members = membersOf(owner)
    const ticked = picked.has(chat.id)
    return (
      <li key={chat.id}>
        <button
          type="button"
          onClick={() => toggle(chat.id)}
          aria-pressed={ticked}
          className={cn('flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent/50 md:px-8', ticked && 'bg-accent/60')}
        >
          {ticked
            ? <CheckSquare className="size-5 shrink-0 text-cta" weight="fill" aria-hidden="true" />
            : <Square className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
          <ChatAvatar owner={owner} members={members} size={42} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-sm font-medium">
              <span className={cn('truncate', isGroup && 'text-group')}>{owner?.name ?? t('chats.panel.unknown')}</span>
              {isGroup && (
                <span className="flex shrink-0 items-center gap-0.5 rounded-full border border-group/50 px-1.5 text-caption text-group">
                  <Users className="size-2.5" weight="bold" aria-hidden="true" />{members.length}
                  <span className="sr-only">{t('chats.panel.groupChat')}</span>
                </span>
              )}
              {chat.branches.length > 0 && (
                <Badge variant="outline" className="gap-1 px-1 text-caption"><GitBranch className="size-3" aria-hidden="true" />{chat.branches.length}</Badge>
              )}
              {suggestArchive(chat) && (
                <span className="flex shrink-0 items-center gap-1 rounded-full border border-when-pinned/50 px-1.5 text-xs text-when-pinned" data-testid="archive-suggest">
                  <Archive className="size-3" aria-hidden="true" />{t('chats.suggest.mark')}
                </span>
              )}
            </span>
            <span className="line-clamp-1 text-xs text-muted-foreground">
              {/* a title that only repeats the character's name says nothing: show the last words instead */}
              {chat.title.trim() && chat.title.trim() !== owner?.name && <><span className="text-foreground/90">{chat.title}</span> · </>}
              <ChatPreviewText chat={chat} max={120} fallback={t('chats.none')} />
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-0.5 text-xs">
            {(waiting[chat.id] ?? 0) > 0 && (
              <span className="flex items-center gap-1" title={t('attn.chatWaiting', { n: waiting[chat.id]! })}>
                <NeedsYouBadge count={waiting[chat.id]!} />
                <span className="sr-only">{t('attn.chatWaiting', { n: waiting[chat.id]! })}</span>
              </span>
            )}
            {chat.pinned && <PushPin className="size-3.5 text-when-pinned" weight="fill" aria-label={t('chats.when.pinned')} />}
            <span className="font-medium text-foreground/85">{ago(chat.updatedAt)}</span>
            <span className="text-foreground/65">{t('chats.msgs', { n: sizeOf(chat) })}</span>
            {rowPersonaName(chat, personas) && (
              <span className="max-w-28 truncate text-foreground/65" data-testid="chat-row-persona">
                <span className="sr-only">{t('home.persona')}: </span>{rowPersonaName(chat, personas)}
              </span>
            )}
          </span>
        </button>
      </li>
    )
  }

  const showAll = () => { setQuery(''); setKind('all'); setActiveFolderId(null); setFilter(NO_FILTER); useApp.setState({ chatsPersonaFilter: null }) }
  const newFolder = () => { setFolderName(''); setFolderOpen(true) }
  const KINDS = [['all', Chats], ['single', User], ['group', Users]] as const

  const toolbar = (
    <div className="shrink-0 space-y-3 border-b border-border px-4 py-3 md:px-8">
      <div className="flex flex-wrap items-center gap-2">
        {!few && <div className="relative min-w-0 flex-1 basis-40 md:max-w-sm">
          <MagnifyingGlass className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('chats.search')} className="h-10 pl-9 text-sm" aria-label={t('chats.search')} />
        </div>}
        {/* the one loud primary action of the screen (docs/UI-CATALOG.md button ladder); with no chats it stands in the empty state */}
        {!none && <Button size="lg" className={cn('h-10 font-semibold md:order-last', few && 'ml-auto')} onClick={() => setPicking(true)}>
          <Plus weight="bold" aria-hidden="true" />{t('home.newChat')}
        </Button>}
        {(!few || archivedCount > 0) && <span className="flex flex-wrap items-center gap-2 max-md:w-full md:ml-auto">
          {!few && <>
          <ChatsFilter sort={sort} onSort={setSort} filter={filter} onFilter={setFilter} onNewFolder={newFolder} />
          <Button variant={selecting ? 'tonal' : 'outline'} className="h-10 gap-1.5" aria-pressed={selecting} onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>
            <CheckSquare aria-hidden="true" weight={selecting ? 'fill' : 'regular'} />{selecting ? t('chats.done') : t('chats.select')}
          </Button>
          </>}
          {(archivedCount > 0 || showArchive) && (
            <button
              type="button"
              aria-pressed={showArchive}
              data-testid="archive-entry"
              onClick={() => { setShowArchive((v) => !v); setOpenOwner(null); setPicked(new Set()) }}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-when-pinned/50 bg-when-pinned/15 px-3 text-sm font-medium text-when-pinned hover:bg-when-pinned/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showArchive ? <ArrowLeft className="size-4 shrink-0" aria-hidden="true" /> : <Archive className="size-4 shrink-0" weight="fill" aria-hidden="true" />}
              {showArchive ? t('chats.archive.back') : <>{t('chats.kind.archive')} <span className="tabular-nums">{archivedCount}</span></>}
            </button>
          )}
        </span>}
      </div>
      {/* what kind, then the folders: one row that scrolls sideways on a phone */}
      {!few && <div role="group" aria-label={t('home.filterBy')} data-testid="chats-filter-row" className="-mx-4 flex items-center gap-1.5 overflow-x-auto overscroll-x-contain px-4 [scrollbar-width:none] md:-mx-8 md:px-8 [&::-webkit-scrollbar]:hidden">
        {KINDS.map(([k, Icon]) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={cn(
              'flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:h-10',
              kind === k
                ? k === 'group' ? 'border-group/50 bg-group/20 font-semibold text-group' : 'border-cta/50 bg-cta/15 font-semibold text-foreground'
                : 'border-transparent text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            <Icon className={cn('size-4', k === 'group' && 'text-group')} weight={kind === k ? 'fill' : 'regular'} aria-hidden="true" />
            {t(`chats.kind.${k}` as Parameters<typeof t>[0])}
            <span className="tabular-nums">{counts[k]}</span>
          </button>
        ))}
        {chatFolders.length > 0 && <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-border" />}
        {chatFolders.map((f) => (
          <span key={f.id} className="flex shrink-0 items-center">
            <button
              type="button"
              aria-pressed={activeFolderId === f.id}
              onClick={() => setActiveFolderId(activeFolderId === f.id ? null : f.id)}
              className={`flex h-8 items-center gap-1.5 rounded-full border pl-2.5 text-xs max-sm:h-10 ${activeFolderId === f.id ? 'border-cta bg-cta/10 text-cta pr-1' : 'border-border text-muted-foreground hover:text-foreground pr-2.5'}`}
            >
              <FolderIcon className="size-3" style={{ color: f.color }} aria-hidden="true" />
              {f.name}
              <span className="tabular-nums">{live.filter((c) => c.folderId === f.id).length}</span>
              {activeFolderId === f.id && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={t('u.chatsView.deleteFolderAria', { name: f.name })}
                  className="rounded-full p-0.5 hover:bg-accent"
                  onClick={(e) => { e.stopPropagation(); deleteFolder(f.id); setActiveFolderId(null); toast.success(t('u.chatsView.folderDeleted')) }}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); deleteFolder(f.id); setActiveFolderId(null) } }}
                >
                  <X className="size-3" aria-hidden="true" />
                </span>
              )}
            </button>
          </span>
        ))}
        {personaOnly && (
          <button
            type="button"
            onClick={() => useApp.setState({ chatsPersonaFilter: null })}
            className="flex h-8 w-fit max-w-full items-center gap-1 rounded-full bg-accent px-2.5 text-xs text-accent-foreground max-sm:h-10"
            aria-label={t('chats.personaChipRemove')}
            data-testid="chats-persona-chip"
          >
            <span className="truncate">{t('chats.personaChip', { name: personas.find((p) => p.id === personaOnly)?.name ?? '?' })}</span>
            <X className="size-3 shrink-0" aria-hidden="true" />
          </button>
        )}
        {/* a picked character or persona stays in sight, with its own cross */}
        {([['characterId', byId.get(filter.characterId)?.name], ['personaId', personas.find((p) => p.id === filter.personaId)?.name]] as const).map(([key, name]) => filter[key] !== ALL && (
          <button
            key={key}
            type="button"
            onClick={() => setFilter({ ...filter, [key]: ALL })}
            aria-label={t('chats.filterRemove', { name: name ?? '?' })}
            className="flex h-8 max-w-48 shrink-0 items-center gap-1 rounded-full border border-cta/50 bg-cta/15 px-2.5 text-xs font-medium max-sm:h-10"
          >
            <span className="truncate">{name ?? '?'}</span><X className="size-3 shrink-0" aria-hidden="true" />
          </button>
        ))}
      </div>}
    </div>
  )

  const body = none ? (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><Chats aria-hidden="true" /></EmptyMedia>
        <EmptyTitle>{t('chats.noneTitle')}</EmptyTitle>
        <EmptyDescription>{t('chats.noneHint')}</EmptyDescription>
      </EmptyHeader>
      <Button size="lg" className="h-11 font-semibold" onClick={() => setPicking(true)} data-testid="chats-first">
        <Plus weight="bold" aria-hidden="true" />{t('home.newChat')}
      </Button>
    </Empty>
  ) : filtered.length === 0 ? (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><Chats aria-hidden="true" /></EmptyMedia>
        <EmptyTitle>{t('chats.emptyTitle')}</EmptyTitle>
        <EmptyDescription>{t('chats.emptyHint')}</EmptyDescription>
      </EmptyHeader>
      {narrowed && <Button variant="outline" className="max-sm:h-10" onClick={showAll}>{t('chats.filterClear')}</Button>}
    </Empty>
  ) : selecting ? (
    sections.map((sec) => (
      <section key={sec.key} aria-label={sec.key === 'all' ? undefined : t(`chats.when.${sec.key}`)}>
        {sec.key !== 'all' && (
          <h3 className={cn('flex items-center gap-2 px-4 pb-1 pt-3.5 text-xs font-semibold md:px-8', GROUP_TONE[sec.key])}>
            {sec.key === 'pinned' && <PushPin className="size-3.5" weight="fill" aria-hidden="true" />}
            {t(`chats.when.${sec.key}`)}
            <span className="tabular-nums font-normal">{sec.chats.length}</span>
            <span className={cn('h-px flex-1', GROUP_LINE[sec.key])} aria-hidden="true" />
          </h3>
        )}
        <ul className="max-w-5xl">{sec.chats.map(row)}</ul>
      </section>
    ))
  ) : (
    <ul data-testid="chats-shelf" className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.25rem),1fr))] gap-3 px-4 pb-6 pt-3 md:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] md:gap-4 md:px-8">
      {stacks.map((stack) => {
        const owner = byId.get(stack.ownerId)
        return (
          <ChatCover
            key={stack.ownerId}
            owner={owner}
            members={membersOf(owner)}
            chats={stack.chats}
            waiting={stack.chats.reduce((n, c) => n + (waiting[c.id] ?? 0), 0)}
            onOpen={(id) => { setSelectedId(id); setOpenOwner(stack.ownerId) }}
            onContinue={(id) => useApp.getState().openChat(id)}
          />
        )
      })}
    </ul>
  )

  return (
    <SectionPage section="chats" count={live.length} hideOnPhone>
      <div className="flex h-full min-h-0 flex-col">
        {!(none && archivedCount === 0) && toolbar}
        <ScrollArea className="min-h-0 flex-1">{body}</ScrollArea>
        {selecting && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border bg-card px-4 py-2.5">
            <span className="flex-1 text-sm text-muted-foreground">{t('chats.selected', { n: picked.size })}</span>
            <Button variant="ghost" size="sm" className="max-sm:h-10" onClick={() => setPicked(picked.size === filtered.length ? new Set() : new Set(filtered.map((c) => c.id)))}>
              {picked.size === filtered.length ? t('chats.selectNone') : t('chats.selectAll')}
            </Button>
            {chatFolders.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="secondary" size="sm" className="max-sm:h-10" disabled={!picked.size}><FolderIcon className="size-4" aria-hidden="true" />{t('chats.moveTo')}</Button>} />
                <DropdownMenuContent align="end">
                  <DropdownMenuGroup>
                    {chatFolders.map((f) => (
                      <DropdownMenuItem key={f.id} onClick={() => { for (const id of picked) updateChat(id, { folderId: f.id }); toast.success(t('u.chatsView.movedTo', { name: f.name })); stopSelecting() }}>
                        <FolderIcon className="size-4" style={{ color: f.color }} aria-hidden="true" />{f.name}
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuItem onClick={() => { for (const id of picked) updateChat(id, { folderId: null }); stopSelecting() }}>{t('chats.noFolder')}</DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <Button
              variant="secondary"
              size="sm"
              className="max-sm:h-10"
              disabled={!picked.size}
              onClick={() => {
                if (showArchive) { for (const id of picked) updateChat(id, { archived: false }); toast.success(t('chats.unarchived')); stopSelecting() } else setArchiveIds([...picked])
              }}
            >
              <Archive className="size-4" aria-hidden="true" />{showArchive ? t('chats.panel.unarchive') : t('chats.archive.confirm')}
            </Button>
            <Button variant="destructive" size="sm" className="max-sm:h-10" disabled={!picked.size} onClick={() => setConfirmIds([...picked])}>
              <Trash className="size-4" aria-hidden="true" />{t('chats.panel.delete')}
            </Button>
          </div>
        )}
      </div>

      <NewChatPicker open={picking} onOpenChange={setPicking} />

      <ChatStackDialog
        chats={openChats}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onClose={() => setOpenOwner(null)}
        onDelete={(id) => setConfirmIds([id])}
        onDeleteMany={setConfirmIds}
        onRename={(chat) => { setRenameId(chat.id); setRenameValue(chat.title) }}
        onArchive={(id) => setArchiveIds([id])}
      >
        <Dialog open={folderOpen} onOpenChange={setFolderOpen}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader><DialogTitle>{t('chats.folderTitle')}</DialogTitle></DialogHeader>
            <Input
              autoFocus
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return
                if (e.key === 'Enter') { e.preventDefault(); createFolder() }
              }}
              placeholder={t('chats.folderName')}
              aria-label={t('chats.folderName')}
            />
            <DialogFooter>
              <Button variant="ghost" onClick={() => setFolderOpen(false)}>{t('chats.cancel')}</Button>
              <Button onClick={createFolder} disabled={!folderName.trim()}>{t('chats.folderCreate')}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ArchiveDialog ids={archiveIds} onClose={() => { setArchiveIds(null); stopSelecting() }} />

        <AlertDialog open={!!confirmIds} onOpenChange={(o) => !o && setConfirmIds(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('chats.deleteTitle', { n: confirmIds?.length ?? 1 })}</AlertDialogTitle>
              <AlertDialogDescription>{t('chats.deleteDesc')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('chats.cancel')}</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => {
                  for (const id of confirmIds ?? []) deleteChat(id)
                  toast.success(t('chats.deleted', { n: confirmIds?.length ?? 1 }))
                  setConfirmIds(null)
                  stopSelecting()
                }}
              >
                {t('chats.panel.delete')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <Dialog open={!!renameId} onOpenChange={(o) => !o && setRenameId(null)}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader><DialogTitle>{t('chats.renameTitle')}</DialogTitle></DialogHeader>
            <Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} aria-label={t('chats.renameTitle')} />
            <DialogFooter>
              <Button onClick={() => { if (renameId) updateChat(renameId, { title: renameValue }); setRenameId(null); toast.success(t('u.chatsView.renamed')) }}>{t('chats.save')}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </ChatStackDialog>
    </SectionPage>
  )
}
