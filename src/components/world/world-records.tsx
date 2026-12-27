// The Records tab: the world book of one chat, readable and editable by hand. Behind the same
// spoiler question as "Look at the world" (once per visit to the tab). The DM keeps editing the
// records too; a record you write or change is marked "by you".

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ArrowCounterClockwise, Archive, CircleNotch, MagnifyingGlass, PencilSimple, PushPin, Plus, Trash, X } from '@phosphor-icons/react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/hooks/use-t'
import { ApiError } from '@/lib/engine'
import { cn } from '@/lib/utils'
import { countByKind, filterRecords, KINDS, parseAliases, TEXT_LIMIT, type BookFilter } from '@/lib/world-records'
import { addLitFact } from '@/components/library/litopys-api'
import { editWorldRecord, fillWorldKeys, loadWorld, peekWorld, useWorldLive, WORLD_RELATIONS, WORLD_WHYS, type RecordLore, type WorldKind, type WorldRecord, type WorldRecordOp, type WorldRef, type WorldRelation, type WorldWhy } from '@/lib/world'
import { useWorldBook } from './use-world-book'
import type { MsgKey } from '@/lib/i18n'
import { KIND_TONE } from './world-common'
import { CAST_DECK_TONE, CastDeckList } from './world-cast-deck'
import { EVENTS_TONE, EventsList, FRONTS_TONE, FrontsList } from './world-plans'
import { FolderNames, LoreFold, LoreTags, TryButton } from './world-record-lore'

/** The levels whose DM deals events: the Fronts and Events chips show on them in a chat, with or without any (a saved world always shows them). */
const NO_FOLDER = '__none__'
const PLAN_LEVELS = ['living', 'director', 'antagonist', 'anime', 'fanservice', 'chaos']

/** A card in its type's colour: the border and a faint wash, beside the word on its chip. */
const CARD_TONE: Record<WorldKind, string> = {
  person: 'border-pink-500/35 bg-pink-500/[0.06]',
  place: 'border-teal-500/40 bg-teal-500/[0.06]',
  group: 'border-violet-500/35 bg-violet-500/[0.06]',
  thing: 'border-amber-500/40 bg-amber-500/[0.06]',
  fact: 'border-sky-500/35 bg-sky-500/[0.06]',
}
const ARCHIVE_TONE = 'border-slate-500/40 bg-slate-500/10 text-slate-700 dark:text-slate-300'

export function KindChip({ kind, className }: { kind: WorldKind; className?: string }) {
  const t = useT()
  return (
    <span className={cn('inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-caption font-medium leading-none', KIND_TONE[kind], className)}>
      {t(`world.kind.${kind}` as MsgKey)}
    </span>
  )
}

interface Form {
  name: string
  kind: WorldKind
  aliases: string[]
  /** a group or a place: the people who belong */
  members: string[]
  text: string
  /** a place: a spot of the place named in `inside`, else a whole place */
  spot: boolean
  inside: string
  /** a thing: lying in `place`, held by `holder`, or neither */
  where: 'place' | 'holder' | 'none'
  place: string
  holder: string
  /** a thing: why it is in the book ('' = no reason) */
  why: WorldWhy | ''
  /** a person or a faction: what they are to the player's character ('' = not set), their weight ('auto' = the relation decides), and (a person) whether the DM brings them back */
  relation: WorldRelation | ''
  weight: 'auto' | 0 | 1 | 2
  bring: boolean
  /** a person with a lorebook entry that the record speaks for or was given back: 'on' | 'off'; '' = nothing to switch (not yet) */
  speaks: 'on' | 'off' | ''
  /** what the record asks of the lorebook scan (#569): more words, a scene, staying on, a priority, a folder */
  lore: RecordLore
}

const formOf = (r: Pick<WorldRecord, 'name' | 'kind' | 'aliases' | 'text'> & Partial<WorldRecord>): Form => ({
  name: r.name,
  kind: r.kind,
  aliases: r.aliases,
  members: r.members ?? [],
  text: r.text,
  spot: r.size === 'spot',
  inside: r.inside ?? '',
  where: r.holder ? 'holder' : 'place',
  place: r.place ?? '',
  holder: r.holder ?? '',
  why: r.why ?? '',
  relation: r.relation ?? '',
  weight: r.weight === 0 || r.weight === 1 || r.weight === 2 ? r.weight : 'auto',
  bring: r.noReturn !== true,
  speaks: r.kind === 'person' && (r.swapWith || r.link) && (r.swap === 'on' || r.swap === 'off') ? r.swap : '',
  lore: r.lore ?? {},
})

/** The fields to send with a save: the space fields ("" clears a field the engine would otherwise keep) and the lore (`{}` clears it). */
const spaceOf = (f: Form): Partial<WorldRecord> => ({ ...spaceFieldsOf(f), lore: f.lore })

function spaceFieldsOf(f: Form): Partial<WorldRecord> {
  // members belong to groups and places only; [] clears them
  const members = hasMembers(f.kind) ? { members: f.members.slice(0, MEMBERS_MAX).map((m) => m.slice(0, MEMBER_LEN)) } : {}
  if (f.kind === 'person' || f.kind === 'group') {
    // people and factions: relation and weight ('' and null clear them); a person also carries the "bring back" switch
    return { ...members, relation: f.relation, weight: f.weight === 'auto' ? null : f.weight, ...(f.kind === 'person' ? { noReturn: !f.bring } : {}), ...(f.kind === 'person' && f.speaks ? { swap: f.speaks } : {}) }
  }
  if (f.kind === 'place') return { size: f.spot ? 'spot' : '', inside: f.spot ? f.inside.trim() : '', ...members }
  if (f.kind === 'thing') return { holder: f.where === 'holder' ? f.holder.trim() : '', place: f.where === 'place' ? f.place.trim() : '', why: f.why }
  return members
}

const MEMBERS_MAX = 30
const MEMBER_LEN = 80
const hasMembers = (kind: WorldKind) => kind === 'group' || kind === 'place'

/** A list of words as removable chips plus an input: Enter or a comma adds one. Keys by default; members with the props. */
function KeysInput({ value, onChange, label, placeholder, removeLabel, hint, max, itemMax, testId = 'keys-input' }: {
  value: string[]
  onChange: (v: string[]) => void
  label?: MsgKey
  placeholder?: MsgKey
  removeLabel?: MsgKey
  /** one muted line under the input */
  hint?: MsgKey
  /** at most this many items; each at most itemMax characters */
  max?: number
  itemMax?: number
  testId?: string
}) {
  const t = useT()
  const [draft, setDraft] = useState('')
  const labelKey = label ?? 'world.rec.keys'
  const add = (raw: string) => {
    let next = parseAliases([...value, itemMax ? raw.split(/[,;\n]/).map((x) => x.trim().slice(0, itemMax)).join(',') : raw].join(','))
    if (max) next = next.slice(0, max)
    if (next.length !== value.length) onChange(next)
    setDraft('')
  }
  return (
    <div className="flex flex-col gap-1.5 text-sm" data-testid={testId}>
      <span className="font-medium">{t(labelKey)}</span>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((k) => (
            <li key={k} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-1 text-xs">
              <span className="break-all">{k}</span>
              <button type="button" aria-label={t(removeLabel ?? 'world.rec.keyRemove', { k })} className="inline-flex size-5 items-center justify-center rounded-full hover:bg-accent max-md:size-7" onClick={() => onChange(value.filter((x) => x !== k))}>
                <X className="size-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Input
        value={draft}
        aria-label={t(labelKey)}
        placeholder={t(placeholder ?? 'world.rec.keysPh')}
        maxLength={itemMax}
        disabled={!!max && value.length >= max}
        className="h-10 md:h-9"
        onChange={(e) => {
          const v = e.target.value
          if (v.includes(',')) add(v)
          else setDraft(v)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); if (draft.trim()) add(draft) }
          else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1))
        }}
        onBlur={() => { if (draft.trim()) add(draft) }}
      />
      {hint && <span className="text-xs text-muted-foreground">{t(hint)}</span>}
    </div>
  )
}

function RecordForm({ initial, past, busy, onSave, onCancel, onDelete, placeNames }: { initial: Form; past: boolean; busy: boolean; onSave: (f: Form) => void; onCancel: () => void; onDelete?: () => void; placeNames: string[] }) {
  const t = useT()
  const [f, setF] = useState(initial)
  // the DM may write a record longer than the form's usual limit (its own `textMax`, up to 3000; a record that carries a lorebook entry is
  // long): such a record can be saved as it is, without growing, so a switch or a key can still be changed
  const limit = past ? Math.max(TEXT_LIMIT.past, initial.text.length) : Math.max(TEXT_LIMIT.active, initial.text.length)
  const over = f.text.length > limit
  const ok = f.name.trim() !== '' && f.text.trim() !== '' && !over
  return (
    <Dialog open disablePointerDismissal onOpenChange={(open) => { if (!open && !busy) onCancel() }}>
    <DialogContent className="sm:max-w-3xl">
    <DialogTitle className="break-words pr-8 font-heading">{initial.name || t('world.rec.add')}</DialogTitle>
    <DialogDescription>{t('world.record.editHint')}</DialogDescription>
    <form
      className="flex flex-col gap-3 rounded-md border border-cta/40 bg-card p-3"
      onSubmit={(e) => { e.preventDefault(); if (ok && !busy) onSave(f) }}
      data-testid="record-form"
    >
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">{t('world.rec.name')}</span>
        <Input value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} className="h-10 md:h-9" autoFocus />
      </label>
      <div className="flex flex-col gap-1 text-sm" role="radiogroup" aria-label={t('world.rec.kind')}>
        <span className="font-medium">{t('world.rec.kind')}</span>
        <div className="flex flex-wrap gap-1.5">
          {(initial.kind === 'fact' ? [...KINDS, 'fact' as WorldKind] : KINDS).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={f.kind === k}
              onClick={() => setF({ ...f, kind: k })}
              className={cn(
                'inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors max-md:h-10',
                f.kind === k ? cn(KIND_TONE[k], 'ring-1 ring-current') : 'border-border text-muted-foreground hover:bg-accent',
              )}
            >
              {t(`world.kind.${k}` as MsgKey)}
            </button>
          ))}
        </div>
      </div>
      {f.kind === 'place' && (
        <div className="flex flex-col gap-2" data-testid="record-space-place">
          <div className="flex flex-col gap-1 text-sm" role="radiogroup" aria-label={t('world.rec.size')}>
            <span className="font-medium">{t('world.rec.size')}</span>
            <div className="flex flex-wrap gap-1.5">
              {([false, true] as const).map((spot) => (
                <button
                  key={String(spot)}
                  type="button"
                  role="radio"
                  aria-checked={f.spot === spot}
                  onClick={() => setF({ ...f, spot })}
                  className={cn('inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors max-md:h-10', f.spot === spot ? cn(KIND_TONE.place, 'ring-1 ring-current') : 'border-border text-muted-foreground hover:bg-accent')}
                >
                  {spot ? t('world.rec.size.spot') : t('world.rec.size.whole')}
                </button>
              ))}
            </div>
          </div>
          {f.spot && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">{t('world.rec.inside')}</span>
              <Input value={f.inside} maxLength={80} list="world-place-names" placeholder={t('world.rec.insidePh')} onChange={(e) => setF({ ...f, inside: e.target.value })} className="h-10 md:h-9" />
            </label>
          )}
        </div>
      )}
      {f.kind === 'thing' && (
        <div className="flex flex-col gap-2" data-testid="record-space-thing">
          <div className="flex flex-col gap-1 text-sm" role="radiogroup" aria-label={t('world.rec.where')}>
            <span className="font-medium">{t('world.rec.where')}</span>
            <div className="flex flex-wrap gap-1.5">
              {(['place', 'holder', 'none'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={f.where === w}
                  onClick={() => setF({ ...f, where: w })}
                  className={cn('inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors max-md:h-10', f.where === w ? cn(KIND_TONE.thing, 'ring-1 ring-current') : 'border-border text-muted-foreground hover:bg-accent')}
                >
                  {t(`world.rec.where.${w}` as MsgKey)}
                </button>
              ))}
            </div>
          </div>
          {f.where === 'place' && (
            <Input value={f.place} maxLength={80} list="world-place-names" placeholder={t('world.rec.placePh')} aria-label={t('world.rec.where.place')} onChange={(e) => setF({ ...f, place: e.target.value })} className="h-10 md:h-9" />
          )}
          {f.where === 'holder' && (
            <Input value={f.holder} maxLength={80} placeholder={t('world.rec.holderPh')} aria-label={t('world.rec.where.holder')} onChange={(e) => setF({ ...f, holder: e.target.value })} className="h-10 md:h-9" />
          )}
          <div className="flex flex-col gap-1 text-sm" role="radiogroup" aria-label={t('world.rec.why')} data-testid="record-why-pick">
            <span className="font-medium">{t('world.rec.why')}</span>
            <div className="flex flex-wrap gap-1.5">
              {(['', ...WORLD_WHYS] as const).map((v) => (
                <button
                  key={v || 'none'}
                  type="button"
                  role="radio"
                  aria-checked={f.why === v}
                  onClick={() => setF({ ...f, why: v })}
                  className={cn('inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors max-md:h-10', f.why === v ? cn(KIND_TONE.thing, 'ring-1 ring-current') : 'border-border text-muted-foreground hover:bg-accent')}
                >
                  {v ? t(`world.why.${v}` as MsgKey) : t('world.rec.why.none')}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">{t('world.rec.whyHint')}</span>
          </div>
        </div>
      )}
      {(f.kind === 'person' || f.kind === 'group') && (
        <div className="flex flex-col gap-3" data-testid="record-folk">
          <div className="flex flex-col gap-1 text-sm" role="radiogroup" aria-label={t('world.rec.relation')}>
            <span className="font-medium">{t('world.rec.relation')}</span>
            <div className="flex flex-wrap gap-1.5">
              {(['', ...WORLD_RELATIONS] as const).map((v) => (
                <button
                  key={v || 'none'}
                  type="button"
                  role="radio"
                  aria-checked={f.relation === v}
                  onClick={() => setF({ ...f, relation: v })}
                  className={cn('inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors max-md:h-10', f.relation === v ? cn(KIND_TONE[f.kind], 'ring-1 ring-current') : 'border-border text-muted-foreground hover:bg-accent')}
                >
                  {v ? t(`world.relation.${v}` as MsgKey) : t('world.rec.relation.none')}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">{t('world.rec.relationHint')}</span>
          </div>
          <div className="flex flex-col gap-1 text-sm" role="radiogroup" aria-label={t('world.rec.weight')}>
            <span className="font-medium">{t('world.rec.weight')}</span>
            <div className="flex flex-wrap gap-1.5">
              {(['auto', 0, 1, 2] as const).map((v) => (
                <button
                  key={String(v)}
                  type="button"
                  role="radio"
                  aria-checked={f.weight === v}
                  onClick={() => setF({ ...f, weight: v })}
                  className={cn('inline-flex h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors max-md:h-10', f.weight === v ? cn(KIND_TONE[f.kind], 'ring-1 ring-current') : 'border-border text-muted-foreground hover:bg-accent')}
                >
                  {t(`world.rec.weight.${v}` as MsgKey)}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">{t('world.rec.weightHint')}</span>
          </div>
          {f.kind === 'person' && (
            <label className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0">{t('world.rec.bring')}<span className="block text-xs text-muted-foreground">{t('world.rec.bringHint')}</span></span>
              <Switch checked={f.bring} onCheckedChange={(bring) => setF({ ...f, bring })} aria-label={t('world.rec.bring')} />
            </label>
          )}
          {f.kind === 'person' && f.speaks && (
            <label className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0">{t('world.rec.speaks')}<span className="block text-xs text-muted-foreground">{t('world.rec.speaksHint')}</span></span>
              <Switch checked={f.speaks === 'on'} onCheckedChange={(on) => setF({ ...f, speaks: on ? 'on' : 'off' })} aria-label={t('world.rec.speaks')} data-testid="record-speaks" />
            </label>
          )}
        </div>
      )}
      <datalist id="world-place-names">{placeNames.map((n) => <option key={n} value={n} />)}</datalist>
      <KeysInput value={f.aliases} onChange={(aliases) => setF({ ...f, aliases })} />
      {hasMembers(f.kind) && (
        <KeysInput
          value={f.members}
          onChange={(members) => setF({ ...f, members })}
          label="world.rec.members"
          placeholder="world.rec.membersPh"
          removeLabel="world.rec.memberRemove"
          hint="world.rec.membersHint"
          max={MEMBERS_MAX}
          itemMax={MEMBER_LEN}
          testId="members-input"
        />
      )}
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">{t('world.rec.text')}</span>
        <Textarea value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} rows={4} className="min-h-24" />
        <span className={cn('text-xs', over ? 'text-destructive' : 'text-muted-foreground')}>
          {t('world.rec.len', { n: f.text.length, max: limit })}
          {past ? ` · ${t('world.rec.pastLimit')}` : ''}
        </span>
      </label>
      <LoreFold lore={f.lore} onChange={(lore) => setF({ ...f, lore })} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!ok || busy} className="max-md:h-10">{t('world.rec.save')}</Button>
        <Button type="button" variant="ghost" onClick={onCancel} className="max-md:h-10">{t('home.cancel')}</Button>
        {onDelete && (
          <Button type="button" variant="ghost" onClick={onDelete} disabled={busy} className="ml-auto text-destructive hover:text-destructive max-md:h-10" data-testid="record-form-delete">
            <Trash className="size-4" aria-hidden="true" />{t('world.rec.delete')}
          </Button>
        )}
      </div>
    </form>
    </DialogContent>
    </Dialog>
  )
}

export function PlaceRecordEditor({ record, records, wref, close, saved }: {
  record: WorldRecord
  records: WorldRecord[]
  wref: WorldRef
  close: () => void
  saved: (next: WorldRecord[]) => void
}) {
  const [busy, setBusy] = useState(false)
  const t = useT()
  return (
    <FolderNames.Provider value={[...new Set(records.flatMap((r) => r.lore?.folder ? [r.lore.folder] : []))].sort()}>
      <RecordForm initial={formOf(record)} past={record.status === 'past'} busy={busy}
        placeNames={records.filter((r) => r.kind === 'place' && r.status === 'active').map((r) => r.name)}
        onCancel={close} onSave={async (form) => {
          setBusy(true)
          try {
            saved(await editWorldRecord(wref, 'update', { id: record.id, name: form.name.trim(), kind: form.kind, aliases: form.aliases, text: form.text.trim(), ...spaceOf(form) }))
            close()
          } catch (e) {
            toast.error(e instanceof ApiError && e.status === 409 ? t('world.rec.clash') : String(e))
          } finally { setBusy(false) }
        }} />
    </FolderNames.Provider>
  )
}

/** A retired record (#428): what leaving took with it, and the card's lorebook entry muted in this chat. */
function GoneNote({ r }: { r: WorldRecord }) {
  const t = useT()
  const g = r.gone
  const parts = [
    ...(g && g.events ? [t('world.rec.gone.events', { n: g.events })] : []),
    ...(g && g.cards.length ? [t('world.rec.gone.cards', { names: g.cards.join(', ') })] : []),
    ...(g && g.groups.length ? [t('world.rec.gone.groups', { names: g.groups.join(', ') })] : []),
  ]
  return (
    <div className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground" data-testid="record-gone">
      {parts.length > 0 && <p className="break-words">{t('world.rec.gone', { what: parts.join('; ') })}</p>}
      {r.kind === 'person' && r.link && <p className="break-words">{t('world.rec.gone.muted', { title: r.link.title })}</p>}
    </div>
  )
}

function RecordCard({ r, editing, busy, onEdit, onCancel, onSave, onOp, onPin, placeNames, foldTargets, canLit, onFold, onToLit }: {
  placeNames: string[]
  /** old notes: the places and factions a note can be folded into, and whether the chat has a Litopys to move it to */
  foldTargets: WorldRecord[]
  canLit: boolean
  onFold: (targetId: string) => void
  onToLit: () => void
  r: WorldRecord
  editing: boolean
  busy: boolean
  onEdit: () => void
  onCancel: () => void
  onSave: (f: Form) => void
  onOp: (op: 'retire' | 'restore' | 'delete') => void
  onPin: (pinned: boolean) => void
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [target, setTarget] = useState('')
  if (editing) {
    return <RecordForm initial={formOf(r)} past={r.status === 'past'} busy={busy} onSave={onSave} onCancel={onCancel} onDelete={() => onOp('delete')} placeNames={placeNames} />
  }
  const past = r.status === 'past'
  const dormant = r.status === 'dormant'
  return (
    <li className={cn('rounded-md border p-3 text-sm', CARD_TONE[r.kind], (past || dormant) && 'bg-muted/40')} data-testid="world-record" data-status={r.status}>
      <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1', past && 'opacity-70')}>
        <button type="button" className="min-w-0 break-words text-left font-medium hover:underline" onClick={onEdit} disabled={busy}>{r.name}</button>
        <KindChip kind={r.kind} />
        {past && <span className="rounded-full border border-border bg-muted px-1.5 py-0.5 text-caption leading-none text-muted-foreground">{t('world.past')}</span>}
        {r.by === 'player' && <span className="rounded-full border border-cta/40 bg-cta/10 px-1.5 py-0.5 text-caption leading-none text-cta">{t('world.rec.byYou')}</span>}
        {r.status === 'dormant' && <span className="rounded-full border border-border bg-muted px-1.5 py-0.5 text-caption leading-none text-muted-foreground" data-testid="record-dormant">{t('world.rec.tag.dormant')}</span>}
        {(r.kind === 'person' || r.kind === 'group') && r.relation && <span className={cn('rounded-full border px-1.5 py-0.5 text-caption leading-none', KIND_TONE[r.kind])} data-testid="record-relation">{t(`world.relation.${r.relation}` as MsgKey)}</span>}
        {r.kind === 'thing' && r.why && <span className={cn('rounded-full border px-1.5 py-0.5 text-caption leading-none', KIND_TONE.thing)} data-testid="record-why">{t(`world.why.${r.why}` as MsgKey)}</span>}
        {r.link && <span className="rounded-full border border-border bg-muted px-1.5 py-0.5 text-caption leading-none text-muted-foreground" title={t('world.rec.tag.linkedTip', { title: r.link.title })} data-testid="record-linked">{t('world.rec.tag.linked')}</span>}
        {r.kind === 'person' && r.swap === 'on' && (r.swapWith || r.link) && <span className="rounded-full border border-border bg-muted px-1.5 py-0.5 text-caption leading-none text-muted-foreground" title={t('world.rec.tag.speaksTip', { title: (r.swapWith ?? r.link)?.title ?? '' })} data-testid="record-speaks-tag">{t('world.rec.tag.speaks')}</span>}
        {r.kind === 'person' && r.noReturn && <span className="rounded-full border border-border bg-muted px-1.5 py-0.5 text-caption leading-none text-muted-foreground" data-testid="record-no-return">{t('world.rec.tag.noReturn')}</span>}
      </div>
      {r.pinned && !past ? (
        <p className="mt-1 flex items-center gap-1.5 text-xs text-cta" data-testid="record-pinned">
          <PushPin className="size-3.5" weight="fill" aria-hidden="true" />
          <span className="rounded-full border border-cta/40 bg-cta/10 px-1.5 py-0.5 leading-none">{t('world.rec.pin')}</span>
        </p>
      ) : r.aliases.length === 0 && !past ? (
        <p className="mt-1 text-xs text-amber-600 dark:text-amber-400" data-testid="record-no-keys">{t('world.rec.noKeys')}</p>
      ) : null}
      {r.kind === 'person' && r.hook && !past && <p className="mt-1 break-words text-xs text-muted-foreground" data-testid="record-hook">{t('world.rec.hook', { text: r.hook.text })}</p>}
      {r.aliases.length > 0 && (
        <ul className={cn('mt-1 flex flex-wrap items-center gap-1', past && 'opacity-70')} aria-label={t('world.rec.keys')} data-testid="record-keys">
          <li className="mr-0.5 text-caption text-muted-foreground">{t('world.rec.keys')}</li>
          {r.aliases.map((k) => (
            <li key={k} className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs">{k}</li>
          ))}
        </ul>
      )}
      <LoreTags lore={r.lore} />
      {hasMembers(r.kind) && r.members && r.members.length > 0 && (
        <p className={cn('mt-1 break-words text-xs text-muted-foreground', past && 'opacity-70')} data-testid="record-members">
          {t('world.rec.membersLine', { names: r.members.join(', ') })}
        </p>
      )}
      {(r.kind === 'place' && r.size === 'spot' && r.inside) || (r.kind === 'thing' && (r.holder || r.place)) ? (
        <p className={cn('mt-1 text-xs text-muted-foreground', past && 'opacity-70')} data-testid="record-space">
          {r.kind === 'place' ? t('world.rec.spotOf', { name: r.inside ?? '' }) : r.holder ? t('world.rec.heldBy', { name: r.holder }) : t('world.rec.at', { name: r.place ?? '' })}
        </p>
      ) : null}
      <p className={cn('mt-1.5 whitespace-pre-wrap break-words text-muted-foreground', past && 'opacity-70', !open && 'line-clamp-2')} data-testid="record-text">{r.text}</p>
      {r.text.length > 140 && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-0.5 text-caption text-cta underline-offset-2 hover:underline max-md:min-h-10">
          {open ? t('world.rec.less') : t('world.rec.more')}
        </button>
      )}
      {r.pinned && !past && <p className="mt-1 text-xs text-muted-foreground">{t('world.rec.pinHint')}</p>}
      {past && (r.gone || r.link) && <GoneNote r={r} />}
      {r.kind === 'fact' && !past && !dormant && (
        <div className="mt-2 flex flex-col gap-1.5 rounded-md border border-sky-500/30 bg-sky-500/5 p-2" data-testid="note-actions">
          <div className="flex flex-wrap items-center gap-1.5">
            <Select value={target} onValueChange={(v) => setTarget(v ?? '')}>
              <SelectTrigger className="min-w-0 flex-1 data-[size=default]:h-9 max-md:data-[size=default]:h-10" aria-label={t('world.notes.foldPick')}><SelectValue /></SelectTrigger>
              <SelectContent wide>
                <SelectItem value="">{t('world.notes.foldPick')}</SelectItem>
                {foldTargets.map((x) => <SelectItem key={x.id} value={x.id}>{`${x.name} · ${t(`world.kind.${x.kind}` as MsgKey)}`}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="max-md:h-10" disabled={busy || !target} onClick={() => onFold(target)} data-testid="note-fold">{t('world.notes.foldGo')}</Button>
          </div>
          {canLit && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" className="max-md:h-10" disabled={busy || r.text.length > 300} onClick={onToLit} data-testid="note-lit">{t('world.notes.toLit')}</Button>
              {r.text.length > 300 && <span className="text-caption text-muted-foreground">{t('world.notes.tooLongLit')}</span>}
            </div>
          )}
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Button variant="outline" size="sm" className="max-md:h-10" disabled={busy} onClick={onEdit}>
          <PencilSimple className="size-4" aria-hidden="true" />{t('world.rec.edit')}
        </Button>
        {past || dormant ? (
          <Button variant="outline" size="sm" className="max-md:h-10" disabled={busy} onClick={() => onOp('restore')}>
            <ArrowCounterClockwise className="size-4" aria-hidden="true" />{dormant ? t('world.rec.wake') : t('world.rec.restore')}
          </Button>
        ) : (
          <Button variant="outline" size="sm" className="max-md:h-10" disabled={busy} title={t('world.rec.retireTip')} onClick={() => onOp('retire')}>
            <Archive className="size-4" aria-hidden="true" />{t('world.rec.retire')}
          </Button>
        )}
        {!past && (
          <Button variant={r.pinned ? 'secondary' : 'outline'} size="sm" className="max-md:h-10" disabled={busy} aria-pressed={!!r.pinned} title={t('world.rec.pinHint')} onClick={() => onPin(!r.pinned)} data-testid="record-pin">
            <PushPin className="size-4" weight={r.pinned ? 'fill' : 'regular'} aria-hidden="true" />{t('world.rec.pin')}
          </Button>
        )}
        <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive max-md:h-10" disabled={busy} onClick={() => onOp('delete')}>
          <Trash className="size-4" aria-hidden="true" />{t('world.rec.delete')}
        </Button>
      </div>
    </li>
  )
}

export function WorldRecords({ wref, gated, initial, initialKind }: {
  /** a chat's world or a saved world */
  wref: WorldRef
  /** a saved world: whether it asks the spoiler question (a chat's world reads that itself) */
  gated?: boolean
  /** records already read (another tab did), the one to edit first, or a new place or thing to add */
  initial?: { records: WorldRecord[]; editId?: string; add?: 'place' | 'thing' }
  /** the chip the list opens on (a tile of the chat panel opens it at its kind) */
  initialKind?: BookFilter
}) {
  const t = useT()
  const chatId = 'chatId' in wref ? wref.chatId : null
  const [confirm, confirmDialog] = useConfirm()
  const book = useWorldBook(wref, { gated, initial: initial?.records })
  const { records, setRecords } = book
  const [kind, setKind] = useState<BookFilter>(initialKind ?? 'all')
  const [query, setQuery] = useState('')
  const [editingId, setEditingId] = useState<string | null>(initial?.editId ?? null)
  const [adding, setAdding] = useState(!!initial?.add)
  const [busy, setBusy] = useState(false)
  const [filling, setFilling] = useState(false)
  const [fillMsg, setFillMsg] = useState<string | null>(null)
  const [fillErr, setFillErr] = useState<string | null>(null)

  // the cards of the cast deck are not records: their count rides the chat's view, and the chip shows only while there are cards (or while it is open)
  const wkey = chatId ?? ('worldId' in wref ? wref.worldId : '')
  const castLeft = useWorldLive((s) => s.views[wkey]?.cast ?? 0)
  // the fronts and the events deck (#569): counts ride the view of the chat or of the saved world
  const frontsLeft = useWorldLive((s) => s.views[wkey]?.fronts ?? 0)
  const deckLeft = useWorldLive((s) => s.views[wkey]?.deck ?? 0)
  const planLevel = useWorldLive((s) => PLAN_LEVELS.includes(s.views[wkey]?.settings.level ?? ''))
  const hasView = useWorldLive((s) => !!s.views[wkey])
  useEffect(() => {
    if (wkey && !hasView) void loadWorld(wkey).catch(() => {})
  }, [wkey, hasView])
  const showPlans = !chatId || planLevel || frontsLeft > 0 || deckLeft > 0
  const counts = useMemo(() => countByKind(records ?? []), [records])
  const [folder, setFolder] = useState('')
  const shown = useMemo(() => filterRecords(records ?? [], kind, query).filter((r) => !folder || (folder === NO_FOLDER ? !r.lore?.folder : r.lore?.folder === folder || !!r.lore?.folder?.startsWith(folder + '/'))), [records, kind, query, folder])

  const run = async (op: WorldRecordOp, record: Partial<WorldRecord>): Promise<boolean> => {
    setBusy(true)
    try {
      setRecords(await editWorldRecord(wref, op, record))
      return true
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) toast.error(t('world.rec.clash'))
      else toast.error(e instanceof Error ? e.message : String(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  const placeNames = useMemo(() => (records ?? []).filter((r) => r.kind === 'place' && r.status === 'active').map((r) => r.name), [records])
  // the folders the records are filed in (#569), for the filter and as suggestions in the form
  const folderNames = useMemo(() => [...new Set((records ?? []).map((r) => r.lore?.folder).filter((x): x is string => !!x))].sort(), [records])
  const keyless = useMemo(() => (records ?? []).filter((r) => r.status === 'active' && !r.pinned && r.aliases.length === 0).length, [records])

  const fill = async () => {
    setFilling(true)
    setFillMsg(null)
    setFillErr(null)
    try {
      if (!chatId) return
      const r = await fillWorldKeys(chatId)
      if (!r.ok) setFillErr(r.error ?? t('world.rec.fillFail'))
      else setFillMsg(r.changed ? t('world.rec.filled', { n: r.changed }) : t('world.rec.filledNone'))
      setRecords(await peekWorld(wref))
    } catch (e) {
      setFillErr(e instanceof Error ? e.message : String(e))
    } finally {
      setFilling(false)
    }
  }

  const foldTargets = useMemo(() => (records ?? []).filter((r) => r.status === 'active' && (r.kind === 'place' || r.kind === 'group')), [records])

  /** An old note joins the text of a place or a faction, and leaves the book. */
  const fold = async (note: WorldRecord, targetId: string) => {
    const target = (records ?? []).find((r) => r.id === targetId)
    if (!target) return
    const joined = `${target.text.trim()} ${note.text.trim()}`.trim()
    if (joined.length > TEXT_LIMIT.active) { toast.error(t('world.notes.long', { name: target.name, max: TEXT_LIMIT.active })); return }
    if (!(await confirm({ title: t('world.notes.foldTitle', { note: note.name, target: target.name }), description: t('world.notes.foldWarn'), actionLabel: t('world.notes.foldGo'), destructive: false }))) return
    if (await run('update', { id: target.id, text: joined }) && (await run('delete', { id: note.id }))) toast.success(t('world.notes.foldDone'))
  }

  /** An old note becomes a fact of the Litopys that everybody knows, and leaves the book. */
  const toLit = async (note: WorldRecord) => {
    if (!chatId) return
    if (!(await confirm({ title: t('world.notes.litTitle', { note: note.name }), description: t('world.notes.litWarn'), actionLabel: t('world.notes.toLit'), destructive: false }))) return
    setBusy(true)
    try {
      await addLitFact(chatId, { text: note.text.trim().slice(0, 300), subject: note.name, knownBy: 'all' })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
      setBusy(false)
      return
    }
    setBusy(false)
    if (await run('delete', { id: note.id })) toast.success(t('world.notes.litDone'))
  }

  const onOp = async (r: WorldRecord, op: 'retire' | 'restore' | 'delete') => {
    if (op === 'delete' && !(await confirm({ title: t('world.rec.deleteTitle', { name: r.name }), description: t('world.rec.deleteWarn'), actionLabel: t('world.rec.delete') }))) return
    await run(op, { id: r.id })
  }

  if (records === null) {
    return (
      <div className="flex flex-col gap-3">
        {book.locked ? (
          <div className="rounded-md border border-border bg-card p-3" data-testid="book-gate">
            <p className="text-sm">{t('world.rec.lead')}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t('world.runs.hidden')}</p>
            <Button variant="outline" size="sm" className="mt-2 max-md:h-10" onClick={() => void book.reveal()}>
              {t('world.rec.show')}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground" role="status">…</p>
        )}
        {book.confirmDialog}
        {confirmDialog}
      </div>
    )
  }

  return (
    <FolderNames.Provider value={folderNames}>
    <div className="flex flex-col gap-3">
      <p className="border-l-2 border-violet-400 pl-3 text-sm text-muted-foreground">{t('world.rec.lead')}</p>

      {kind !== 'cast' && kind !== 'fronts' && kind !== 'deck' && (
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-40 flex-1">
          <MagnifyingGlass className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('world.rec.search')} aria-label={t('world.rec.search')} className="h-10 pl-8 md:h-9" />
        </div>
        {folderNames.length > 0 && (
          <Select value={folder} onValueChange={(v) => setFolder(v ?? '')}>
            <SelectTrigger className="min-w-0 max-w-40 data-[size=default]:h-9 max-md:data-[size=default]:h-10" aria-label={t('world.lore.folderFilter')} data-testid="records-folder-filter"><SelectValue /></SelectTrigger>
            <SelectContent wide>
              <SelectItem value="">{t('world.lore.folderAll')}</SelectItem>
              {folderNames.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}
              <SelectItem value={NO_FOLDER}>{t('world.lore.folderNone')}</SelectItem>
            </SelectContent>
          </Select>
        )}
        <TryButton wkey={wkey} />
        <Button onClick={() => { setAdding(true); setEditingId(null) }} disabled={adding} className="max-md:h-10">
          <Plus className="size-4" aria-hidden="true" />{t('world.rec.add')}
        </Button>
      </div>
      )}

      <div role="group" aria-label={t('world.rec.kind')} className="flex flex-wrap gap-1.5">
        {(['all', ...KINDS, 'fact', 'archive'] as const).map((k) => {
          const on = kind === k
          // an empty kind is hidden; the old notes and the Archive only while there is something (or while they are the open chip)
          if (k !== 'all' && counts[k] === 0 && !on) return null
          const tone = k === 'all' ? '' : k === 'archive' ? ARCHIVE_TONE : KIND_TONE[k]
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              data-testid={`chip-${k}`}
              onClick={() => setKind(k)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors max-md:h-10',
                k === 'all' ? (on ? 'border-cta/50 bg-cta/15 font-semibold text-foreground' : 'border-border text-muted-foreground hover:bg-accent') : cn(tone, on ? 'ring-1 ring-current font-semibold' : 'opacity-80 hover:opacity-100'),
              )}
            >
              {k === 'all' ? t('world.rec.all') : t(`world.kinds.${k}` as MsgKey)}
              <span className="tabular-nums opacity-80">{counts[k]}</span>
            </button>
          )
        })}
        {(castLeft > 0 || kind === 'cast') && (
          <button
            type="button"
            aria-pressed={kind === 'cast'}
            data-testid="chip-cast"
            onClick={() => setKind('cast')}
            className={cn('inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors max-md:h-10', CAST_DECK_TONE, kind === 'cast' ? 'ring-1 ring-current font-semibold' : 'opacity-80 hover:opacity-100')}
          >
            {t('world.kinds.cast')}
            <span className="tabular-nums opacity-80">{castLeft}</span>
          </button>
        )}
        {(showPlans || kind === 'fronts') && (
          <button
            type="button"
            aria-pressed={kind === 'fronts'}
            data-testid="chip-fronts"
            onClick={() => setKind('fronts')}
            className={cn('inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors max-md:h-10', FRONTS_TONE, kind === 'fronts' ? 'ring-1 ring-current font-semibold' : 'opacity-80 hover:opacity-100')}
          >
            {t('world.kinds.fronts')}
            <span className="tabular-nums opacity-80">{frontsLeft}</span>
          </button>
        )}
        {(showPlans || kind === 'deck') && (
          <button
            type="button"
            aria-pressed={kind === 'deck'}
            data-testid="chip-deck"
            onClick={() => setKind('deck')}
            className={cn('inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors max-md:h-10', EVENTS_TONE, kind === 'deck' ? 'ring-1 ring-current font-semibold' : 'opacity-80 hover:opacity-100')}
          >
            {t('world.kinds.deck')}
            <span className="tabular-nums opacity-80">{deckLeft}</span>
          </button>
        )}
      </div>

      {kind === 'cast' && wkey ? <CastDeckList chatId={wkey} left={castLeft} ungated={!chatId} /> : kind === 'fronts' && wkey ? <FrontsList wkey={wkey} left={frontsLeft} ungated={!chatId} /> : kind === 'deck' && wkey ? <EventsList wkey={wkey} left={deckLeft} ungated={!chatId} /> : (
      <>
      {counts.fact > 0 && kind !== 'fact' && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-sky-500/30 bg-sky-500/5 p-3" data-testid="notes-banner">
          <span className="min-w-0 flex-1 text-sm">{t('world.notes.banner', { n: counts.fact })}</span>
          <Button variant="outline" size="sm" className="max-md:h-10" onClick={() => setKind('fact')}>{t('world.notes.review')}</Button>
        </div>
      )}

      {chatId && (keyless > 0 || fillMsg || fillErr) && (
        <div className="flex flex-col gap-1.5 rounded-md border border-border bg-card p-3" data-testid="records-fill">
          {keyless > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <Button variant="outline" size="sm" className="max-md:h-10" disabled={filling || busy} onClick={() => void fill()} data-testid="records-fill-go">
                {filling && <CircleNotch className="size-4 animate-spin" aria-hidden="true" />}
                {filling ? t('world.rec.filling') : t('world.rec.fill', { n: keyless })}
              </Button>
              <span className="text-xs text-muted-foreground">{t('world.rec.fillCost')}</span>
            </div>
          )}
          {fillMsg && <p className="text-sm" role="status">{fillMsg}</p>}
          {fillErr && <p className="text-sm text-destructive" role="alert">{fillErr}</p>}
        </div>
      )}

      {adding && (
        <RecordForm
          initial={formOf({ name: '', kind: kind === 'all' || kind === 'archive' || kind === 'fact' || kind === 'cast' || kind === 'fronts' || kind === 'deck' ? (initial?.add ?? 'person') : kind, aliases: [], text: '' })}
          placeNames={placeNames}
          past={false}
          busy={busy}
          onCancel={() => setAdding(false)}
          onSave={async (f) => { if (await run('add', { name: f.name.trim(), kind: f.kind, aliases: f.aliases, text: f.text.trim(), ...spaceOf(f) })) setAdding(false) }}
        />
      )}

      {records.length === 0 && !adding && <p className="py-6 text-center text-sm text-muted-foreground">{t('world.rec.empty')}</p>}
      {records.length > 0 && shown.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{kind === 'archive' && !query.trim() ? t('world.rec.archiveEmpty') : t('world.rec.noMatch')}</p>}

      <ul className="flex flex-col gap-2">
        {shown.map((r) => (
          <RecordCard
            key={r.id}
            r={r}
            editing={editingId === r.id}
            placeNames={placeNames}
            busy={busy}
            onEdit={() => { setEditingId(r.id); setAdding(false) }}
            onCancel={() => setEditingId(null)}
            onSave={async (f) => {
              if (await run('update', { id: r.id, name: f.name.trim(), kind: f.kind, aliases: f.aliases, text: f.text.trim(), ...spaceOf(f) })) setEditingId(null)
            }}
            onOp={(op) => void onOp(r, op)}
            onPin={(pinned) => void run('update', { id: r.id, pinned })}
            foldTargets={foldTargets}
            canLit={!!chatId}
            onFold={(targetId) => void fold(r, targetId)}
            onToLit={() => void toLit(r)}
          />
        ))}
      </ul>
      </>
      )}
      {book.confirmDialog}
      {confirmDialog}
    </div>
    </FolderNames.Provider>
  )
}
