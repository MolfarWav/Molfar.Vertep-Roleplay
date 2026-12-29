import { Fragment, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import {
  ArrowLeft,
  Star,
  Chats,
  Info,
  Users,
  ChatCircleDots,
  BookOpenText,
  ArrowsLeftRight,
  Books,
  ChatCircleText,
  CaretUp,
  CaretDown,
  X,
  Plus,
  PencilSimple,
  MagnifyingGlass,
  Trash,
  FilmSlate,
  SpeakerSlash,
  SquaresFour,
  DotsSixVertical,
} from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { useApp } from '@/lib/store'
import { fileToDataUrl } from '@/lib/engine'
import { ScrollStrip } from '@/components/ui/scroll-strip'
import { DEFAULT_AVATAR, cn } from '@/lib/utils'
import { cardTalkativeness, guessTalkativeness } from '@/lib/talkativeness'
import { useT } from '@/hooks/use-t'
import { LayoutBar, useLayoutMode, useUk } from '@/components/ui/layout-grid'
import { TabBlocks, TabWiden, useTabWidth } from '@/components/ui/tab-blocks'
import { CharacterBooks } from '@/components/character/character-books'
import { OpeningGenerator, ScenarioGenerator, useSceneDraft } from '@/components/groups/scene-generate'
import { AnswerBackField, DynamicsFields, VoiceFields } from '@/components/groups/dynamics-fields'
import { GroupDirectionTab } from '@/components/groups/group-direction'
import { SameNews } from '@/components/groups/same-news'
import type { Character, Chat, GroupConfig, GroupMemberSettings } from '@/lib/types'

const COLORS = ['#e06c75', '#e5c07b', '#98c379', '#56b6c2', '#61afef', '#c678dd', '#d19a66', '#abb2bf']

function MemberCollage({ members, size = 32, className }: { members: Character[]; size?: number; className?: string }) {
  const shown = members.slice(0, 4)
  return (
    <div
      className={cn('grid grid-cols-2 overflow-hidden rounded-md bg-muted', shown.length > 2 ? 'grid-rows-2' : 'grid-rows-1', className)}
      style={{ width: size, height: size }}
    >
      {shown.map((m, i) => (
        <img
          key={m.id}
          src={m.avatar || DEFAULT_AVATAR}
          alt=""
          className={cn('size-full min-h-0 min-w-0 object-cover', shown.length === 3 && i === 0 && 'row-span-2')}
        />
      ))}
    </div>
  )
}

/** Local value while dragging; one write when the thumb is released. */
function TalkSlider({ value, onCommit }: { value: number; onCommit: (v: number) => void }) {
  const [v, setV] = useState(value)
  const num = (x: number | readonly number[]) => (Array.isArray(x) ? x[0] : (x as number)) ?? 0
  return (
    <Slider
      // the group hue, like the member's talkativeness chip
      className="[--primary:var(--group)] [--ring:var(--group)]"
      value={[v]}
      min={0}
      max={1}
      step={0.05}
      onValueChange={(x) => setV(num(x))}
      onValueCommitted={(x) => onCommit(Math.round(num(x) * 100) / 100)}
    />
  )
}

export function GroupEditor({ group, onClose }: { group: Character; onClose: () => void }) {
  const g = group.group!
  const t = useT()

  const characters = useApp((s) => s.characters)
  const chats = useApp((s) => s.chats)
  const updateGroup = useApp((s) => s.updateGroup)
  const updateCharacter = useApp((s) => s.updateCharacter)
  const reorderGroupMember = useApp((s) => s.reorderGroupMember)
  const deleteCharacter = useApp((s) => s.deleteCharacter)
  const startChatAndOpen = useApp((s) => s.startChatAndOpen)
  const openChat = useApp((s) => s.openChat)
  const newGroup = useApp((s) => s.newGroupId === group.id)
  const dismissNewGroup = useApp((s) => s.dismissNewGroup)
  const deleteChat = useApp((s) => s.deleteChat)

  const byId = useMemo(() => new Map(characters.map((c) => [c.id, c])), [characters])
  const members = useMemo(
    () => g.memberIds.map((id) => byId.get(id)).filter((c): c is Character => Boolean(c)),
    [g.memberIds, byId],
  )
  const groupChats = useMemo(
    () =>
      chats
        .filter((ch): ch is Chat => ch.characterId === group.id)
        .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)),
    [chats, group.id],
  )

  const fileRef = useRef<HTMLInputElement>(null)

  const [draftName, setDraftName] = useState(group.name)
  const [draftTags, setDraftTags] = useState(() => (g.tags ?? []).join(', '))
  const [draftNote, setDraftNote] = useState(g.note ?? '')
  const [draftScenario, setDraftScenario] = useState(g.scenario ?? '')
  const [draftOpenings, setDraftOpenings] = useState<string[]>(g.openings ?? [])
  const scene = useSceneDraft(group.id)

  const [draftDelay, setDraftDelay] = useState(String(g.autoDelaySec ?? 5))
  const [openMember, setOpenMember] = useState<string | null>(null)
  const [tab, setTab] = useState('overview')
  const widthKey = 'vertep.layout.v2.group.width.' + tab
  const layout = useLayoutMode('group.' + tab, [widthKey])
  const tabWidth = useTabWidth(widthKey)
  const uk = useUk()
  // members are dragged into place; a press that did not move is a click and opens the member
  const [drag, setDrag] = useState<{ id: string; order: string[] } | null>(null)
  const moved = useRef(false)
  const stopDrag = useRef(() => {})
  useEffect(() => () => stopDrag.current(), [])
  const startDrag = (e: PointerEvent<HTMLElement>, id: string) => {
    moved.current = false
    const target = e.target as HTMLElement
    if (e.button !== 0 || target.closest('[data-no-drag]')) return
    // a finger scrolls the list, so on touch only the grip drags
    if (e.pointerType !== 'mouse' && !target.closest('[data-grip]')) return
    e.preventDefault()
    const from = { x: e.clientX, y: e.clientY }
    let order = [...g.memberIds]
    const move = (ev: globalThis.PointerEvent) => {
      if (!moved.current && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 6) return
      moved.current = true
      const over = document.elementsFromPoint(ev.clientX, ev.clientY)
        .map((el) => el.closest<HTMLElement>('[data-member]')?.dataset.member).find(Boolean)
      if (over && over !== id) {
        const at = order.indexOf(over)
        order = order.filter((key) => key !== id)
        order.splice(at, 0, id)
      }
      setDrag({ id, order })
    }
    const up = () => {
      stopDrag.current()
      setDrag(null)
      if (moved.current && order.join() !== g.memberIds.join()) updateGroup(group.id, { memberIds: order })
    }
    stopDrag.current = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      stopDrag.current = () => {}
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  const [addOpen, setAddOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [warnRemove, setWarnRemove] = useState<string | null>(null)

  const tabs = [
    { id: 'overview', icon: Info, label: t('group.ed.overview') },
    { id: 'members', icon: Users, label: t('group.ed.members') },
    { id: 'scene', icon: BookOpenText, label: t('group.ed.scene') },
    { id: 'turns', icon: ArrowsLeftRight, label: t('group.ed.turns') },
    { id: 'direction', icon: FilmSlate, label: t('group.ed.direction') },
    { id: 'lore', icon: Books, label: t('group.ed.lore') },
    { id: 'chats', icon: ChatCircleText, label: t('group.ed.chats') },
  ]

  const saveName = () => {
    const v = draftName.trim()
    if (!v) {
      setDraftName(group.name)
      return
    }
    if (v !== group.name) {
      updateCharacter(group.id, { name: v })
    }
  }

  const saveTags = () => {
    const arr = draftTags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const prev = g.tags ?? []
    if (JSON.stringify(arr) !== JSON.stringify(prev)) {
      updateGroup(group.id, { tags: arr })
    }
  }

  const saveNote = () => {
    if (draftNote !== (g.note ?? '')) {
      updateGroup(group.id, { note: draftNote })
    }
  }

  const handlePictureChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const url = await fileToDataUrl(file)
      updateCharacter(group.id, { avatar: url })
    } catch {
      toast.error(t('group.ed.pictureFail'))
    }
    e.target.value = ''
  }

  const toggleFavorite = () => {
    updateCharacter(group.id, { favorite: !group.favorite })
  }

  const patchMemberSetting = (id: string, patch: Partial<GroupMemberSettings>) => {
    const ms = g.memberSettings ?? {}
    updateGroup(group.id, { memberSettings: { ...ms, [id]: { ...ms[id], ...patch } } })
  }

  const resetMemberKey = (id: string, key: keyof GroupMemberSettings) => {
    const ms = { ...(g.memberSettings ?? {}) }
    if (!ms[id]) return
    const copy = { ...ms[id] }
    delete copy[key]
    if (Object.keys(copy).length === 0) {
      delete ms[id]
    } else {
      ms[id] = copy
    }
    updateGroup(group.id, { memberSettings: ms })
  }

  const toggleMute = (id: string) => {
    const muted = g.mutedIds ?? []
    const next = muted.includes(id) ? muted.filter((m) => m !== id) : [...muted, id]
    updateGroup(group.id, { mutedIds: next })
  }

  const removeMember = (id: string) => {
    const nextIds = g.memberIds.filter((m) => m !== id)
    if (nextIds.length < 1) return
    const nextMuted = (g.mutedIds ?? []).filter((m) => m !== id)
    const nextSettings = { ...(g.memberSettings ?? {}) }
    delete nextSettings[id]
    updateGroup(group.id, { memberIds: nextIds, mutedIds: nextMuted, memberSettings: nextSettings })
    setWarnRemove(null)
  }

  const askRemove = (id: string) => {
    if (g.memberIds.length <= 2) {
      setWarnRemove(id)
    } else {
      removeMember(id)
    }
  }

  const addMember = (id: string) => {
    updateGroup(group.id, { memberIds: [...g.memberIds, id] })
    setAddOpen(false)
    setSearch('')
  }

  const saveDelay = () => {
    const n = Math.min(120, Math.max(1, Math.round(Number(draftDelay)) || (g.autoDelaySec ?? 5)))
    setDraftDelay(String(n))
    if (n !== (g.autoDelaySec ?? 5)) updateGroup(group.id, { autoDelaySec: n })
  }

  const saveScenario = () => {
    if (draftScenario !== (g.scenario ?? '')) {
      updateGroup(group.id, { scenario: draftScenario })
    }
  }

  const updateOpeningDraft = (i: number, text: string) => {
    const next = [...draftOpenings]
    next[i] = text
    setDraftOpenings(next)
  }

  /** The server keeps only filled openings; empty rows live in the draft until typed into. */
  const persistOpenings = (drafts: string[]) => {
    const next = drafts.filter((x) => x.trim() !== '')
    if (JSON.stringify(next) !== JSON.stringify(g.openings ?? [])) updateGroup(group.id, { openings: next })
  }

  const saveOpening = () => persistOpenings(draftOpenings)

  const deleteOpening = (i: number) => {
    const drafts = draftOpenings.filter((_, idx) => idx !== i)
    setDraftOpenings(drafts)
    persistOpenings(drafts)
  }

  const addOpening = () => setDraftOpenings([...draftOpenings, ''])

  const greetingLabel = (text: string, index?: number) => {
    const first = text.trim().slice(0, 40).replace(/\s+/g, ' ')
    const suffix = text.trim().length > 40 ? '…' : ''
    if (index === undefined) return t('group.ed.openingFirst', { text: first + suffix })
    return t('group.ed.openingGreeting', { n: index, text: first + suffix })
  }

  const candidates = useMemo(
    () => characters.filter((c) => !c.isGroup && !g.memberIds.includes(c.id)),
    [characters, g.memberIds],
  )
  const filtered = useMemo(
    () => candidates.filter((c) => c.name.toLowerCase().includes(search.toLowerCase())),
    [candidates, search],
  )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <Button variant="ghost" size="sm" onClick={() => { dismissNewGroup(); onClose() }} aria-label={t('group.ed.back')}>
          <ArrowLeft className="size-4" aria-hidden="true" />
        </Button>

        {g.avatar ? (
          <img src={g.avatar} alt="" className="size-8 rounded-md object-cover" />
        ) : (
          <MemberCollage members={members} size={32} />
        )}

        <h1 className="min-w-0 max-w-40 truncate text-sm font-semibold sm:max-w-xs">{group.name}</h1>

        <Badge variant="secondary">{t('group.ed.membersCount', { n: g.memberIds.length })}</Badge>
        <Badge variant="outline">{t('group.ed.chatsCount', { n: groupChats.length })}</Badge>

        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5">
          <Button variant={layout.editing ? 'tonal' : 'outline'} size="sm" className="max-md:h-10" onClick={layout.toggle} aria-pressed={layout.editing} data-testid="group-arrange">
            <SquaresFour className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t('u.groupEditor.customize')}</span>
            <span className="sr-only sm:hidden">{t('u.groupEditor.customizeLayout')}</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={toggleFavorite} aria-pressed={group.favorite}>
            <Star
              weight={group.favorite ? 'fill' : 'regular'}
              className={cn('size-4', group.favorite && 'text-amber-500')}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">
              {t(group.favorite ? 'group.ed.unfavorite' : 'group.ed.favorite')}
            </span>
          </Button>

          <Button size="sm" onClick={() => { dismissNewGroup(); void startChatAndOpen(group.id) }} data-testid="group-start-chat">
            <Chats className="size-4" aria-hidden="true" />
            {t('group.ed.startChat')}
          </Button>
        </div>
      </header>

      {newGroup && (
        <div role="status" className="mx-3 mt-2 flex items-start gap-2 rounded-lg border border-cta/40 bg-cta/10 px-3 py-2 text-sm" data-testid="new-group-banner">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1">{t('group.ed.newBanner')}</p>
          <Button variant="ghost" size="sm" className="shrink-0 max-md:h-10" onClick={dismissNewGroup}>{t('group.ed.newBannerDismiss')}</Button>
        </div>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(String(v))} className="flex min-h-0 flex-1 flex-col">
        <div className="max-w-full py-2">
        <ScrollStrip className="px-3">
          <TabsList className="h-auto w-max flex-nowrap gap-1.5 bg-transparent p-0 group-data-horizontal/tabs:h-auto">
            {tabs.map(({ id, icon: Icon, label }) => (
              <TabsTrigger key={id} value={id} data-testid={`group-tab-${id}`}
                className="h-10 flex-none gap-2 rounded-lg border border-border bg-card px-3 text-sm text-foreground shadow-sm after:hidden hover:border-group/60 data-active:border-group data-active:bg-group/20 data-active:text-foreground dark:text-foreground dark:data-active:border-group dark:data-active:bg-group/25 dark:data-active:text-foreground">
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </ScrollStrip>
        </div>
        {layout.editing && <LayoutBar mode={layout} />}

        <ScrollArea className="min-h-0 flex-1">
          <TabWiden.Provider value={tabWidth.widen}>
          <fieldset ref={tabWidth.ref} style={tabWidth.style} className="m-0 mx-auto w-full min-w-0 max-w-3xl border-0 p-0">
          <TabsContent value="overview" className="px-3 pb-6">
            <TabBlocks mode={layout} items={[
              { id: 'picture', label: t('group.ed.changePicture'), content: (
                <div className="space-y-1.5">
            <div className="flex items-center gap-4">
              {g.avatar ? (
                <img src={g.avatar} alt="" className="size-32 rounded-lg object-cover" />
              ) : (
                <MemberCollage members={members} size={128} className="rounded-lg" />
              )}
              <div className="flex flex-col gap-2">
                <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
                  <PencilSimple className="size-3.5" aria-hidden="true" />
                  {t('group.ed.changePicture')}
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handlePictureChange}
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => updateCharacter(group.id, { avatar: '' })}
                >
                  {t('group.ed.useMemberPortraits')}
                </Button>
              </div>
            </div>
                </div>
              ) },
              { id: 'name', label: t('group.ed.name'), content: (
                <div className="space-y-1.5">
            <div className="space-y-1.5">
              <Label htmlFor="group-name">{t('group.ed.name')}</Label>
              <Input
                id="group-name"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={saveName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                }}
              />
            </div>
                </div>
              ) },
              { id: 'tags', label: t('group.ed.tags'), content: (
                <div className="space-y-1.5">
            <div className="space-y-1.5">
              <Label htmlFor="group-tags">{t('group.ed.tags')}</Label>
              <Input
                id="group-tags"
                value={draftTags}
                onChange={(e) => setDraftTags(e.target.value)}
                onBlur={saveTags}
                placeholder={t('group.ed.tagsHint')}
              />
              <p className="text-xs text-muted-foreground">{t('group.ed.tagsHint')}</p>
            </div>
                </div>
              ) },
              { id: 'note', label: t('group.ed.note'), content: (
                <div className="space-y-1.5">
            <div className="space-y-1.5">
              <Label htmlFor="group-note">{t('group.ed.note')}</Label>
              <Textarea
                id="group-note"
                rows={4}
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                onBlur={saveNote}
              />
              <p className="text-xs text-muted-foreground">{t('group.ed.noteHint')}</p>
            </div>
                </div>
              ) },
            ]} />
          </TabsContent>

          <TabsContent value="members" className="px-3 pb-6">
            <TabBlocks mode={layout} items={[
              { id: 'list', label: t('group.ed.members'), content: (
                <div className="space-y-1.5">
            <p
              className={cn('text-xs', members.length > 0 && members.every((m) => (g.mutedIds ?? []).includes(m.id)) ? 'font-medium text-destructive' : 'text-muted-foreground')}
              data-testid="group-mute-hint"
              role={members.length > 0 && members.every((m) => (g.mutedIds ?? []).includes(m.id)) ? 'alert' : undefined}
            >
              {members.length > 0 && members.every((m) => (g.mutedIds ?? []).includes(m.id)) ? t('group.ed.allMuted') : t('group.ed.muteHint')}
            </p>
            <div className="space-y-2">
              {(drag ? drag.order.map((key) => members.find((m) => m.id === key)!).filter(Boolean) : members).map((m, idx) => {
                const id = m.id
                const muted = (g.mutedIds ?? []).includes(id)
                const ms = g.memberSettings?.[id] ?? {}
                const color = ms.color
                // the weight the engine really uses: this group's, else the card's, else a guess from its text
                const ownTalk = cardTalkativeness((m.cardExtras?.extensions as { talkativeness?: unknown } | undefined)?.talkativeness)
                const baseTalk = ownTalk ?? guessTalkativeness(`${m.description}\n${m.personality}`)
                const talk = ms.talkativeness ?? baseTalk
                const isOpen = openMember === id

                const openingOptions = [
                  { value: 'group', label: t('group.ed.openingGroup') },
                  { value: 'none', label: t('group.ed.openingNone') },
                ]
                if (m.firstMessage) {
                  openingOptions.push({ value: '0', label: greetingLabel(m.firstMessage) })
                }
                m.altGreetings?.forEach((text, i) => {
                  openingOptions.push({ value: String(i + 1), label: greetingLabel(text, i + 1) })
                })

                const openingValue =
                  ms.opening === undefined || ms.opening === 'group'
                    ? 'group'
                    : ms.opening === 'none'
                      ? 'none'
                      : String(ms.opening)

                return (
                  <Fragment key={id}>
                  <div data-member={id} data-testid={`group-member-${id}`} onPointerDown={(e) => startDrag(e, id)}
                    onClick={(e) => { if (moved.current) { moved.current = false; return } if (!(e.target as HTMLElement).closest('[data-no-drag]')) setOpenMember(id) }}
                    className={cn('cursor-pointer rounded-lg border bg-card select-none hover:border-cta/60', drag?.id === id ? 'border-cta opacity-70 shadow-lg' : 'border-border')}>
                    <div className="flex flex-wrap items-center gap-2 p-2">
                      <span data-grip aria-hidden="true" className="-ml-1 flex size-10 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground md:size-6">
                        <DotsSixVertical className="size-4" />
                      </span>
                      <img
                        draggable={false}
                        src={m.avatar || DEFAULT_AVATAR}
                        alt=""
                        className="size-10 rounded-md object-cover"
                      />
                      <button type="button" className="min-w-0 flex-1 basis-36 rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-haspopup="dialog">
                        <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-medium">
                          <span className={cn('min-w-0 break-words', muted && 'text-muted-foreground line-through decoration-1')}>{m.name}</span>
                          {muted && (
                            <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-destructive/10 px-1.5 text-caption font-medium text-destructive" data-testid={`group-muted-${id}`}>
                              <SpeakerSlash className="size-3" weight="fill" aria-hidden="true" />{t('group.ed.muted')}
                            </span>
                          )}
                          <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-group/15 px-1.5 text-caption font-medium tabular-nums text-group" title={t('group.ed.talkativeness')}>
                            <ChatCircleDots className="size-3" weight="fill" aria-hidden="true" />
                            <span className="sr-only">{t('group.ed.talkativeness')}: </span>{Math.round(talk * 100)}%
                          </span>
                        </p>
                        {color ? (
                          <div
                            className="mt-1 h-1.5 w-4 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                        ) : null}
                      </button>

                      <div data-no-drag className="ml-auto flex flex-wrap items-center gap-1">
                        <div className="flex items-center gap-1.5">
                          <Switch
                            id={`mute-${id}`}
                            checked={muted}
                            onCheckedChange={() => toggleMute(id)}
                            title={t('group.ed.muteTip')}
                          />
                          <Label htmlFor={`mute-${id}`} className="cursor-pointer text-xs font-normal text-muted-foreground" title={t('group.ed.muteTip')}>
                            {t('group.ed.muteLabel')}
                          </Label>
                        </div>

                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={g.memberIds.length === 1}
                          aria-label={t('group.ed.remove')}
                          onClick={() => askRemove(id)}
                        >
                          <X className="size-3.5" aria-hidden="true" />
                        </Button>

                      </div>
                    </div>
                  </div>
                    <Dialog open={isOpen} onOpenChange={(o) => { if (!o) setOpenMember(null) }}>
                      <DialogContent data-testid="group-member-popup" className="max-h-[92dvh] overflow-y-auto sm:max-w-lg" aria-describedby={undefined}>
                        <DialogHeader>
                          <DialogTitle className="pr-10">{m.name}</DialogTitle>
                        </DialogHeader>
                        <div className="flex items-center gap-2">
                          <img src={m.avatar || DEFAULT_AVATAR} alt="" className="size-14 rounded-md object-cover" />
                          <Button variant="outline" size="sm" className="ml-auto max-md:h-10" disabled={idx === 0} onClick={() => reorderGroupMember(group.id, id, -1)}>
                            <CaretUp className="size-3.5" aria-hidden="true" />{t('group.ed.moveUp')}
                          </Button>
                          <Button variant="outline" size="sm" className="max-md:h-10" disabled={idx === members.length - 1} onClick={() => reorderGroupMember(group.id, id, 1)}>
                            <CaretDown className="size-3.5" aria-hidden="true" />{t('group.ed.moveDown')}
                          </Button>
                        </div>
                      <div className="space-y-4 border-t border-border pt-3">
                        <p className="text-xs font-medium uppercase text-muted-foreground">
                          {t('group.ed.inThisGroup')}
                        </p>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Label>{t('group.ed.talkativeness')}</Label>
                            {ms.talkativeness == null ? (
                              <span className="text-xs text-muted-foreground">
                                {t(ownTalk == null ? 'group.ed.guessedValue' : 'group.ed.cardValue')}: <span className="tabular-nums text-foreground">{Math.round(baseTalk * 100)}%</span>
                              </span>
                            ) : (
                              <span className="text-xs tabular-nums">
                                {Math.round(ms.talkativeness * 100)}%
                              </span>
                            )}
                          </div>
                          <TalkSlider
                            key={`${id}-${ms.talkativeness ?? 'card'}`}
                            value={talk}
                            onCommit={(val) => patchMemberSetting(id, { talkativeness: val })}
                          />
                          <p className="text-caption leading-snug text-muted-foreground">{t('group.ed.talkHint')}</p>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={ms.talkativeness == null}
                            onClick={() => resetMemberKey(id, 'talkativeness')}
                          >
                            {t('group.ed.useCardValue')}
                          </Button>
                        </div>

                        <VoiceFields
                          memberId={id}
                          voice={ms.voice}
                          onCommit={(v) => (v ? patchMemberSetting(id, { voice: v }) : resetMemberKey(id, 'voice'))}
                        />

                        <div className="space-y-1.5">
                          <Label htmlFor={`opening-${id}`}>{t('group.ed.opening')}</Label>
                          <Select
                            value={openingValue}
                            onValueChange={(val) => {
                              if (val === 'group') {
                                patchMemberSetting(id, { opening: 'group' })
                              } else if (val === 'none') {
                                patchMemberSetting(id, { opening: 'none' })
                              } else {
                                patchMemberSetting(id, { opening: Number(val) })
                              }
                            }}
                          >
                            <SelectTrigger id={`opening-${id}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {openingOptions.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label>{t('group.ed.color')}</Label>
                          <div className="flex flex-wrap items-center gap-2">
                            {COLORS.map((c) => (
                              <button
                                key={c}
                                type="button"
                                aria-label={c}
                                onClick={() => patchMemberSetting(id, { color: c })}
                                className={cn(
                                  'size-6 rounded-full border-2',
                                  color === c ? 'border-foreground' : 'border-transparent',
                                )}
                                style={{ backgroundColor: c }}
                              />
                            ))}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => resetMemberKey(id, 'color')}
                            >
                              {t('group.ed.colorCard')}
                            </Button>
                          </div>
                        </div>
                      </div>
                      </DialogContent>
                    </Dialog>
                  </Fragment>
                )
              })}
            </div>
                </div>
              ) },
              { id: 'add', label: t('group.ed.addMember'), content: (
                <div className="space-y-1.5">
            <Dialog open={addOpen} onOpenChange={setAddOpen}>
              <DialogTrigger render={<Button size="sm" variant="secondary" />}>
                  <Plus className="size-4" aria-hidden="true" />
                  {t('group.ed.addMember')}
                </DialogTrigger>
              <DialogContent className="max-w-sm">
                <DialogHeader>
                  <DialogTitle>{t('group.ed.addMember')}</DialogTitle>
                </DialogHeader>
                <div className="space-y-3">
                  <div className="relative">
                    <MagnifyingGlass
                      className="absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t('group.ed.addMemberSearch')}
                      className="pl-8"
                    />
                  </div>
                  <ScrollArea className="h-64">
                    <div className="space-y-1">
                      {filtered.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => addMember(c.id)}
                          className="flex w-full items-center gap-2 rounded-md p-2 text-left hover:bg-accent"
                        >
                          <img
                            src={c.avatar || DEFAULT_AVATAR}
                            alt=""
                            className="size-8 rounded-md object-cover"
                          />
                          <span className="min-w-0 flex-1 truncate text-sm">{c.name}</span>
                          <Plus className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        </button>
                      ))}
                      {filtered.length === 0 && (
                        <p className="text-sm text-muted-foreground">{t('group.ed.noCharacters')}</p>
                      )}
                    </div>
                  </ScrollArea>
                </div>
              </DialogContent>
            </Dialog>

            <AlertDialog open={warnRemove !== null} onOpenChange={(o) => !o && setWarnRemove(null)}>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t('group.ed.removeWarningTitle')}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t('group.ed.removeWarningDesc', {
                      name: members.find((m) => m.id === warnRemove)?.name ?? '',
                    })}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t('group.ed.cancel')}</AlertDialogCancel>
                  <AlertDialogAction onClick={() => warnRemove && removeMember(warnRemove)}>
                    {t('group.ed.confirm')}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
                </div>
              ) },
              { id: 'news', label: t('group.news.title'), content: (
                <SameNews groupId={group.id} activeMembers={members.filter((m) => !(g.mutedIds ?? []).includes(m.id)).length} />
              ) },
            ]} />
          </TabsContent>

          <TabsContent value="scene" className="px-3 pb-6">
            <TabBlocks mode={layout} items={[
              { id: 'scenario', label: t('group.ed.sharedScenario'), content: (
                <div className="space-y-1.5">
            <div className="space-y-1.5">
              <Label htmlFor="group-scenario">{t('group.ed.sharedScenario')}</Label>
              <Textarea
                id="group-scenario"
                rows={6}
                value={draftScenario}
                onChange={(e) => setDraftScenario(e.target.value)}
                onBlur={saveScenario}
              />
              <p className="text-xs text-muted-foreground">{t('group.ed.scenarioHint')}</p>
            </div>

            <ScenarioGenerator
              s={scene}
              hasScenario={!!draftScenario.trim()}
              onAccept={(text) => { setDraftScenario(text); updateGroup(group.id, { scenario: text }) }}
            />
                </div>
              ) },
              { id: 'openings', label: t('group.ed.openings'), content: (
                <div className="space-y-1.5">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>{t('group.ed.openings')}</Label>
                <Button size="sm" variant="secondary" onClick={addOpening}>
                  <Plus className="size-3.5" aria-hidden="true" />
                  {t('group.ed.addOpening')}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{t('group.ed.openingsHint')}</p>
              <OpeningGenerator
                s={scene}
                scenario={draftScenario}
                onAccept={(text) => {
                  const drafts = [...draftOpenings.filter((o) => o.trim()), text]
                  setDraftOpenings(drafts)
                  persistOpenings(drafts)
                }}
              />

              <div className="space-y-2">
                {draftOpenings.map((text, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <Textarea
                      rows={2}
                      value={text}
                      onChange={(e) => updateOpeningDraft(i, e.target.value)}
                      onBlur={saveOpening}
                      aria-label={`${t('group.ed.openings')} ${i + 1}`}
                      className="min-w-0 flex-1"
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => deleteOpening(i)}
                      aria-label={t('group.ed.remove')}
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
                </div>
              ) },
            ]} />
          </TabsContent>

          <TabsContent value="turns" className="px-3 pb-6">
            <TabBlocks mode={layout} items={[
              { id: 'mode', label: t('group.ed.generationMode'), content: (
                <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">{t('group.ed.turnsDefaults')}</p>
            <div className="space-y-1.5">
              <Label htmlFor="generation-mode">{t('group.ed.generationMode')}</Label>
              <Select
                value={g.generationMode ?? 'swap'}
                onValueChange={(v) =>
                  updateGroup(group.id, { generationMode: v as GroupConfig['generationMode'] })
                }
              >
                <SelectTrigger id="generation-mode">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="narrator">{t('group.ed.generationModeNarrator')}</SelectItem>
                  <SelectItem value="swap">{t('group.ed.generationModeSwap')}</SelectItem>
                  <SelectItem value="append">{t('group.ed.generationModeAppend')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
                </div>
              ) },
              { id: 'colour', label: t('group.ed.colorDialogue'), content: (
                <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div className="min-w-0">
                <Label htmlFor="color-dialogue" className="mb-0">{t('group.ed.colorDialogue')}</Label>
                <p className="text-xs text-muted-foreground">{t('group.ed.colorDialogueHint')}</p>
              </div>
              <Switch
                id="color-dialogue"
                checked={g.colorDialogue !== false}
                onCheckedChange={(v) => updateGroup(group.id, { colorDialogue: v })}
              />
            </div>
                </div>
              ) },
              { id: 'dynamics', label: t('group.dyn.title'), content: (
                <div className="space-y-1.5">
            <div className="space-y-3 rounded-lg border border-border p-3" data-testid="group-dynamics">
              <p className="text-sm font-medium">{t('group.dyn.title')}</p>
              <DynamicsFields
                idPrefix="ed"
                value={{ banter: g.banter ?? 'off', pushback: g.pushback ?? 'off', spotlight: g.spotlight ?? false }}
                onChange={(patch) => updateGroup(group.id, patch)}
              />
            </div>
                </div>
              ) },
              g.generationMode !== 'narrator' && { id: 'who', label: t('group.ed.whoAnswers'), content: (
                <div className="space-y-1.5">
            <div className="space-y-1.5">
              <Label htmlFor="who-answers">{t('group.ed.whoAnswers')}</Label>
              <Select
                value={g.mode ?? 'natural'}
                onValueChange={(v) => updateGroup(group.id, { mode: v as GroupConfig['mode'] })}
              >
                <SelectTrigger id="who-answers">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="natural">{t('group.ed.natural')}</SelectItem>
                  <SelectItem value="list">{t('group.ed.list')}</SelectItem>
                  <SelectItem value="manual">{t('group.ed.manual')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {(g.mode ?? 'natural') === 'natural' && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <div className="min-w-0">
                <Label htmlFor="self-responses" className="mb-0">
                  {t('group.ed.allowSelfResponses')}
                </Label>
                <p className="text-xs text-muted-foreground">{t('group.ed.allowSelfResponsesHint')}</p>
              </div>
              <Switch
                id="self-responses"
                checked={g.allowSelfResponses ?? false}
                onCheckedChange={(v) => updateGroup(group.id, { allowSelfResponses: v })}
              />
            </div>
            )}
            {(g.mode ?? 'natural') === 'natural' && (
            <div className="rounded-lg border border-border p-3">
              <AnswerBackField value={g.answerBack ?? 0} onChange={(v) => updateGroup(group.id, { answerBack: v })} />
            </div>
            )}
            {g.mode === 'manual' && <p className="text-xs text-muted-foreground">{t('turns.manualHint')}</p>}
                </div>
              ) },
              !(g.mode === 'manual' && g.generationMode !== 'narrator') && { id: 'auto', label: t('group.ed.autoMode'), content: (
                <div className="space-y-1.5">
            <div className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Label htmlFor="auto-mode" className="mb-0">
                    {t('group.ed.autoMode')}
                  </Label>
                  <p className="text-xs text-muted-foreground">{t('group.ed.autoModeHint')}</p>
                </div>
                <Switch
                  id="auto-mode"
                  checked={g.autoMode ?? false}
                  onCheckedChange={(v) => updateGroup(group.id, { autoMode: v })}
                />
              </div>

              {g.autoMode && (
                <div className="space-y-1.5">
                  <Label htmlFor="auto-delay">{t('group.ed.autoDelay')}</Label>
                  <Input
                    id="auto-delay"
                    type="number"
                    min={1}
                    max={120}
                    value={draftDelay}
                    onChange={(e) => setDraftDelay(e.target.value)}
                    onBlur={saveDelay}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                    }}
                  />
                  <p className="text-xs text-muted-foreground">{t('group.ed.autoDelayHint')}</p>
                </div>
              )}
            </div>
                </div>
              ) },
            ]} />
          </TabsContent>

          <TabsContent value="direction" className="px-3 pb-6">
            <TabBlocks mode={layout} items={[
              { id: 'direction', label: t('group.ed.direction'), content: (
                <div className="space-y-1.5">
                  <GroupDirectionTab group={group} />
                </div>
              ) },
            ]} />
          </TabsContent>

          <TabsContent value="lore" className="px-3 pb-6">
            <TabBlocks mode={layout} items={[
              { id: 'own', label: t('group.ed.ownBooks'), content: (
                <div className="space-y-1.5">
            <div className="space-y-2">
              <h3 className="text-sm font-medium">{t('group.ed.ownBooks')}</h3>
              <CharacterBooks c={group} />
            </div>
                </div>
              ) },
              { id: 'members', label: t('group.ed.membersBooks'), content: (
                <div className="space-y-1.5">
            <div className="space-y-1.5">
              <Label htmlFor="member-books">{t('group.ed.membersBooks')}</Label>
              <Select
                value={g.memberBooks ?? 'all'}
                onValueChange={(v) =>
                  updateGroup(group.id, { memberBooks: v as GroupConfig['memberBooks'] })
                }
              >
                <SelectTrigger id="member-books">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('group.ed.membersBooksAll')}</SelectItem>
                  <SelectItem value="speaker">{t('group.ed.membersBooksSpeaker')}</SelectItem>
                  <SelectItem value="off">{t('group.ed.membersBooksOff')}</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{t('group.ed.membersBooksHint')}</p>
            </div>
                </div>
              ) },
            ]} />
          </TabsContent>

          <TabsContent value="chats" className="px-3 pb-6">
            <TabBlocks mode={layout} items={[
              { id: 'chats', label: t('group.ed.chats'), content: (
                <div className="space-y-1.5">
            <Button size="sm" onClick={() => void startChatAndOpen(group.id)}>
              <Plus className="size-4" aria-hidden="true" />
              {t('group.ed.newChat')}
            </Button>

            <div className="space-y-2">
              {groupChats.map((ch) => (
                <div
                  key={ch.id}
                  className="flex items-center gap-2 rounded-md border border-border p-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{ch.title || t('group.ed.untitled')}</p>
                    <p className="text-xs text-muted-foreground">
                      {t('group.ed.messageCount', { n: (ch.messages.length || ch.messageCount || 0) })} ·{' '}
                      {ch.updatedAt ? new Date(ch.updatedAt).toLocaleDateString() : ''}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openChat(ch.id)}>
                    {t('group.ed.open')}
                  </Button>

                  <AlertDialog>
                    <AlertDialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t('group.ed.deleteChat')} />}>
                        <Trash className="size-4 text-destructive" aria-hidden="true" />
                      </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t('group.ed.deleteChat')}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {t('group.ed.deleteChatConfirm')}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t('group.ed.cancel')}</AlertDialogCancel>
                        <AlertDialogAction onClick={() => deleteChat(ch.id)}>
                          {t('group.ed.confirm')}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              ))}
              {groupChats.length === 0 && (
                <p className="text-sm text-muted-foreground">{t('group.ed.noChats')}</p>
              )}
            </div>
                </div>
              ) },
              { id: 'delete', label: t('group.ed.deleteGroup'), content: (
                <div className="space-y-1.5">
            <div className="border-t border-border pt-6">
              <AlertDialog>
                <AlertDialogTrigger render={<Button variant="destructive" size="sm" />}>
                    <Trash className="size-4" aria-hidden="true" />
                    {t('group.ed.deleteGroup')}
                  </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t('group.ed.deleteGroupConfirmTitle')}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {t('group.ed.deleteGroupConfirmDesc')}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t('group.ed.cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => {
                        deleteCharacter(group.id)
                        onClose()
                      }}
                    >
                      {t('group.ed.confirm')}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
                </div>
              ) },
            ]} />
          </TabsContent>
          </fieldset>
          </TabWiden.Provider>
        </ScrollArea>
      </Tabs>
    </div>
  )
}
