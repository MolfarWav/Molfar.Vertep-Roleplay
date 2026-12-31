import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import {
  Archive as ArchiveIcon, ArrowRight, BookOpenText, CaretRight, ChatCircleText, DotsThree, Export, Folder as FolderIcon, GitBranch,
  Info, PencilSimple, Plus, PushPin, PushPinSlash, Trash,
} from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Fold } from '@/components/ui/fold'
import { ChatAvatar } from '@/components/chats/chat-avatar'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useApp, scopeBookIds } from '@/lib/store'
import { useRelativeTime, useT } from '@/hooks/use-t'
import { ChatPreviewText, MessagePreviewText } from '@/components/chat/chat-preview-text'
import { estimateTokens, formatTokens } from '@/lib/tokens'
import { memberColor } from '@/lib/dialogue-voices'
import { exportChatJSONL, exportChatTxt } from '@/lib/export'
import { isArchived, suggestArchive, unarchiveChat } from '@/lib/archive'
import { fetchLitChat, type LitChapter } from '@/components/library/litopys-api'
import { ChatRecordSheet } from '@/components/library/chat-record-sheet'
import { DEFAULT_AVATAR, cn } from '@/lib/utils'
import type { Character, Chat } from '@/lib/types'
import { messageTotal } from '@/lib/chat-page'
import { rowPersonaName } from '@/lib/chat-persona'
import { isNotStarted } from '@/lib/chat-list'
import { useAttention } from '@/lib/attention'
import { NeedsYouBadge } from '@/components/shell/needs-you-badge'

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm font-medium">{children}</dd>
    </div>
  )
}

/** A value that opens its own section (a preset, a book, a persona). The dotted underline shows it is
 *  a link without a hover, so a phone user sees it too; a missing target stays plain text. */
function GoTo({ onClick, label, children }: { onClick: () => void; label: string; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={children}
      className="max-w-full truncate rounded-sm text-left font-medium underline decoration-muted-foreground/50 decoration-dotted underline-offset-4 hover:text-cta hover:decoration-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:py-1.5"
    >
      {children}
    </button>
  )
}

/** The popup behind a cover on the Chats page: this character's (or group's) chats. The top is what one comes for, the
 *  last lines and "Continue chat"; below are the other chats, one press each; the story so far and the chat's settings
 *  wait in a fold. `children` are the page's own dialogs (rename, delete, archive): they live inside, so a press in one
 *  of them does not count as a press outside this popup. */
export function ChatStackDialog({ chats, selectedId, onSelect, onClose, onDelete, onDeleteMany, onRename, onArchive, children }: {
  /** the chats behind the cover; empty = closed */
  chats: Chat[]
  selectedId: string | null
  onSelect: (id: string) => void
  onClose: () => void
  onDelete: (id: string) => void
  onDeleteMany: (ids: string[]) => void
  onRename: (chat: Chat) => void
  onArchive: (id: string) => void
  children?: ReactNode
}) {
  const chat = chats.find((c) => c.id === selectedId) ?? chats[0]
  return (
    <Dialog open={!!chat} onOpenChange={(o) => { if (!o) onClose() }}>
      {chat && (
        <DialogContent className="block gap-0 p-0 sm:max-w-xl" data-testid="chat-stack">
          <ChatPanel chat={chat} chats={chats} onSelect={onSelect} onClose={onClose} onDelete={() => onDelete(chat.id)} onDeleteMany={onDeleteMany} onRename={() => onRename(chat)} onArchive={() => onArchive(chat.id)} />
        </DialogContent>
      )}
      {children}
    </Dialog>
  )
}

function ChatPanel({ chat, chats, onSelect, onClose, onDelete, onDeleteMany, onRename, onArchive }: {
  chat: Chat; chats: Chat[]; onSelect: (id: string) => void; onClose: () => void; onDelete: () => void; onDeleteMany: (ids: string[]) => void; onRename: () => void; onArchive: () => void
}) {
  const t = useT()
  const ago = useRelativeTime()
  const characters = useApp((s) => s.characters)
  const personas = useApp((s) => s.personas)
  const presets = useApp((s) => s.presets)
  const lorebooks = useApp((s) => s.lorebooks)
  const models = useApp((s) => s.models)
  const appModel = useApp((s) => s.model)
  const folders = useApp((s) => s.folders)
  const openChat = useApp((s) => s.openChat)
  const updateChat = useApp((s) => s.updateChat)
  const ensureChatMessages = useApp((s) => s.ensureChatMessages)
  const startChatAndOpen = useApp((s) => s.startChatAndOpen)
  const forkAndOpen = useApp((s) => s.forkAndOpen)
  const openCard = useApp((s) => s.openCard)
  const focusPreset = useApp((s) => s.focusPreset)
  const focusPersona = useApp((s) => s.focusPersona)
  const focusLorebook = useApp((s) => s.focusLorebook)
  const [chapters, setChapters] = useState<LitChapter[] | null>(null)
  const [recordOpen, setRecordOpen] = useState(false)
  // #55: Library proposals waiting per chat
  const waiting = useAttention((s) => s.litopys)

  const owner = characters.find((c) => c.id === chat.characterId)
  const isGroup = !!owner?.isGroup
  const archived = isArchived(chat)
  const members = useMemo(
    () => (isGroup ? (owner?.group?.memberIds ?? owner?.members ?? []).map((id) => characters.find((c) => c.id === id)).filter((c): c is Character => !!c) : []),
    [isGroup, owner, characters],
  )

  // the transcript (last lines, size) and the story record load when a chat is picked; the history's size and the
  // exports count every message, so the whole chat (lib/chat-page.ts)
  useEffect(() => { void ensureChatMessages(chat.id, { whole: true }) }, [chat.id, ensureChatMessages])
  useEffect(() => {
    let alive = true
    setChapters(null)
    fetchLitChat(chat.id).then((r) => { if (alive) setChapters(r.chapters ?? []) }).catch(() => { if (alive) setChapters([]) })
    return () => { alive = false }
  }, [chat.id])

  const shown = chat.messages.filter((m) => !m.picture && m.role !== 'system')
  const last = shown.slice(-2)
  const msgCount = messageTotal(chat)
  const persona = personas.find((p) => p.id === chat.personaId) ?? personas.find((p) => p.isDefault)
  const preset = presets.find((p) => p.id === chat.presetId) ?? presets.find((p) => p.isDefault)
  const modelRef = chat.model || appModel || ''
  const model = models.find((m) => m.ref === modelRef)
  const history = shown.reduce((n, m) => n + estimateTokens(m.swipes[m.activeSwipe]?.content), 0)
  const books = scopeBookIds(lorebooks, chat, characters).map((id) => lorebooks.find((b) => b.id === id)).filter((b): b is NonNullable<typeof b> => !!b)
  const chatFolders = folders.filter((f) => f.scope === 'chats')
  const lastSpeaker = [...chat.messages].reverse().find((m) => m.role === 'assistant' && !m.picture)

  const speaker = (m: Chat['messages'][number]) => {
    if (m.role === 'user') return { name: m.authorName || persona?.name || t('chats.panel.you'), color: undefined }
    const c = characters.find((x) => x.id === m.characterId)
    if (isGroup && owner && c && !c.isGroup) return { name: c.name, color: memberColor(owner, c, characters) }
    return { name: c?.name ?? owner?.name ?? '', color: c?.colors?.dialogue || undefined }
  }
  /** going somewhere else: the popup must not stay over it */
  const leave = (go: () => void) => { onClose(); go() }
  const story = (chapters ?? []).slice(-3)
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
  const firstNo = Math.max(0, (chapters?.length ?? 0) - story.length)
  const notStarted = chats.filter((c) => isNotStarted(c, isGroup))
  const started = chats.filter((c) => !notStarted.includes(c))
  const ownTitle = chat.title.trim() && chat.title.trim() !== owner?.name ? chat.title.trim() : ''
  const name = owner?.name ?? t('chats.panel.unknown')
  const settingsLine = [persona?.name, preset?.name, model?.id ?? modelRef.replace(/^c_[^/]*\//, '')].filter(Boolean).join(' · ')

  const chatRow = (c: Chat) => {
      const on = c.id === chat.id
      const title = c.title.trim() && c.title.trim() !== owner?.name ? c.title.trim() : ''
      return (
        <li key={c.id}>
          <button
            type="button"
            aria-current={on ? 'true' : undefined}
            onClick={() => onSelect(c.id)}
            onDoubleClick={() => openChat(c.id)}
            className={cn('flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', on && 'bg-accent')}
          >
            {c.pinned && <PushPin className="size-3.5 shrink-0 text-when-pinned" weight="fill" aria-label={t('chats.when.pinned')} />}
            <span className="line-clamp-1 min-w-0 flex-1 text-sm">
              {title ? <span className="font-medium">{title}</span> : <ChatPreviewText chat={c} max={100} fallback={messageTotal(c) > 0 ? name : t('chats.panel.empty')} />}
            </span>
            {(waiting[c.id] ?? 0) > 0 && <NeedsYouBadge count={waiting[c.id]!} />}
            {c.branches.length > 0 && <span className="flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground" title={t('chats.panel.branches')}><GitBranch className="size-3.5" aria-label={t('chats.panel.branches')} />{c.branches.length}</span>}
            {rowPersonaName(c, personas) && (
              <span className="max-w-28 shrink-0 truncate text-xs text-muted-foreground" data-testid="chat-row-persona">
                <span className="sr-only">{t('home.persona')}: </span>{rowPersonaName(c, personas)}
              </span>
            )}
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{t('chats.msgs', { n: messageTotal(c) })} · {ago(c.updatedAt)}</span>
          </button>
        </li>
      )
  }

  return (
    <>
      {/* the first strip also drags the popup; the window's own buttons sit at its right end */}
      <header className="flex items-start gap-3 p-4 pr-28 max-md:pr-14">
        {owner ? (
          <button
            type="button"
            onClick={() => leave(() => openCard(owner.id))}
            aria-label={t(isGroup ? 'chats.panel.openGroup' : 'chats.panel.openCard', { name })}
            className="shrink-0 rounded-md transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChatAvatar owner={owner} members={members} size={72} />
          </button>
        ) : <ChatAvatar owner={owner} members={members} size={72} />}
        <div className="min-w-0 flex-1">
          <DialogTitle className={cn('font-heading text-2xl leading-tight text-balance', isGroup && 'text-group')}>{name}</DialogTitle>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {ownTitle && <><span className="text-foreground">{ownTitle}</span> · </>}
            {t('chats.panel.messages', { n: msgCount })} · {ago(chat.updatedAt)}
            {archived && <> · <span className="font-medium text-foreground">{t('chats.panel.archivedNote')}</span></>}
          </p>
          {isGroup && (
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t('chats.panel.members')}>
              {members.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => leave(() => openCard(m.id))}
                    aria-label={t('chats.panel.openCard', { name: m.name })}
                    className="flex items-center gap-1.5 rounded-full border border-border bg-background/40 py-0.5 pl-0.5 pr-2 text-xs transition-colors hover:border-foreground/40 hover:bg-background/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-10 max-sm:pl-1.5 max-sm:pr-3"
                  >
                    <img src={m.avatar || DEFAULT_AVATAR} alt="" className="size-5 rounded-full object-cover" />
                    {m.name}
                    {owner && <span className="size-2 rounded-full" style={{ background: memberColor(owner, m, characters) }} aria-hidden="true" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 px-4 pb-4">
        <Button size="lg" onClick={() => openChat(chat.id)} className={cn('font-semibold max-sm:w-full', isGroup && 'bg-group text-group-foreground hover:bg-group/90')}>
          {archived ? <BookOpenText className="size-5" weight="fill" aria-hidden="true" /> : <ChatCircleText className="size-5" weight="fill" aria-hidden="true" />}{t(archived ? 'chats.panel.read' : 'chats.panel.continue')}
        </Button>
        {owner && (
          <Button variant="tonal" className="h-11" aria-label={t(isGroup ? 'chats.panel.newGroupChat' : 'chats.panel.newChat', { name })} onClick={() => leave(() => void startChatAndOpen(owner.id))}>
            <Plus className="size-4" weight="bold" aria-hidden="true" />{t('home.newChat')}
          </Button>
        )}
        <span className="flex items-center gap-2 sm:ml-auto">
          {!archived && (
            <Button
              variant="outline" size="icon" className="size-11" aria-pressed={!!chat.pinned}
              aria-label={t(chat.pinned ? 'chats.panel.unpin' : 'chats.panel.pin')} title={t(chat.pinned ? 'chats.panel.unpin' : 'chats.panel.pin')}
              onClick={() => updateChat(chat.id, { pinned: !chat.pinned })}
            >
              {chat.pinned ? <PushPinSlash className="size-5 text-when-pinned" weight="fill" aria-hidden="true" /> : <PushPin className="size-5" aria-hidden="true" />}
            </Button>
          )}
          {/* the one action that tidies memory, set apart from the grey buttons by its own fill (user, 2026-11-07) */}
          <Button
            variant="outline" size="icon"
            className="size-11 border-when-pinned/50 bg-when-pinned/15 text-when-pinned hover:bg-when-pinned/20 hover:text-when-pinned dark:border-when-pinned/50 dark:bg-when-pinned/15 dark:hover:bg-when-pinned/20"
            data-testid="archive-button"
            aria-label={t(archived ? 'chats.panel.unarchive' : 'chats.archive.confirm')} title={t(archived ? 'chats.panel.unarchive' : 'chats.archive.confirm')}
            onClick={archived ? () => unarchiveChat(chat.id) : onArchive}
          >
            <ArchiveIcon className="size-5" weight="fill" aria-hidden="true" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" className="size-11" size="icon" aria-label={t('chats.panel.more')}><DotsThree className="size-5" weight="bold" aria-hidden="true" /></Button>} />
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={onRename}><PencilSimple className="size-4" aria-hidden="true" />{t('chats.panel.rename')}</DropdownMenuItem>
                {lastSpeaker && (
                  <DropdownMenuItem onClick={() => leave(() => void forkAndOpen(chat.id, lastSpeaker.id))}><GitBranch className="size-4" aria-hidden="true" />{t('chats.panel.branch')}</DropdownMenuItem>
                )}
                {chatFolders.map((f) => (
                  <DropdownMenuItem key={f.id} onClick={() => { updateChat(chat.id, { folderId: chat.folderId === f.id ? null : f.id }); toast.success(chat.folderId === f.id ? t('u.chatStackDialog.removedFrom', { name: f.name }) : t('u.chatStackDialog.movedTo', { name: f.name })) }}>
                    <FolderIcon className="size-4" style={{ color: f.color }} aria-hidden="true" />
                    {chat.folderId === f.id ? t('u.chatStackDialog.removeFrom', { name: f.name }) : t('u.chatStackDialog.moveTo', { name: f.name })}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuItem onClick={() => { exportChatJSONL(chat, characters); toast.success(t('u.chatStackDialog.exportedAsJsonl')) }}><Export className="size-4" aria-hidden="true" />{t('u.chatStackDialog.exportJsonl')}</DropdownMenuItem>
                <DropdownMenuItem onClick={() => { exportChatTxt(chat, characters); toast.success(t('u.chatStackDialog.exportedAsTxt')) }}><Export className="size-4" aria-hidden="true" />{t('u.chatStackDialog.exportTxt')}</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={onDelete}><Trash className="size-4" aria-hidden="true" />{t('chats.panel.delete')}</DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
        {!archived && suggestArchive(chat) && (
          <p className="w-full text-sm text-muted-foreground" data-testid="archive-hint">{t('chats.suggest.hint')}</p>
        )}
      </div>

      {/* a fixed floor, so the list below does not jump while another chat's lines load */}
      <section className="min-h-32 border-t border-border px-4 py-3">
        <h3 className="mb-2 text-xs font-semibold text-muted-foreground">{t('chats.panel.where')}</h3>
        {last.length === 0 ? (
          <p className="text-sm text-muted-foreground">{msgCount > 0 ? t('chats.panel.loading') : t('chats.panel.empty')}</p>
        ) : (
          <div className="space-y-2.5">
            {last.map((m) => {
              const who = speaker(m)
              return (
                <div key={m.id} className="border-l-2 pl-3" style={{ borderColor: who.color ?? 'var(--border)' }}>
                  <p className={cn('text-xs font-semibold', !who.color && 'text-muted-foreground')} style={who.color ? { color: `color-mix(in oklab, ${who.color} 70%, var(--foreground))` } : undefined}>{who.name}</p>
                  <p className="line-clamp-3 text-sm leading-relaxed"><MessagePreviewText chat={chat} message={m} max={320} /></p>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {chats.length > 1 && (
        <section className="border-t border-border px-2 py-3">
          <h3 className="mb-1 px-2 text-xs font-semibold text-muted-foreground">{isGroup ? t('chats.stack.allGroup') : t('chats.stack.all', { name })} · {chats.length}</h3>
          <ul>{started.map(chatRow)}</ul>
          {notStarted.length > 0 && (
            <details className="group/unstarted mt-1" data-testid="chat-stack-unstarted">
              <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg px-2 text-sm text-muted-foreground hover:bg-accent/60 hover:text-foreground [&::-webkit-details-marker]:hidden">
                <CaretRight className="size-3.5 shrink-0 transition-transform group-open/unstarted:rotate-90" aria-hidden="true" />
                {t('chats.stack.notStarted', { n: notStarted.length })}
              </summary>
              <p className="px-2 py-1 text-xs text-muted-foreground">{t('chats.stack.notStartedHint')}</p>
              <ul>{notStarted.map(chatRow)}</ul>
              <Button variant="destructive" className="mx-2 mt-2 h-10" onClick={() => onDeleteMany(notStarted.map((c) => c.id))} data-testid="chat-stack-delete-unstarted">
                <Trash className="size-4" aria-hidden="true" />{t('chats.stack.deleteNotStarted')}
              </Button>
            </details>
          )}
        </section>
      )}

      <div className="border-t border-border p-4">
        <Fold id="chat-stack-more" title={t('chats.stack.more')} summary={settingsLine} icon={Info}>
          <section className="px-4 py-3">
            <div className="mb-2 flex items-center gap-2">
              <h3 className="flex-1 text-xs font-semibold text-muted-foreground">{t('chats.panel.story')}</h3>
              {(chapters?.length ?? 0) > 0 && (
                <button type="button" onClick={() => setRecordOpen(true)} className="flex min-h-8 items-center gap-1 text-xs text-muted-foreground hover:text-foreground max-sm:min-h-10">
                  {t('chats.panel.openRecord')}<ArrowRight className="size-3" aria-hidden="true" />
                </button>
              )}
            </div>
            {chapters === null ? (
              <p className="text-sm text-muted-foreground">{t('chats.panel.loading')}</p>
            ) : story.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('chats.panel.noStory')}</p>
            ) : (
              <ol className="space-y-2.5">
                {story.map((c, i) => (
                  <li key={c.id} className="flex max-w-prose gap-3 text-sm leading-relaxed">
                    <span className="w-7 shrink-0 font-heading text-muted-foreground">{roman[firstNo + i] ?? firstNo + i + 1}</span>
                    <span className="min-w-0">
                      {c.label && <span className="font-medium">{c.label}. </span>}
                      <span className="line-clamp-3">{c.text}</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <section className="px-4 py-3">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
              <Detail label={t('chats.panel.persona')}>
                {persona ? <GoTo onClick={() => leave(() => focusPersona(persona.id))} label={t('chats.panel.openPersona', { name: persona.name })}>{persona.name}</GoTo> : '—'}
              </Detail>
              <Detail label={t('chats.panel.preset')}>
                {preset ? <GoTo onClick={() => leave(() => focusPreset(preset.id))} label={t('chats.panel.openPreset', { name: preset.name })}>{preset.name}</GoTo> : '—'}
              </Detail>
              <Detail label={t('chats.panel.model')}>{model ? model.id : modelRef.replace(/^c_[^/]*\//, '') || '—'}</Detail>
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">{t('chats.panel.history')}</dt>
                <dd className="text-sm font-medium">
                  {chat.messages.length > 0 ? `≈ ${formatTokens(history)}${model?.context ? ` / ${formatTokens(model.context)}` : ''}` : '—'}
                </dd>
                {chat.messages.length > 0 && model?.context ? (
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <div className={cn('h-full rounded-full', history > model.context * 0.8 ? 'bg-destructive' : 'bg-muted-foreground')} style={{ width: `${Math.min(100, (history / model.context) * 100)}%` }} />
                  </div>
                ) : null}
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">{t('chats.panel.books')}</dt>
                <dd className="text-sm">
                  {books.length ? (
                    <ul className="flex flex-wrap gap-x-3 gap-y-0.5">
                      {books.map((b) => (
                        <li key={b.id} className="min-w-0 max-w-full">
                          <GoTo onClick={() => leave(() => focusLorebook(b.id))} label={t('chats.panel.openBook', { name: b.name })}>{b.name}</GoTo>
                        </li>
                      ))}
                    </ul>
                  ) : <span className="font-medium">—</span>}
                </dd>
              </div>
              {isGroup ? (
                <Detail label={t('chats.panel.turns')}>{t((chat.groupSettings?.generationMode ?? owner?.group?.generationMode) === 'narrator' ? 'chats.panel.turnsNarrator' : 'chats.panel.turnsEach')}</Detail>
              ) : (
                <Detail label={t('chats.panel.branches')}>{chat.branches.length || '—'}</Detail>
              )}
            </dl>
          </section>
        </Fold>
      </div>
      <ChatRecordSheet chat={chat} open={recordOpen} onOpenChange={setRecordOpen} />
    </>
  )
}
