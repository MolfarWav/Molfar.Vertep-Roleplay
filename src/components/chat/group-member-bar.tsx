import { useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, IdentificationCard, SlidersHorizontal, ChatCenteredText, MicrophoneSlash, ArrowsLeftRight, Users, ArrowCounterClockwise, CaretDown, CaretRight, CaretUp, DoorOpen, Lock, LockOpen, Target } from '@phosphor-icons/react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { TONES } from '@/components/ui/tone'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { AnswerBackField, DynamicsFields } from '@/components/groups/dynamics-fields'
import { useApp } from '@/lib/store'
import type { Character, Chat, ChatTurns } from '@/lib/types'
import { DEFAULT_AVATAR, cn } from '@/lib/utils'
import { useT } from '@/hooks/use-t'
import { useIsMobile } from '@/hooks/use-mobile'
import { setDirectionChat, type DirectionScene } from '@/lib/direction'
import { presenceOf, type Presence } from '@/lib/direction-ui'
import { toast } from 'sonner'

type GroupSettings = NonNullable<Chat['groupSettings']>

/** The chat's settings, or the group's defaults while the chat has none worked out yet. */
export function settingsOf(chat: Chat, group: Character): GroupSettings {
  return chat.groupSettings ?? {
    activation: group.group?.mode ?? 'natural', generationMode: group.group?.generationMode ?? 'swap',
    autoMode: group.group?.autoMode ?? false, autoDelaySec: group.group?.autoDelaySec ?? 5,
    allowSelfResponses: group.group?.allowSelfResponses ?? false,
    banter: group.group?.banter ?? 'off', pushback: group.group?.pushback ?? 'off', spotlight: group.group?.spotlight ?? false, answerBack: group.group?.answerBack ?? 0, muted: group.group?.mutedIds ?? [],
    order: group.members ?? [],
  }
}

/** Only the user picks who speaks (a narrator always answers, so it never waits). */
export function waitsForPick(gs: GroupSettings): boolean {
  return gs.activation === 'manual' && gs.generationMode !== 'narrator'
}

function useMembers(chat: Chat, group: Character) {
  const characters = useApp((s) => s.characters)
  const byId = new Map(characters.map((c) => [c.id, c]))
  const gs = settingsOf(chat, group)
  return gs.order.map((id) => byId.get(id)).filter((c): c is Character => Boolean(c))
}

/** The small mark on a member chip that is out of the scene: a door (away) or a lock (left out by the lock), never colour alone. */
export function PresenceMark({ presence }: { presence: Presence }) {
  const t = useT()
  if (presence === 'away') return <DoorOpen className="size-3.5 text-muted-foreground" aria-label={t('dir.member.away')} data-testid="presence-away" />
  if (presence === 'locked') return <Lock className="size-3.5 text-muted-foreground" aria-label={t('dir.member.locked')} data-testid="presence-locked" />
  return null
}

/** One member: mute, answer now, the card, the lock and the order. `row`: opened from the phone's Present list. */
function MemberPopup({ chat, member: m, index: i, count, gs, scene, row = false, onLeave }: {
  chat: Chat; member: Character; index: number; count: number; gs: GroupSettings; scene: DirectionScene | null; row?: boolean
  /** the list this popup was opened from closes too when an action leads away */
  onLeave?: () => void
}) {
  const setChatTurns = useApp((s) => s.setChatTurns)
  const triggerMember = useApp((s) => s.triggerMember)
  const moveChatMember = useApp((s) => s.moveChatMember)
  const openCard = useApp((s) => s.openCard)
  const isStreaming = useApp((s) => s.streaming?.chatId === chat.id)
  const t = useT()
  const [open, setOpen] = useState(false)
  const muted = gs.muted.includes(m.id)
  const presence = presenceOf(scene, m.id)
  const out = presence === 'away' || presence === 'locked'
  const where = presence === 'here' ? t('dir.member.here') : presence === 'locked' ? t('dir.member.locked') : t('dir.member.away')

  const toggleMute = () => {
    setChatTurns(chat.id, { mutedIds: muted ? gs.muted.filter((id) => id !== m.id) : [...gs.muted, m.id] })
  }
  const face = (
    <Avatar className={cn(row ? 'size-10' : 'size-6', out && 'opacity-50 grayscale')}>
      <AvatarImage src={m.avatar || DEFAULT_AVATAR} alt="" />
      <AvatarFallback>{m.name.slice(0, 2)}</AvatarFallback>
    </Avatar>
  )
  const silent = muted && <MicrophoneSlash className="size-3 shrink-0 text-muted-foreground" aria-label={t('turns.silent')} />

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={row ? (
          <button type="button" data-presence={presence} data-testid="present-member"
            className={cn('flex min-h-12 w-full shrink-0 items-center gap-2.5 rounded-lg border border-border px-2 py-1.5 text-left hover:bg-accent', out && 'border-dashed', muted && 'opacity-60')}>
            {face}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">{m.name}</span>
              {presence !== 'unknown' && <span className="truncate text-caption text-muted-foreground">{where}</span>}
            </span>
            {silent}
            <PresenceMark presence={presence} />
            <CaretRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2.5 text-xs transition-colors',
              muted ? 'border-border opacity-45' : 'border-border hover:bg-accent',
              out && 'border-dashed',
            )}
            data-presence={presence}
          >
            {face}
            <span className="max-w-24 truncate">{m.name}</span>
            {silent}
            <PresenceMark presence={presence} />
          </button>
        )}
      />
        <DialogContent data-testid="chat-member-popup" className="max-h-[92dvh] overflow-y-auto sm:max-w-sm [&>*]:min-w-0" aria-describedby={undefined}>
          <DialogTitle className="flex items-center gap-2 pr-16">
            <Avatar className="size-12">
              <AvatarImage src={m.avatar || DEFAULT_AVATAR} alt="" />
              <AvatarFallback>{m.name.slice(0, 2)}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 break-words">{m.name}</span>
          </DialogTitle>
          {presence !== 'unknown' && (
            <p className="mb-2 mt-0.5 flex items-center gap-1 text-xs text-muted-foreground" data-testid="member-presence">
              {out && <DoorOpen className="size-3.5" aria-hidden="true" />}
              {presence === 'here' ? t('dir.member.here') : presence === 'locked' ? t('dir.member.locked') : t('dir.member.away')}
            </p>
          )}
          {presence === 'unknown' && <div className="mb-2" />}
          <div className="flex flex-col gap-3">
            <Field orientation="horizontal">
              <FieldLabel htmlFor={`mute-${m.id}`}>{t('turns.silent')}</FieldLabel>
              <Switch id={`mute-${m.id}`} checked={muted} onCheckedChange={toggleMute} />
            </Field>
            <Button size="sm" variant="outline" disabled={isStreaming} onClick={() => { setOpen(false); onLeave?.(); triggerMember(chat.id, m.id) }}>
              <ChatCenteredText className="size-4" aria-hidden="true" /> {t('turns.answerNow')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => { setOpen(false); onLeave?.(); openCard(m.id) }}
            >
              <IdentificationCard className="size-4" aria-hidden="true" /> {t('turns.viewCard')}
            </Button>
            {scene && (
              scene.source === 'lock' ? (
                <Button size="sm" variant="outline" className="w-full" onClick={() => void setDirectionChat(chat.id, { lock: null }).catch((e: unknown) => toast.error(String((e as Error).message ?? e)))} data-testid="member-release">
                  <LockOpen className="size-4" aria-hidden="true" /> {t('dir.lock.release')}
                </Button>
              ) : (
                <Button size="sm" variant="outline" className="h-auto min-h-9 w-full py-1.5 whitespace-normal" onClick={() => void setDirectionChat(chat.id, { lock: { ids: [m.id] } }).catch((e: unknown) => toast.error(String((e as Error).message ?? e)))} data-testid="member-lock">
                  <Target className="size-4" aria-hidden="true" /> {t('dir.lock.only', { name: m.name })}
                </Button>
              )
            )}
            <div className="flex gap-2">
              <Button
                size="sm" variant="ghost" className="flex-1" disabled={i === 0}
                aria-label={t('turns.moveEarlier', { name: m.name })}
                onClick={() => moveChatMember(chat.id, m.id, -1)}
              >
                {row ? <><CaretUp className="size-3.5" aria-hidden="true" /> {t('group.ed.moveUp')}</> : <><ArrowLeft className="size-3.5" aria-hidden="true" /> {t('turns.left')}</>}
              </Button>
              <Button
                size="sm" variant="ghost" className="flex-1" disabled={i === count - 1}
                aria-label={t('turns.moveLater', { name: m.name })}
                onClick={() => moveChatMember(chat.id, m.id, 1)}
              >
                {row ? <>{t('group.ed.moveDown')} <CaretDown className="size-3.5" aria-hidden="true" /></> : <>{t('turns.right')} <ArrowRight className="size-3.5" aria-hidden="true" /></>}
              </Button>
            </div>
          </div>
        </DialogContent>
    </Dialog>
  )
}

/** A phone has no room for a row of chips: one button says who is in the scene and lists everyone. */
function PresentButton({ chat, group, scene }: { chat: Chat; group: Character; scene: DirectionScene | null }) {
  const t = useT()
  const gs = settingsOf(chat, group)
  const members = useMembers(chat, group)
  const here = members.filter((m) => { const p = presenceOf(scene, m.id); return p !== 'away' && p !== 'locked' })
  const count = here.length === members.length ? String(members.length) : `${here.length}/${members.length}`
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm" className="h-10 min-w-0 gap-2 rounded-full px-3 text-xs" data-testid="present-button">
            <Users className="size-4 shrink-0" aria-hidden="true" />
            <span className="font-medium">{t('turns.present')}</span>
            <span className="text-muted-foreground">{count}</span>
            <span className="flex shrink-0 -space-x-2" aria-hidden="true">
              {here.slice(0, 4).map((m) => (
                <Avatar key={m.id} className="size-6 ring-2 ring-card">
                  <AvatarImage src={m.avatar || DEFAULT_AVATAR} alt="" />
                  <AvatarFallback>{m.name.slice(0, 2)}</AvatarFallback>
                </Avatar>
              ))}
            </span>
          </Button>
        }
      />
      <DialogContent data-testid="present-popup" className="flex max-h-[92dvh] flex-col gap-2 overflow-y-auto sm:max-w-sm" aria-describedby={undefined}>
        <DialogTitle className="pr-16">{t('turns.present')}</DialogTitle>
        {members.map((m, i) => <MemberPopup key={m.id} row onLeave={() => setOpen(false)} chat={chat} member={m} index={i} count={members.length} gs={gs} scene={scene} />)}
      </DialogContent>
    </Dialog>
  )
}

export function GroupMemberBar({ chat, group, scene = null, direction }: {
  chat: Chat; group: Character; scene?: DirectionScene | null
  /** the small Direction chip, while Direction is off in this chat */
  direction?: ReactNode
}) {
  const setChatTurns = useApp((s) => s.setChatTurns)
  const openCard = useApp((s) => s.openCard)
  const phone = useIsMobile()
  const gs = settingsOf(chat, group)
  const members = useMembers(chat, group)

  return (
    <div className="relative z-10 flex items-center gap-1 border-b border-border bg-card/90 px-2 py-1.5 backdrop-blur">
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {phone ? <PresentButton chat={chat} group={group} scene={scene} /> : (
          <>
            <Users className="mx-1 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            {members.map((m, i) => <MemberPopup key={m.id} chat={chat} member={m} index={i} count={members.length} gs={gs} scene={scene} />)}
          </>
        )}
      </div>
      {direction}
      <TurnsButton chat={chat} gs={gs} onChange={(patch) => setChatTurns(chat.id, patch)} onOpenGroup={() => openCard(group.id)} />
    </div>
  )
}

function TurnsButton({ chat, gs, onChange, onOpenGroup }: {
  chat: Chat; gs: GroupSettings
  onChange: (patch: ChatTurns | null) => void
  onOpenGroup: () => void
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const own = !!chat.turns && Object.keys(chat.turns).length > 0
  const narrator = gs.generationMode === 'narrator'
  const short = narrator ? t('turns.short.narrator') : gs.activation === 'manual' ? t('turns.short.manual') : t('turns.short.each')

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm" className="h-8 shrink-0 gap-1.5 px-2.5 text-xs max-md:h-10" aria-label={`${t('turns.title')}: ${short}${own ? `, ${t('turns.ownShort')}` : ''}`} data-testid="chat-turns">
            <ArrowsLeftRight className="size-3.5" aria-hidden="true" />
            <span className="max-w-28 truncate">{short}</span>
            {own && <span className="size-1.5 shrink-0 rounded-full bg-primary" title={t('turns.ownShort')} aria-hidden="true" />}
          </Button>
        }
      />
      <DialogContent data-testid="chat-turns-popup" className="max-h-[92dvh] max-w-[calc(100vw-1rem)] overflow-y-auto sm:max-w-lg [&>*]:min-w-0" aria-describedby={undefined}>
        <div className="pr-16">
          <DialogTitle>{t('turns.title')}</DialogTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">{own ? t('turns.own') : t('turns.follows')}</p>
        </div>
        <div className="flex flex-col gap-3">
          <div className={cn('flex flex-col gap-3 rounded-lg border p-3', TONES.violet.fill)}>
          <Field>
            <FieldLabel>{t('group.ed.generationMode')}</FieldLabel>
            <Select value={gs.generationMode ?? 'swap'} onValueChange={(v) => v && onChange({ generationMode: v as never })}>
              <SelectTrigger className="max-w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {(['narrator', 'swap', 'append'] as const).map((v) => (
                    <SelectItem key={v} value={v}>
                      {t(v === 'narrator' ? 'group.ed.generationModeNarrator' : v === 'swap' ? 'group.ed.generationModeSwap' : 'group.ed.generationModeAppend')}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
          {!narrator && (
            <Field>
              <FieldLabel>{t('group.ed.whoAnswers')}</FieldLabel>
              <Select value={gs.activation} onValueChange={(v) => v && onChange({ mode: v as never })}>
                <SelectTrigger className="max-w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {(['natural', 'list', 'manual'] as const).map((v) => (
                      <SelectItem key={v} value={v}>
                        {t(`group.ed.${v}`)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {gs.activation === 'manual' && <FieldDescription>{t('turns.manualHint')}</FieldDescription>}
            </Field>
          )}
          {!narrator && gs.activation === 'natural' && (
            <SwitchRow id="gs-self" label={t('group.ed.allowSelfResponses')} hint={t('group.ed.allowSelfResponsesHint')}
              checked={gs.allowSelfResponses} onChange={(v) => onChange({ allowSelfResponses: v })} />
          )}
          {!narrator && gs.activation === 'natural' && <AnswerBackField value={gs.answerBack} onChange={(v) => onChange({ answerBack: v })} />}
          </div>
          <div className={cn('flex flex-col gap-3 rounded-lg border p-3', TONES.pink.fill)}>
            <p className="text-sm font-medium">{t('group.dyn.title')}</p>
            <DynamicsFields idPrefix="gs" value={{ banter: gs.banter, pushback: gs.pushback, spotlight: gs.spotlight }} onChange={(patch) => onChange(patch)} />
          </div>
          {!waitsForPick(gs) && (
          <div className={cn('flex flex-col gap-3 rounded-lg border p-3', TONES.teal.fill)}>
            <SwitchRow id="gs-auto" label={t('group.ed.autoMode')} hint={t('group.ed.autoModeHint')}
              checked={gs.autoMode} onChange={(v) => onChange({ autoMode: v })} />
          {gs.autoMode && (
            <Field>
              <FieldLabel>{t('turns.autoDelay', { n: gs.autoDelaySec })}</FieldLabel>
              <Slider
                value={[gs.autoDelaySec]}
                min={2}
                max={30}
                step={1}
                onValueChange={(v) => onChange({ autoDelaySec: Array.isArray(v) ? v[0] : (v as number) })}
              />
            </Field>
          )}
          </div>
          )}
          <div className="flex flex-col gap-1.5 border-t border-border pt-3">
            {own && (
              <Button size="sm" variant="outline" className="w-full" onClick={() => onChange(null)} data-testid="chat-turns-reset">
                <ArrowCounterClockwise className="size-4" aria-hidden="true" /> {t('turns.reset')}
              </Button>
            )}
            <Button size="sm" variant="ghost" className="w-full" onClick={() => { setOpen(false); onOpenGroup() }}>
              <SlidersHorizontal className="size-4" aria-hidden="true" /> {t('turns.editDefaults')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function SwitchRow({ id, label, hint, checked, onChange }: { id: string; label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
      </div>
      <Switch id={id} className="mt-0.5 shrink-0" checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

/** Above the message box in a group where only the user picks who speaks:
 *  one tap makes that member answer. */
export function GroupPicker({ chat, group }: { chat: Chat; group: Character }) {
  const triggerMember = useApp((s) => s.triggerMember)
  const isStreaming = useApp((s) => s.streaming?.chatId === chat.id)
  const t = useT()
  const gs = settingsOf(chat, group)
  const members = useMembers(chat, group).filter((m) => !gs.muted.includes(m.id))
  if (!waitsForPick(gs) || !members.length) return null
  return (
    <div className="px-2">
    <div className="chat-column mb-1.5 flex items-center gap-1.5 overflow-x-auto px-2" data-testid="group-picker">
      <span className="shrink-0 text-xs text-muted-foreground">{t('turns.pick')}</span>
      {members.map((m) => (
        <Button
          key={m.id}
          size="sm"
          variant="outline"
          className="h-9 shrink-0 gap-1.5 rounded-full pl-1 pr-3 text-xs md:h-8"
          disabled={isStreaming}
          aria-label={t('turns.pickAria', { name: m.name })}
          onClick={() => triggerMember(chat.id, m.id)}
        >
          <Avatar className="size-6">
            <AvatarImage src={m.avatar || DEFAULT_AVATAR} alt="" />
            <AvatarFallback>{m.name.slice(0, 2)}</AvatarFallback>
          </Avatar>
          <span className="max-w-28 truncate">{m.name}</span>
        </Button>
      ))}
    </div>
    </div>
  )
}
